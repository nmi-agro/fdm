import { and, eq, inArray, isNotNull, isNull, or, type SQL, sql } from "drizzle-orm"
import { AsyncLocalStorage } from "node:async_hooks"
import type {
  Action,
  AuditContext,
  Permission,
  PrincipalId,
  PrincipalWithRoles,
  Resource,
  ResourceBead,
  ResourceChain,
  ReportRole,
  ResourceId,
  Role,
} from "./authorization.types"
import type { FdmType } from "./fdm.types"
import { type ApiKeyScope, parseApiKeyScope, SCOPE_DENIED } from "./api-key-scope"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import * as authZSchema from "./db/schema-authz"
import { handleError } from "./error"
import { createId } from "./id"
import { assertFarmRoleAccepted } from "./organization"

export const resources: Resource[] = [
  "user",
  "organization",
  "farm",
  "field",
  "cultivation",
  "fertilizer_application",
  "report",
  "soil_analysis",
  "soil_image",
  "harvesting",
  "farm_group",
  "barn",
  "herd",
  "animal",
  "milk",
  "feed",
  "manure",
] as const
export const roles: Role[] = ["owner", "advisor", "researcher"] as const
export const actions: Action[] = ["read", "write", "list", "share"] as const

export const permissions: Permission[] = [
  {
    resource: "farm",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "farm",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "farm",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "field",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "field",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "field",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "cultivation",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "cultivation",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "cultivation",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "harvesting",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "harvesting",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "harvesting",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "soil_analysis",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "soil_analysis",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "soil_analysis",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "farm_group",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "farm_group",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "farm_group",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "soil_image",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "soil_image",
    role: "advisor",
    action: ["read", "list"],
  },
  {
    resource: "soil_image",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "fertilizer_application",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "fertilizer_application",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "fertilizer_application",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "report",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "report",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "report",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "report",
    role: "recipient",
    action: ["read"],
  },
  {
    resource: "user",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "organization",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "organization",
    role: "advisor",
    action: ["read"],
  },
  {
    resource: "barn",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "barn",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "barn",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "herd",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "herd",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "herd",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "animal",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "animal",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "animal",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "milk",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "milk",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "milk",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "feed",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "feed",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "feed",
    role: "researcher",
    action: ["read"],
  },
  {
    resource: "manure",
    role: "owner",
    action: ["read", "write", "list", "share"],
  },
  {
    resource: "manure",
    role: "advisor",
    action: ["read", "write", "list"],
  },
  {
    resource: "manure",
    role: "researcher",
    action: ["read"],
  },
]

/**
 * Checks whether the principal is authorized to perform an action on a resource.
 *
 * This function retrieves the valid roles for the specified action and resource, constructs the resource hierarchy,
 * and iterates through the chain to verify if any level grants the required permission for the principal(s). It records
 * the permission check details in the audit log and throws an error if the permission is denied. `strict` may be
 * specified as false in order to disable the exception.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of resource being accessed.
 * @param action - The action the principal intends to perform.
 * @param resource_id - The unique identifier of the specific resource.
 * @param principal_id - The principal identifier(s); supports a single ID or an array.
 * @param origin - The source origin used for audit logging the permission check.
 * @param strict - When set to false, the function will not perform an audit log, or throw an exception if the user has no permission.
 * @returns Resolves to true if the principal is permitted to perform the action.
 *
 * @throws {Error} When the principal does not have the required permission.
 */
export async function checkPermission(
  fdm: FdmType,
  resource: Resource,
  action: Action,
  resource_id: string,
  principal_id: PrincipalId,
  origin: string,
  strict = true,
) {
  const start = performance.now()
  const { channel, credential_id } = getAuditContext()
  try {
    // With an API key, its scope is checked first, from the key alone, so that a denial by the
    // scope does not depend on whether the resource exists or the principal may access it.
    // Without a key scope, only the principal's own roles count.
    const scope = await getCredentialScope(fdm)
    const { permission, deniedByScope } = scope
      ? await getScopedPermission(fdm, scope, resource, action, resource_id, principal_id)
      : {
          permission: await getPermission(fdm, resource, action, resource_id, principal_id),
          deniedByScope: false,
        }

    const granting_resource = permission?.granting_resource ?? ""
    const granting_resource_id = permission?.granting_resource_id ?? ""

    // Store check in audit
    if (strict) {
      await fdm.insert(authZSchema.audit).values({
        audit_id: createId(),
        audit_origin: origin,
        audit_channel: channel,
        credential_id: credential_id ?? null,
        principal_id:
          permission?.matched_principal_id ||
          (Array.isArray(principal_id)
            ? principal_id.join(",") || "unknown"
            : principal_id || "unknown"),
        target_resource: resource,
        target_resource_id: resource_id,
        granting_resource: granting_resource,
        granting_resource_id: granting_resource_id,
        action: action,
        allowed: !!permission,
        denied_by: deniedByScope ? "scope" : null,
        duration: Math.round(performance.now() - start),
      })

      if (deniedByScope) {
        throw new Error(SCOPE_DENIED)
      }
      if (!permission) {
        throw new Error("Permission denied")
      }
    }

    return !!permission
  } catch (err) {
    let message = "Exception for checkPermission"
    if (err instanceof Error && err.message === "Permission denied") {
      message = "Principal does not have permission to perform this action"
    } else if (err instanceof Error && err.message === SCOPE_DENIED) {
      message = SCOPE_DENIED
    }
    throw handleError(err, message, {
      resource: resource,
      action: action,
      resource_id: resource_id,
      principal_id: principal_id,
    })
  }
}

/**
 * Writes a single audit entry for operations that authorize via SQL-level
 * filtering rather than `checkPermission` (e.g. list operations).
 * Reads channel and credential_id from the active {@link AuditContext}.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param origin - Source function name for audit trail.
 * @param resource - The resource type being listed.
 * @param action - The action performed (typically "list").
 * @param principal_id - The principal performing the action.
 * @param granting_resource - The resource type that grants this access.
 * @param granting_resource_id - The ID of the granting resource.
 * @param duration - Time taken in milliseconds.
 * @returns The generated audit entry ID.
 */
