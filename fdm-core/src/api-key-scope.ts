import { and, eq, inArray } from "drizzle-orm"
import { z } from "zod"
import type { CredentialScope } from "./authorization.types"
import type { FdmType } from "./fdm.types"
import { getAuditContext, listResources, withAuditContext } from "./authorization"
import * as authNSchema from "./db/schema-authn"
import { getFarmGroupIdsOfOrganizations, getReadableFarmGroupsWithCurrentFarms } from "./farm-group"

/**
 * The scope of an API key, as its owner chose it: whether the key may change data, and which
 * farms it may reach.
 *
 * A request made with the key may do what both this scope and the owner's current roles allow,
 * so a scope never grants more than the owner has.
 */
export interface ApiKeyScope {
  /** Whether the key may change data. A key without it can only read. */
  write: boolean
  /**
   * The farms the key is restricted to: the listed farms, the farms that are part of the listed
   * farm groups, and the farms of the listed organizations. Farm groups and organizations are
   * resolved on every request, so farms that join them later count too. `null` when the key
   * reaches all farms of its owner.
   */
  resources: {
    farm_ids: string[]
    farm_group_ids: string[]
    organization_ids: string[]
  } | null
}

/** The `permissions` field of an API key, as fdm stores it. */
const StoredPermissionsSchema = z.object({
  actions: z.array(z.string()).optional(),
  farm: z.array(z.string()).optional(),
  farm_group: z.array(z.string()).optional(),
  organization: z.array(z.string()).optional(),
})

/**
 * Reads the scope of an API key from its better-auth `permissions` field.
 *
 * A key without permissions has full access, so keys created before scopes existed keep it.
 *
 * @param key - An API key, or any object with its `permissions` field, either as the stored
 *   JSON string or already parsed.
 * @returns The scope of the key.
 * @throws {Error} When the field is not valid JSON in the expected shape.
 */
export function parseApiKeyScope(key: {
  permissions?: string | Record<string, string[]> | null
}): ApiKeyScope {
  const raw =
    typeof key.permissions === "string"
      ? key.permissions.trim() === ""
        ? null
        : JSON.parse(key.permissions)
      : key.permissions
  if (!raw) return { write: true, resources: null }

  const stored = StoredPermissionsSchema.parse(raw)
  const restricted = Boolean(stored.farm || stored.farm_group || stored.organization)
  return {
    write: stored.actions === undefined || stored.actions.includes("write"),
    resources: restricted
      ? {
          farm_ids: stored.farm ?? [],
          farm_group_ids: stored.farm_group ?? [],
          organization_ids: stored.organization ?? [],
        }
      : null,
  }
}

/**
 * Converts a scope into the better-auth `permissions` value to store on an API key.
 *
 * @param scope - The scope of the key.
 * @returns The value for the `permissions` field of `createApiKey` or `updateApiKey`.
 */
export function buildApiKeyPermissions(scope: ApiKeyScope): Record<string, string[]> {
  const permissions: Record<string, string[]> = {
    actions: scope.write ? ["read", "write"] : ["read"],
  }
  if (scope.resources) {
    permissions.farm = [...new Set(scope.resources.farm_ids)]
    permissions.farm_group = [...new Set(scope.resources.farm_group_ids)]
    permissions.organization = [...new Set(scope.resources.organization_ids)]
  }
  return permissions
}

/**
 * Resolves the scope of an API key for one request: the farm groups and organizations of the
 * scope become the farms that are part of them now, and an organization also brings its farm
 * groups.
 *
 * A farm group counts only when the owner may read it, and an organization only when the owner
 * is a member of it; otherwise it adds nothing. Pass the result as `scope` to
 * {@link withAuditContext}, so that every permission check of the request applies it. Its own
 * lookups ignore the scope of the current audit context, so they see all of the owner's access.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The owner of the API key.
 * @param scope - The scope of the key, from {@link parseApiKeyScope}.
 * @returns The scope of the request.
 */
export async function resolveApiKeyScope(
  fdm: FdmType,
  principal_id: string,
  scope: ApiKeyScope,
): Promise<CredentialScope> {
  const resources = scope.resources
  if (!resources) {
    return { write: scope.write, farm_ids: null, farm_group_ids: null, organization_ids: null }
  }

  // The lookups below must not be limited by the scope of a request that is already running
  const resolved = await withAuditContext({ ...getAuditContext(), scope: undefined }, () =>
    resolveResources(fdm, principal_id, resources),
  )
  return { write: scope.write, ...resolved }
}

/**
 * The farms, farm groups and organizations that the listed farms, farm groups and organizations
 * stand for, for {@link resolveApiKeyScope}.
 */
async function resolveResources(
  fdm: FdmType,
  principal_id: string,
  resources: NonNullable<ApiKeyScope["resources"]>,
): Promise<Omit<CredentialScope, "write">> {
  const { farm_ids, farm_group_ids, organization_ids } = resources
  const farms = new Set(farm_ids)
  const groups = new Set<string>()

  if (farm_group_ids.length > 0) {
    const readable = await getReadableFarmGroupsWithCurrentFarms(fdm, principal_id, farm_group_ids)
    for (const b_id_group of readable.b_id_groups) groups.add(b_id_group)
    for (const b_id_farm of readable.b_id_farms) farms.add(b_id_farm)
  }

  let memberOf: string[] = []
  if (organization_ids.length > 0) {
    const memberships = await fdm
      .select({ organizationId: authNSchema.member.organizationId })
      .from(authNSchema.member)
      .where(
        and(
          eq(authNSchema.member.userId, principal_id),
          inArray(authNSchema.member.organizationId, organization_ids),
        ),
      )
    memberOf = [...new Set(memberships.map((m: { organizationId: string }) => m.organizationId))]
    if (memberOf.length > 0) {
      for (const b_id_farm of await listResources(fdm, "farm", "read", memberOf)) {
        farms.add(b_id_farm)
      }
      for (const b_id_group of await getFarmGroupIdsOfOrganizations(fdm, memberOf)) {
        groups.add(b_id_group)
      }
    }
  }

  return { farm_ids: [...farms], farm_group_ids: [...groups], organization_ids: memberOf }
}