export async function writeAuditEntry(
  fdm: FdmType,
  origin: string,
  resource: Resource,
  action: Action,
  principal_id: PrincipalId,
  granting_resource: string,
  granting_resource_id: string,
  duration: number,
): Promise<string> {
  const { channel, credential_id } = getAuditContext()
  const resolvedPrincipalId = Array.isArray(principal_id)
    ? principal_id[0] || "unknown"
    : principal_id || "unknown"
  const audit_id = createId()
  await fdm.insert(authZSchema.audit).values({
    audit_id,
    audit_origin: origin,
    audit_channel: channel,
    credential_id: credential_id ?? null,
    principal_id: resolvedPrincipalId,
    target_resource: resource,
    target_resource_id: granting_resource_id,
    granting_resource: granting_resource,
    granting_resource_id: granting_resource_id,
    action: action,
    allowed: true,
    duration: Math.round(duration),
  })
  return audit_id
}

/**
 * Gets the granting resource type and ID if the principal has permission to perform the action in the given resource.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of resource being accessed.
 * @param action - The action the principal intends to perform.
 * @param resource_id - The unique identifier of the specific resource.
 * @param principal_id - The principal identifier(s); supports a single ID or an array.
 * @param organization_ids - When given, only roles granted to these organizations count (and the
 *   principal must be one of them or a member of them).
 * @param resolvedChain - The resource chain, when the caller has already resolved it.
 * @returns `granting_resource` is the resource type, `granting_resource_id` is the id of the specific granting resource,
 * `chain` the resolved resource chain. `null` is returned if the principal does not have the permission.
 */
async function getPermission(
  fdm: FdmType,
  resource: Resource,
  action: Action,
  resource_id: string,
  principal_id: PrincipalId,
  organization_ids?: string[],
  resolvedChain?: ResourceChain,
): Promise<{
  granting_resource: string
  granting_resource_id: string
  matched_principal_id: string
  chain: ResourceChain
} | null> {
  let isAllowed = false
  let granting_resource = ""
  let granting_resource_id = ""
  let matched_principal_id = ""
  if (organization_ids && organization_ids.length === 0) return null
  const roles = getRolesForAction(action, resource)
  const chain = resolvedChain ?? (await getResourceChain(fdm, resource, resource_id))

  // Convert principal_id to array
  const principal_ids = Array.isArray(principal_id) ? principal_id : [principal_id]

  const organizationFilter = organization_ids
    ? inArray(authZSchema.role.principal_id, organization_ids)
    : undefined

  await fdm.transaction(async (tx) => {
    for (const bead of chain) {
      const check = await tx
        .select({
          resource_id: authZSchema.role.resource_id,
          role_principal_id: authZSchema.role.principal_id,
          member_user_id: authNSchema.member.userId,
        })
        .from(authZSchema.role)
        .leftJoin(
          authNSchema.member,
          eq(authZSchema.role.principal_id, authNSchema.member.organizationId),
        )
        .where(
          and(
            eq(authZSchema.role.resource, bead.resource),
            eq(authZSchema.role.resource_id, bead.resource_id),
            or(
              inArray(authZSchema.role.principal_id, principal_ids),
              and(
                isNotNull(authNSchema.member.userId),
                inArray(authNSchema.member.userId, principal_ids),
              ),
            ),
            inArray(authZSchema.role.role, roles),
            isNull(authZSchema.role.deleted),
            organizationFilter,
          ),
        )
        .limit(1)

      if (check.length > 0) {
        isAllowed = true
        granting_resource = bead.resource
        granting_resource_id = bead.resource_id
        // Prefer the user ID when access was granted via org membership;
        // otherwise use the role's principal_id (a direct match).
        matched_principal_id = check[0].member_user_id ?? check[0].role_principal_id
        break
      }
    }
  })

  return isAllowed ? { granting_resource, granting_resource_id, matched_principal_id, chain } : null
}

/**
 * Checks a permission for a request made with an API key. The scope of the key is applied
 * first, using only what the key lists, and the principal's own roles after that:
 *
 * - an action the key does not have is denied by the scope;
 * - a key restricted to farms denies by its scope anything that does not resolve to a listed
 *   farm, including resources that do not exist, and every farm group;
 * - a key restricted to organizations acts with the roles of those organizations only, so
 *   anything those roles do not reach is denied by the scope. What they do reach is denied by
 *   the principal's own access when the principal is no longer a member.
 *
 * Only a request within the scope can be denied by the principal's own roles. A scoped key thus
 * cannot tell an existing resource outside its scope from one that does not exist.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param scope - The scope of the credential.
 * @param resource - The type of resource being accessed.
 * @param action - The action the principal intends to perform.
 * @param resource_id - The unique identifier of the specific resource.
 * @param principal_id - The principal identifier(s).
 * @returns The permission, or `null` with `deniedByScope` telling whether the scope or the
 *   principal's own roles denied it.
 */
async function getScopedPermission(
  fdm: FdmType,
  scope: ApiKeyScope,
  resource: Resource,
  action: Action,
  resource_id: string,
  principal_id: PrincipalId,
): Promise<{
  permission: Awaited<ReturnType<typeof getPermission>>
  deniedByScope: boolean
}> {
  const scopeDenial = { permission: null, deniedByScope: true }
  if (!scopeAllowsAction(scope, action)) return scopeDenial

  if (scope.farm_ids) {
    if (resource === "farm_group") return scopeDenial
    const farm_ids = scope.farm_ids
    const chain = await getResourceChain(fdm, resource, resource_id)
    const inScope = chain.some(
      (bead) => bead.resource === "farm" && farm_ids.includes(bead.resource_id),
    )
    if (!inScope) return scopeDenial
    const permission = await getPermission(
      fdm,
      resource,
      action,
      resource_id,
      principal_id,
      undefined,
      chain,
    )
    return { permission, deniedByScope: false }
  }

  if (scope.organization_ids) {
    // The key acts with the role of the organization. Those roles count only while the
    // principal is a member, so this check also covers the principal's own access.
    const chain = await getResourceChain(fdm, resource, resource_id)
    const permission = await getPermission(
      fdm,
      resource,
      action,
      resource_id,
      principal_id,
      scope.organization_ids,
      chain,
    )
    if (permission) return { permission, deniedByScope: false }
    // Within the scope means that a listed organization itself has a role that allows the
    // action; then only the principal's membership failed, which is the principal's own access
    const organizationPermission = await getPermission(
      fdm,
      resource,
      action,
      resource_id,
      scope.organization_ids,
      scope.organization_ids,
      chain,
    )
    return { permission: null, deniedByScope: organizationPermission === null }
  }

  const permission = await getPermission(fdm, resource, action, resource_id, principal_id)
  return { permission, deniedByScope: false }
}

/**
 * Whether a credential scope allows an action. `list` is covered by `read`.
 */
function scopeAllowsAction(scope: ApiKeyScope, action: Action): boolean {
  const scopeAction = action === "list" ? "read" : action
  return scope.actions.includes(scopeAction)
}

/**
 * Interface describing the expected shape of a row returned by the role query.
 */
interface RoleQueryRow {
  principal_id: string
  role: Role
  as_organization_member: boolean
  as_organization: boolean
}

/**
 * Type guard to validate that a row matches the RoleQueryRow interface.
 *
 * @param row - The row to validate.
 * @returns True if the row matches the RoleQueryRow interface.
 */
function isRoleQueryRow(row: any): row is RoleQueryRow {
  return (
    typeof row.principal_id === "string" &&
    (roles as readonly string[]).includes(row.role) &&
    typeof row.as_organization_member === "boolean" &&
    typeof row.as_organization === "boolean"
  )
}

/**
 * Retrieves a list of roles a principal has for a specific resource.
 *
 * This function queries the database to find all roles that a principal has been granted for the given resource.
 * It returns an array of role strings.
 *
 * When the principal id is for an user, it can get any of the user's roles derived through their organizations.
 *
 * CAUTION: This function does not return roles inherited from related resources yet.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of the resource to query for the principal's roles.
 * @param resource_id - The identifier of the specific resource instance.
 * @param principal_id - The identifier of the principal.
 *   If an user id is supplied, the function can also retrieve roles for the user's organizations.
 * @returns A promise that resolves to an array with objects for each role that the principal has for the given resource.
 *   Returns an empty array if the principal has no roles for the resource.
 *   - For example if an organization is found that has access to the resource and the requested user is a member of it,
 *     an object will be included whose principal_type is "organization", principal_id is the organization id,
 *     and role is the organization's role for the resource.
 * @throws {Error} If the resource type is invalid or if the database operation fails.
 */
export async function getRolesOfPrincipalForResource(
  fdm: FdmType,
  resource: Resource,
  resource_id: ResourceId,
  principal_id: PrincipalId,
): Promise<PrincipalWithRoles[]> {
  try {
    const rolesByResource = await getRolesOfPrincipalForResources(
      fdm,
      resource,
      [resource_id],
      principal_id,
    )
    return rolesByResource.get(resource_id) ?? []
  } catch (err) {
    throw handleError(err, "Exception for getRolesOfPrincipalForResource", {
      resource: resource,
      resource_id: resource_id,
      principal_id: principal_id,
    })
  }
}

/**
 * Retrieves the roles a principal has for each of several resources of the same type, in one query.
 *
 * This is the batched form of {@link getRolesOfPrincipalForResource}: it returns the same roles per
 * resource, including roles the principal holds through its organizations.
 *
 * CAUTION: This function does not return roles inherited from related resources yet.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of the resources to query for the principal's roles.
 * @param resource_ids - The identifiers of the resource instances.
 * @param principal_id - The identifier of the principal.
 *   If an user id is supplied, the function can also retrieve roles for the user's organizations.
 * @returns A promise that resolves to a map from resource id to the roles the principal has for
 *   that resource. Resources for which the principal has no roles are missing from the map.
 * @throws {Error} If the resource type is invalid or if the database operation fails.
 */
export async function getRolesOfPrincipalForResources(
  fdm: FdmType,
  resource: Resource,
  resource_ids: ResourceId[],
  principal_id: PrincipalId,
): Promise<Map<ResourceId, PrincipalWithRoles[]>> {
  try {
    // Validate input
    if (!resources.includes(resource)) {
      throw new Error("Invalid resource")
    }
    const rolesByResource = new Map<ResourceId, PrincipalWithRoles[]>()
    if (resource_ids.length === 0) {
      return rolesByResource
    }

    return await fdm.transaction(async (tx) => {
      // Convert principal_id to array
      const principal_ids = Array.isArray(principal_id) ? principal_id : [principal_id]

      // An organization-restricted key acts only with the roles of its organizations
      const scope = await getCredentialScope(tx)
      const scopeFilter = scope?.organization_ids ? credentialScopeRoleFilter(scope) : undefined

      const rows = await tx
        .select({
          resource_id: authZSchema.role.resource_id,
          role: authZSchema.role.role,
          principal_id: authZSchema.role.principal_id,
          as_organization_member: isNotNull(authNSchema.member.userId),
          as_organization: sql<boolean>`${and(
            isNotNull(authNSchema.organization.id),
            inArray(authZSchema.role.principal_id, principal_ids),
          )}`,
        })
        .from(authZSchema.role)
        .leftJoin(
          authNSchema.member,
          eq(authZSchema.role.principal_id, authNSchema.member.organizationId),
        )
        .leftJoin(
          authNSchema.organization,
          eq(authZSchema.role.principal_id, authNSchema.organization.id),
        )
        .where(
          and(
            eq(authZSchema.role.resource, resource),
            inArray(authZSchema.role.resource_id, resource_ids),
            or(
              inArray(authZSchema.role.principal_id, principal_ids),
              and(
                isNotNull(authNSchema.member.userId),
                inArray(authNSchema.member.userId, principal_ids),
              ),
            ),
            isNull(authZSchema.role.deleted),
            scopeFilter,
          ),
        )

      const seen = new Set<string>()
      for (const row of rows) {
        if (!isRoleQueryRow(row)) {
          throw new Error("Unexpected row shape in getRolesOfPrincipalForResources")
        }
        const principal_type =
          row.as_organization || row.as_organization_member ? "organization" : "user"
        const key = `${row.resource_id}:${principal_type}:${row.principal_id}:${row.role}`
        if (seen.has(key)) continue
        seen.add(key)

        const roles = rolesByResource.get(row.resource_id) ?? []
        roles.push({ principal_id: row.principal_id, role: row.role, principal_type })
        rolesByResource.set(row.resource_id, roles)
      }
      return rolesByResource
    })
  } catch (err) {
    throw handleError(err, "Exception for getRolesOfPrincipalForResources", {
      resource: resource,
      resource_ids: resource_ids,
      principal_id: principal_id,
    })
  }
}

/**
 * Grants a specified role to a principal for a given resource.
 *
 * This function validates that the provided resource and role are allowed. It then generates a unique role identifier and
 * inserts a new role record into the database within a transaction. If the resource or role is invalid, or if the database
 * operation fails, an error is thrown.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The target resource type for which the role is being assigned.
 * @param role - The role to be granted. `recipient` is only granted on a report, see {@link ReportRole}.
 * @param resource_id - The identifier of the resource.
 * @param target_id - The identifier of the principal receiving the role.
 *
 * @throws {Error} If the specified resource or role is invalid or if the database transaction fails.
 */
export async function grantRole(
  fdm: FdmType,
  resource: Resource,
  role: Role | ReportRole,
  resource_id: ResourceId,
  target_id: string,
): Promise<void> {
  try {
    return await fdm.transaction(async (tx) => {
      // Validate input
      if (!resources.includes(resource)) {
        throw new Error("Invalid resource")
      }
      if (role === "recipient") {
        // A recipient may read one report; on any other resource it would read farm data
        if (resource !== "report") {
          throw new Error("The recipient role can only be granted on a report")
        }
      } else if (!roles.includes(role)) {
        throw new Error("Invalid role")
      }
      if (resource === "farm" && role !== "recipient") {
        await assertFarmRoleAccepted(tx, target_id, role)
      }

      // Check if principal has already a role on this resource
      const existingRole = await tx
        .select({
          role_id: authZSchema.role.role_id,
        })
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, resource),
            eq(authZSchema.role.resource_id, resource_id),
            eq(authZSchema.role.principal_id, target_id),
            isNull(authZSchema.role.deleted),
          ),
        )
        .limit(1)

      if (existingRole.length > 0) {
        throw new Error("Principal already has a role on this resource")
      }

      const role_id = createId()
      const roleData = {
        role_id: role_id,
        resource: resource,
        resource_id: resource_id,
        principal_id: target_id,
        role: role,
      }
      await tx.insert(authZSchema.role).values(roleData)
    })
  } catch (err) {
    throw handleError(err, "Exception for grantRole", {
      resource: resource,
      role: role,
      resource_id: resource_id,
      target_id: target_id,
    })
  }
}

/**
 * Revokes the principal from a specified resource.
 *
 * This function revokes the role of a principal by marking the corresponding record as deleted in the database. It validates
 * that the provided resource is valid, and executes the update within a transaction. If the input
 * values are invalid or if the operation fails, an error is thrown.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of the resource from which the role should be revoked.
 * @param resource_id - The identifier of the resource instance.
 * @param target_id - The identifier of the principal whose role is being revoked.
 *
 * @throws {Error} If the resource is invalid, or if the revocation operation fails.
 */
export async function revokePrincipal(
  fdm: FdmType,
  resource: Resource,
  resource_id: ResourceId,
  target_id: string,
): Promise<void> {
  try {
    return await fdm.transaction(async (tx) => {
      // Validate input
      if (!resources.includes(resource)) {
        throw new Error("Invalid resource")
      }

      // Revoke the role
      await tx
        .update(authZSchema.role)
        .set({ deleted: new Date() })
        .where(
          and(
            eq(authZSchema.role.resource, resource),
            eq(authZSchema.role.resource_id, resource_id),
            eq(authZSchema.role.principal_id, target_id),
            isNull(authZSchema.role.deleted),
          ),
        )
    })
  } catch (err) {
    throw handleError(err, "Exception for revokePrincipal", {
      resource: resource,
      resource_id: resource_id,
      principal_id: target_id,
    })
  }
}

/**
 * Updates the role of a principal for a specific resource.
 *
 * This function revokes the existing role of the principal on the resource and then grants a new role. It first validates
 * that the provided resource and role are valid. Both the revocation and granting operations are performed within a single
 * transaction to maintain database consistency.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of the resource for which the role should be updated.
 * @param role - The new role to assign.
 * @param resource_id - The identifier of the specific resource.
 * @param target_id - The identifier of the principal whose role is being updated.
 * @returns A promise that resolves when the role has been updated
 * @throws {Error} If the specified resource or role is invalid or if the database transaction fails.
 *
 * @example
 * ```typescript
 * // Example usage of updateRole
 * await updateRole(fdm, "farm", "advisor", "farm123", "user456");
 * ```
 */
export async function updateRole(
  fdm: FdmType,
  resource: Resource,
  role: Role,
  resource_id: ResourceId,
  target_id: string,
): Promise<void> {
  try {
    await fdm.transaction(async (tx) => {
      // Validate input
      if (!resources.includes(resource)) {
        throw new Error("Invalid resource")
      }
      if (!roles.includes(role)) {
        throw new Error("Invalid role")
      }
      if (resource === "farm") {
        await assertFarmRoleAccepted(tx, target_id, role)
      }

      // Revoke the current role
      await tx
        .update(authZSchema.role)
        .set({ deleted: new Date() })
        .where(
          and(
            eq(authZSchema.role.resource, resource),
            eq(authZSchema.role.resource_id, resource_id),
            eq(authZSchema.role.principal_id, target_id),
            isNull(authZSchema.role.deleted),
          ),
        )

      // Grant the new role
      const role_id = createId()
      const roleData = {
        role_id: role_id,
        resource: resource,
        resource_id: resource_id,
        principal_id: target_id,
        role: role,
      }
      await tx.insert(authZSchema.role).values(roleData)
    })
  } catch (err) {
    throw handleError(err, "Exception for updateRole", {
      resource: resource,
      role: role,
      resource_id: resource_id,
      target_id: target_id,
    })
  }
}

/**
 * Retrieves a list of resource IDs accessible by a principal for a specified action.
 *
 * This function validates the provided resource and action, retrieves the roles allowed
 * for the action on the resource, and queries the authorization schema to fetch matching
 * resource IDs. The principal identifier is normalized to an array, ensuring multiple
 * identifiers are handled consistently.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of resource to check access for.
 * @param action - The action based on which access permissions are determined.
 * @param principal_id - The principal's identifier or an array of identifiers.
 * @returns A promise that resolves to an array of resource IDs that the principal can access.
 * @throws {Error} If the resource or action is invalid or if the database query fails.
 */
export async function listResources(
  fdm: FdmType,
  resource: Resource,
  action: Action,
  principal_id: PrincipalId,
): Promise<string[]> {
  try {
    // Get the roles for the action
    const roles = getRolesForAction(action, resource)

    // Convert principal_id to array
    const principal_ids = Array.isArray(principal_id) ? principal_id : [principal_id]

    // Query the resources available
    const result = await fdm.transaction(async (tx) => {
      // Validate input
      if (!resources.includes(resource)) {
        throw new Error("Invalid resource")
      }
      if (!actions.includes(action)) {
        throw new Error("Invalid action")
      }

      // A list never fails on the credential scope; it only returns what is in scope.
      const scope = await getCredentialScope(tx)
      let scopeFilter: SQL | undefined
      if (scope) {
        if (!scopeAllowsAction(scope, action)) return []
        if (scope.farm_ids && resource !== "farm") return []
        scopeFilter = credentialScopeRoleFilter(scope)
      }

      return await tx
        .selectDistinct({
          resource_id: authZSchema.role.resource_id,
        })
        .from(authZSchema.role)
        .leftJoin(
          authNSchema.member,
          eq(authZSchema.role.principal_id, authNSchema.member.organizationId),
        )
        .where(
          and(
            eq(authZSchema.role.resource, resource),
            or(
              inArray(authZSchema.role.principal_id, principal_ids),
              and(
                isNotNull(authNSchema.member.userId),
                inArray(authNSchema.member.userId, principal_ids),
              ),
            ),
            inArray(authZSchema.role.role, roles),
            isNull(authZSchema.role.deleted),
            scopeFilter,
          ),
        )
    })
    return result.map((resource: { resource_id: string }) => resource.resource_id)
  } catch (err) {
    throw handleError(err, "Exception for listing resources", {
      resource: resource,
      action: action,
      principal_id: principal_id,
    })
  }
}

/**
 * Retrieves a list of principals associated with a specific resource along with their roles.
 *
 * This function queries the database to find all principals that have been granted
 * any role on the given resource. It returns an array of objects, each containing the
 * principal's identifier and the role they possess for that resource.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of the resource to query for associated principals.
 * @param resource_id - The identifier of the specific resource instance.
 * @returns A promise that resolves to an array of objects, each with `principal_id` and `role` properties.
 *   Returns an empty array if no principals are associated with the resource.
 *
 * @throws {Error} If the resource type is invalid or if the database operation fails.
 *
 * @example
 * ```typescript
 * // Example usage to list principals for a specific farm
 * const principals = await listPrincipalsForResource(fdm, "farm", "farm123");
 * if (principals.length > 0) {
 *   console.log("Principals associated with farm123:", principals);
 *   principals.forEach((principal) => {
 *     console.log(`- Principal ID: ${principal.principal_id}, Role: ${principal.role}`);
 *   });
 * } else {
 *   console.log("No principals associated with farm123.");
 * }
 * ```
 */
export async function listPrincipalsForResource(
  fdm: FdmType,
  resource: Resource,
  resource_id: ResourceId,
): Promise<
  {
    principal_id: string
    role: Role
  }[]
> {
  try {
    return await fdm.transaction(async (tx) => {
      // Validate input
      if (!resources.includes(resource)) {
        throw new Error("Invalid resource")
      }

      const rows = await tx
        .select({
          principal_id: authZSchema.role.principal_id,
          role: authZSchema.role.role,
        })
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, resource),
            eq(authZSchema.role.resource_id, resource_id),
            isNull(authZSchema.role.deleted),
          ),
        )

      return rows.map((row) => {
        if (
          typeof row.principal_id !== "string" ||
          !(roles as readonly string[]).includes(row.role)
        ) {
          throw new Error("Unexpected row shape in listPrincipalsForResource")
        }
        return row as { principal_id: string; role: Role }
      })
    })
  } catch (err) {
    throw handleError(err, "Exception for listPrincipalsForResource", {
      resource: resource,
      resource_id: resource_id,
    })
  }
}

/**
 * Retrieves the roles authorized to perform a specific action on a given resource.
 *
 * This function filters the global permissions array for entries that match the specified
 * resource and include the provided action. It then extracts and returns a flattened list of roles
 * from the matching permission entries.
 *
 * @param action - The action to check permissions for.
 * @param resource - The resource associated with the action.
 * @returns An array of roles permitted to perform the specified action on the resource.
 */
function getRolesForAction(action: Action, resource: Resource): (Role | ReportRole)[] {
  const roles = permissions.filter((permission) => {
    return permission.resource === resource && permission.action.includes(action)
  })

  const rolesFlat = roles.flatMap((role) => {
    return role.role
  })

  return rolesFlat
}

/**
 * Invariant: The input row's keys must correspond exactly to Resource names,
 * and the values must be non-null string IDs. Callers must ensure that select
 * columns match Resource names and contain non-null values so that the type
 * casts remain valid and to prevent accidental misuse.
 *
 * @param row - A record containing resource names as keys and their IDs as values.
 * @returns An array of resource beads (resource name and ID).
 */
function buildBeadsFromRow(
  row: Record<string, unknown>,
): Array<{ resource: Resource; resource_id: string }> {
  return Object.keys(row)
    .filter((k) => row[k] !== null && row[k] !== undefined)
    .map((k) => ({
      resource: k as Resource,
      resource_id: row[k] as string,
    }))
}

/**
 *
 * This function retrieves and assembles linked resource information from the database based on the resource type.
 * For supported resource types ("farm", "field", "cultivation", "soil_analysis", "harvesting", "fertilizer_application"),
 * it gathers associated resource identifiers and orders them following the sequence:
 * "farm", "field", "cultivation", "harvesting", "fertilizer_application", "soil_analysis". If the resource is not found,
 * an empty array is returned.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of the resource for which to construct the chain.
 * @param resource_id - The identifier of the resource.
 * @returns A promise that resolves to an array representing the ordered chain of resource beads.
 *
 * @throws {Error} If the resource type is not recognized or if a database error occurs.
 */
async function getResourceChain(
  fdm: FdmType,
  resource: Resource,
  resource_id: ResourceId,
): Promise<ResourceChain> {
  try {
    const chainOrder = [
      "farm",
      "field",
      "cultivation",
      "harvesting",
      "fertilizer_application",
      "report",
      "soil_analysis",
      "soil_image",
      "barn",
      "herd",
      "animal",
      "milk",
      "feed",
      "manure",
    ]
    const chain: ResourceBead[] = []
    if (resource === "farm") {
      const bead: ResourceBead = {
        resource: "farm",
        resource_id: resource_id,
      }
      chain.push(bead)
    } else if (resource === "field") {
      const result = await fdm
        .select({
          farm: schema.fieldAcquiring.b_id_farm,
          field: schema.fieldAcquiring.b_id,
        })
        .from(schema.fieldAcquiring)
        .where(eq(schema.fieldAcquiring.b_id, resource_id))
        .limit(1)
      if (result.length === 0) {
        // Resource not found, return empty chain
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "cultivation") {
      const result = await fdm
        .select({
          farm: schema.fieldAcquiring.b_id_farm,
          field: schema.cultivationStarting.b_id,
          cultivation: schema.cultivations.b_lu,
        })
        .from(schema.cultivations)
        .leftJoin(
          schema.cultivationStarting,
          eq(schema.cultivations.b_lu, schema.cultivationStarting.b_lu),
        )
        .leftJoin(schema.fields, eq(schema.cultivationStarting.b_id, schema.fields.b_id))
        .leftJoin(schema.fieldAcquiring, eq(schema.fields.b_id, schema.fieldAcquiring.b_id))
        .where(eq(schema.cultivations.b_lu, resource_id))
        .limit(1)
      if (result.length === 0) {
        // Resource not found, return empty chain
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "harvesting") {
      const result = await fdm
        .select({
          farm: schema.fieldAcquiring.b_id_farm,
          field: schema.cultivationStarting.b_id,
          cultivation: schema.cultivationHarvesting.b_lu,
          harvesting: schema.cultivationHarvesting.b_id_harvesting,
        })
        .from(schema.cultivationHarvesting)
        .leftJoin(
          schema.cultivations,
          eq(schema.cultivationHarvesting.b_lu, schema.cultivations.b_lu),
        )
        .leftJoin(
          schema.cultivationStarting,
          eq(schema.cultivations.b_lu, schema.cultivationStarting.b_lu),
        )
        .leftJoin(schema.fields, eq(schema.cultivationStarting.b_id, schema.fields.b_id))
        .leftJoin(schema.fieldAcquiring, eq(schema.fields.b_id, schema.fieldAcquiring.b_id))
        .where(eq(schema.cultivationHarvesting.b_id_harvesting, resource_id))
        .limit(1)
      if (result.length === 0) {
        // Resource not found, return empty chain
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "fertilizer_application") {
      const result = await fdm
        .select({
          farm: schema.fieldAcquiring.b_id_farm,
          field: schema.fertilizerApplication.b_id,
          fertilizer_application: schema.fertilizerApplication.p_app_id,
        })
        .from(schema.fertilizerApplication)
        .leftJoin(schema.fields, eq(schema.fertilizerApplication.b_id, schema.fields.b_id))
        .leftJoin(schema.fieldAcquiring, eq(schema.fields.b_id, schema.fieldAcquiring.b_id))
        .where(eq(schema.fertilizerApplication.p_app_id, resource_id))
        .limit(1)
      if (result.length === 0) {
        // Resource not found, return empty chain
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "report") {
      const result = await fdm
        .select({
          farm: schema.reportEstablishing.b_id_farm,
          report: schema.reportEstablishing.b_id_report,
        })
        .from(schema.reportEstablishing)
        .where(eq(schema.reportEstablishing.b_id_report, resource_id))
        .limit(1)
      if (result.length === 0) {
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "soil_analysis") {
      const result = await fdm
        .select({
          farm: schema.fieldAcquiring.b_id_farm,
          field: schema.soilSampling.b_id,
          soil_analysis: schema.soilAnalysis.a_id,
        })
        .from(schema.soilAnalysis)
        .leftJoin(schema.soilSampling, eq(schema.soilAnalysis.a_id, schema.soilSampling.a_id))
        .leftJoin(schema.fields, eq(schema.soilSampling.b_id, schema.fields.b_id))
        .leftJoin(schema.fieldAcquiring, eq(schema.fields.b_id, schema.fieldAcquiring.b_id))
        .where(eq(schema.soilAnalysis.a_id, resource_id))
        .limit(1)
      if (result.length === 0) {
        // Resource not found, return empty chain
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "soil_image") {
      const result = await fdm
        .select({
          farm: schema.fieldAcquiring.b_id_farm,
          field: schema.soilSampling.b_id,
          soil_image: schema.soilImage.a_id_image,
        })
        .from(schema.soilImage)
        .leftJoin(
          schema.soilSampling,
          eq(schema.soilImage.b_id_sampling, schema.soilSampling.b_id_sampling),
        )
        .leftJoin(schema.fields, eq(schema.soilSampling.b_id, schema.fields.b_id))
        .leftJoin(schema.fieldAcquiring, eq(schema.fields.b_id, schema.fieldAcquiring.b_id))
        .where(eq(schema.soilImage.a_id_image, resource_id))
        .limit(1)
      if (result.length === 0) {
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "farm_group") {
      // A farm group is its own top-level resource; it is not nested under a farm.
      const result = await fdm
        .select({ b_id_group: schema.farmGroups.b_id_group })
        .from(schema.farmGroups)
        .where(eq(schema.farmGroups.b_id_group, resource_id))
        .limit(1)
      if (result.length === 0) {
        return []
      }
      chain.push({ resource: "farm_group", resource_id: resource_id })
    } else if (resource === "barn") {
      const result = await fdm
        .select({
          farm: schema.barnConstructing.b_id_farm,
          barn: schema.barnConstructing.b_id_barn,
        })
        .from(schema.barnConstructing)
        .where(eq(schema.barnConstructing.b_id_barn, resource_id))
        .limit(1)
      if (result.length === 0) {
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "herd") {
      const result = await fdm
        .select({
          farm: schema.herdStarting.b_id_farm,
          herd: schema.herdStarting.l_id_herd,
        })
        .from(schema.herdStarting)
        .where(eq(schema.herdStarting.l_id_herd, resource_id))
        .limit(1)
      if (result.length === 0) {
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "animal") {
      const result = await fdm
        .select({
          farm: schema.animalArriving.b_id_farm,
          animal: schema.animalArriving.l_id_animal,
        })
        .from(schema.animalArriving)
        .where(eq(schema.animalArriving.l_id_animal, resource_id))
        .limit(1)
      if (result.length === 0) {
        return []
      }
      chain.push(...buildBeadsFromRow(result[0]))
    } else if (resource === "milk") {
      // Run the independent milk-resource lookups concurrently; take the first
      // match in precedence order (tank, milking herd, delivering, milking animal).
      const [tankResult, milkingResult, deliveringResult, milkingAnimalResult] = await Promise.all([
        fdm
          .select({
            farm: schema.milkTanks.b_id_farm,
            milk: schema.milkTanks.l_id_milktank,
          })
          .from(schema.milkTanks)
          .where(eq(schema.milkTanks.l_id_milktank, resource_id))
          .limit(1),
        fdm
          .select({
            farm: schema.herdStarting.b_id_farm,
            herd: schema.herdMilking.l_id_herd,
            milk: schema.herdMilking.l_id_herd,
          })
          .from(schema.herdMilking)
          .leftJoin(
            schema.herdStarting,
            eq(schema.herdMilking.l_id_herd, schema.herdStarting.l_id_herd),
          )
          .where(eq(schema.herdMilking.l_id_herd, resource_id))
          .limit(1),
        fdm
          .select({
            farm: schema.milkTanks.b_id_farm,
            milk: schema.milkDelivering.l_id_milkdelivery,
          })
          .from(schema.milkDelivering)
          .leftJoin(
            schema.milkTanks,
            eq(schema.milkDelivering.l_id_milktank, schema.milkTanks.l_id_milktank),
          )
          .where(eq(schema.milkDelivering.l_id_milkdelivery, resource_id))
          .limit(1),
        fdm
          .select({
            farm: schema.animalArriving.b_id_farm,
            animal: schema.animalMilking.l_id_animal,
            milk: schema.animalMilking.l_id_animal,
          })
          .from(schema.animalMilking)
          .leftJoin(
            schema.animalArriving,
            eq(schema.animalMilking.l_id_animal, schema.animalArriving.l_id_animal),
          )
          .where(eq(schema.animalMilking.l_id_animal, resource_id))
          .limit(1),
      ])

      const candidates: Array<Record<string, unknown>>[] = [
        tankResult,
        milkingResult,
        deliveringResult,
        milkingAnimalResult,
      ]
      const match = candidates.find((rows) => rows.length > 0 && rows[0].farm)

      if (!match) {
        return []
      }
      chain.push(...buildBeadsFromRow(match[0]))
    } else if (resource === "feed") {
      const batchResult = await fdm
        .select({
          farm: schema.feedBatches.b_id_farm,
          feed: schema.feedBatches.f_id_batch,
        })
        .from(schema.feedBatches)
        .where(eq(schema.feedBatches.f_id_batch, resource_id))
        .limit(1)

      if (batchResult.length > 0 && batchResult[0].farm) {
        chain.push(...buildBeadsFromRow(batchResult[0]))
      } else {
        const feedingResult = await fdm
          .select({
            farm: schema.herdStarting.b_id_farm,
            herd: schema.herdFeeding.l_id_herd,
            feed: schema.herdFeeding.l_id_herd,
          })
          .from(schema.herdFeeding)
          .leftJoin(
            schema.herdStarting,
            eq(schema.herdFeeding.l_id_herd, schema.herdStarting.l_id_herd),
          )
          .where(eq(schema.herdFeeding.l_id_herd, resource_id))
          .limit(1)

        if (feedingResult.length > 0 && feedingResult[0].farm) {
          chain.push(...buildBeadsFromRow(feedingResult[0]))
        } else {
          const feedingAnimalResult = await fdm
            .select({
              farm: schema.animalArriving.b_id_farm,
              animal: schema.animalFeeding.l_id_animal,
              feed: schema.animalFeeding.l_id_animal,
            })
            .from(schema.animalFeeding)
            .leftJoin(
              schema.animalArriving,
              eq(schema.animalFeeding.l_id_animal, schema.animalArriving.l_id_animal),
            )
            .where(eq(schema.animalFeeding.l_id_animal, resource_id))
            .limit(1)

          if (feedingAnimalResult.length > 0 && feedingAnimalResult[0].farm) {
            chain.push(...buildBeadsFromRow(feedingAnimalResult[0]))
          } else {
            return []
          }
        }
      }
    } else if (resource === "manure") {
      const pitResult = await fdm
        .select({
          farm: schema.manurePits.b_id_farm,
          manure: schema.manurePits.b_id_manurepit,
        })
        .from(schema.manurePits)
        .where(eq(schema.manurePits.b_id_manurepit, resource_id))
        .limit(1)

      if (pitResult.length > 0 && pitResult[0].farm) {
        chain.push(...buildBeadsFromRow(pitResult[0]))
      } else {
        const excretingResult = await fdm
          .select({
            farm: schema.herdStarting.b_id_farm,
            herd: schema.herdExcreting.l_id_herd,
            manure: schema.herdExcreting.l_id_excreting,
          })
          .from(schema.herdExcreting)
          .leftJoin(
            schema.herdStarting,
            eq(schema.herdExcreting.l_id_herd, schema.herdStarting.l_id_herd),
          )
          .where(eq(schema.herdExcreting.l_id_excreting, resource_id))
          .limit(1)

        if (excretingResult.length > 0 && excretingResult[0].farm) {
          chain.push(...buildBeadsFromRow(excretingResult[0]))
        } else {
          const disposingResult = await fdm
            .select({
              farm: schema.manurePits.b_id_farm,
              manure: schema.manureDisposing.p_id_delivery,
            })
            .from(schema.manureDisposing)
            .leftJoin(
              schema.manurePits,
              eq(schema.manureDisposing.b_id_manurepit, schema.manurePits.b_id_manurepit),
            )
            .where(eq(schema.manureDisposing.p_id_delivery, resource_id))
            .limit(1)

          if (disposingResult.length > 0 && disposingResult[0].farm) {
            chain.push(...buildBeadsFromRow(disposingResult[0]))
          } else {
            return []
          }
        }
      }
    } else {
      throw new Error("Resource is not known")
    }

    // Order the chain by the chainOrder
    chain.sort((a, b) => {
      const indexA = chainOrder.indexOf(a.resource)
      const indexB = chainOrder.indexOf(b.resource)
      return indexA - indexB
    })

    return chain
  } catch (err) {
    throw handleError(err, "Exception for getting resource chain", {
      resource: resource,
      resource_id: resource_id,
    })
  }
}

const auditStorage = new AsyncLocalStorage<AuditContext>()

/**
 * Runs `fn` with the given audit context active for its entire async subtree.
 * Safe for concurrent requests — each call gets its own isolated store.
 *
 * @example
 * ```ts
 * await withAuditContext({ channel: "api", credential_id: apiKeyId }, async () => {
 *     await getFarm(fdm, principalId, farmId)
 * })
 * ```
 */
export function withAuditContext<T>(context: AuditContext, fn: () => T | Promise<T>): Promise<T> {
  return auditStorage.run(context, () => Promise.resolve(fn()))
}

/**
 * Returns the active audit context, or a safe "app" default when called
 * outside of a `withAuditContext` scope (e.g. scripts, migrations, tests).
 */
export function getAuditContext(): AuditContext {
  return auditStorage.getStore() ?? { channel: "app" }
}

/** Scope per active audit context, so a request with many checks loads its key only once. */
const credentialScopeCache = new WeakMap<AuditContext, Promise<ApiKeyScope | null>>()

/**
 * Returns the scope of the API key that made the current request.
 *
 * The scope is read from the key itself, identified by the `credential_id` of the active
 * {@link AuditContext}, so a caller cannot widen it. It is `null` (no restriction) for the
 * web application, whose `credential_id` is a session, and outside any audit context.
 * A key that no longer exists gets a scope without actions.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @returns The scope of the key, or `null` when no key scope applies.
 */
export function getCredentialScope(fdm: FdmType): Promise<ApiKeyScope | null> {
  const context = auditStorage.getStore()
  if (!context || context.channel === "app" || !context.credential_id) {
    return Promise.resolve(null)
  }
  const cached = credentialScopeCache.get(context)
  if (cached) return cached

  const credential_id = context.credential_id
  const lookup = (async () => {
    const rows = await fdm
      .select({ permissions: authNSchema.apikey.permissions })
      .from(authNSchema.apikey)
      .where(eq(authNSchema.apikey.id, credential_id))
      .limit(1)
    if (rows.length === 0) {
      return { actions: [], farm_ids: null, organization_ids: null } satisfies ApiKeyScope
    }
    return parseApiKeyScope(rows[0])
  })()
  credentialScopeCache.set(context, lookup)
  // Do not cache a failed lookup
  lookup.catch(() => credentialScopeCache.delete(context))
  return lookup
}

/**
 * Builds the condition on `role` rows that keeps only the rows within a credential scope.
 * Farm restrictions assume the rows are roles on farms.
 */
function credentialScopeRoleFilter(scope: ApiKeyScope): SQL | undefined {
  if (scope.farm_ids) {
    return scope.farm_ids.length > 0
      ? inArray(authZSchema.role.resource_id, scope.farm_ids)
      : sql`false`
  }
  if (scope.organization_ids) {
    return scope.organization_ids.length > 0
      ? inArray(authZSchema.role.principal_id, scope.organization_ids)
      : sql`false`
  }
  return undefined
}

/**
 * Returns the extra condition on `role` rows for queries that authorize farm access in SQL
 * instead of with {@link checkPermission}: the rows must be roles on farms within the scope of
 * the current API key, or roles of its organizations.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @returns The condition, or `undefined` when no key scope applies.
 */
export async function getCredentialScopeFarmRoleFilter(fdm: FdmType): Promise<SQL | undefined> {
  const scope = await getCredentialScope(fdm)
  if (!scope) return undefined
  if (!scopeAllowsAction(scope, "read")) return sql`false`
  return credentialScopeRoleFilter(scope)
}

/**
 * Asserts that the scope of the current API key allows an operation that is not authorized
 * with {@link checkPermission}, such as creating a farm or managing the farm groups of an
 * organization. The principal's own rights must be checked separately.
 *
 * A denial is recorded in the audit log and throws an error with the message {@link SCOPE_DENIED}.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The principal performing the operation.
 * @param origin - The function name for the audit trail.
 * @param check - What the operation does: the action, the target resource for the audit log,
 *   the organization it acts in (if any), and whether it needs a key that reaches all resources.
 */
export async function assertCredentialScope(
  fdm: FdmType,
  principal_id: PrincipalId,
  origin: string,
  check: {
    action: Action
    resource: Resource
    resource_id: string
    organization_id?: string
    requires_all_resources?: boolean
  },
): Promise<void> {
  const start = performance.now()
  const scope = await getCredentialScope(fdm)
  if (!scope) return

  const restricted = scope.farm_ids !== null || scope.organization_ids !== null
  let allowed = scopeAllowsAction(scope, check.action)
  if (allowed && check.requires_all_resources && restricted) allowed = false
  if (allowed && check.organization_id !== undefined) {
    if (scope.farm_ids) allowed = false
    if (scope.organization_ids && !scope.organization_ids.includes(check.organization_id)) {
      allowed = false
    }
  }
  if (allowed) return

  await recordScopeDenial(fdm, principal_id, origin, check, performance.now() - start)
  throw new Error(SCOPE_DENIED)
}

/**
 * Records in the audit log that the scope of the current API key denied a request, with the
 * channel and credential of the active {@link AuditContext}. Use it for a request that a service
 * rejects by the key scope before fdm-core sees it, such as a write with a read-only key; the
 * checks in fdm-core record their own denials.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The principal that made the request.
 * @param origin - Where the request was rejected, for the audit trail.
 * @param target - What the request was for: the action and the resource. Use resource `request`,
 *   with the method and path as `resource_id`, when no resource is known yet.
 * @param duration - Time taken in milliseconds. Defaults to 0.
 */
export async function recordScopeDenial(
  fdm: FdmType,
  principal_id: PrincipalId,
  origin: string,
  target: { action: Action; resource: Resource | "request"; resource_id: string },
  duration = 0,
): Promise<void> {
  const { channel, credential_id } = getAuditContext()
  await fdm.insert(authZSchema.audit).values({
    audit_id: createId(),
    audit_origin: origin,
    audit_channel: channel,
    credential_id: credential_id ?? null,
    principal_id: Array.isArray(principal_id)
      ? principal_id.join(",") || "unknown"
      : principal_id || "unknown",
    target_resource: target.resource,
    target_resource_id: target.resource_id,
    granting_resource: "",
    granting_resource_id: "",
    action: target.action,
    allowed: false,
    denied_by: "scope",
    duration: Math.round(duration),
  })
}
