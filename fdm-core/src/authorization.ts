import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
  type SQL,
  type SQLWrapper,
  sql,
} from "drizzle-orm"
import { AsyncLocalStorage } from "node:async_hooks"
import type {
  Action,
  AuditContext,
  CredentialScope,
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
 * Checks whether the principal is authorized to perform an action on a resource, or on each of
 * several resources of one type.
 *
 * This function retrieves the valid roles for the specified action and resource, constructs the resource hierarchy,
 * and iterates through the chain to verify if any level grants the required permission for the principal(s). It records
 * the permission check details in the audit log and throws an error if the permission is denied. `strict` may be
 * specified as false in order to disable the exception.
 *
 * With several resources, every resource needs the permission. They are checked together: one role
 * query per level of the resource chains and one audit insert with an entry per resource. Several
 * farms thus cost no more queries than one; other resources still need a query each to find their
 * chain.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of resource being accessed.
 * @param action - The action the principal intends to perform.
 * @param resource_id - The unique identifier of the specific resource, or a list of them.
 *   Duplicates are checked once; an empty list checks nothing.
 * @param principal_id - The principal identifier(s); supports a single ID or an array.
 * @param origin - The source origin used for audit logging the permission check.
 * @param strict - When set to false, the function will not perform an audit log, or throw an exception if the user has no permission.
 * @returns Resolves to true if the principal is permitted to perform the action on every resource.
 *
 * @throws {Error} When the principal does not have the required permission for a resource.
 */
export async function checkPermission(
  fdm: FdmType,
  resource: Resource,
  action: Action,
  resource_id: ResourceId | ResourceId[],
  principal_id: PrincipalId,
  origin: string,
  strict = true,
): Promise<boolean> {
  const start = performance.now()
  const { channel, credential_id, scope } = getAuditContext()
  try {
    const resource_ids = [...new Set(Array.isArray(resource_id) ? resource_id : [resource_id])]
    if (resource_ids.length === 0) {
      return true
    }
    const permissions = await getPermission(fdm, resource, action, resource_ids, principal_id)

    // An API key may only do what both its owner's roles and its own scope allow
    const deniedByScope = new Set<string>()
    if (scope !== undefined) {
      for (const [id, permission] of permissions) {
        if (!isInScope(scope, action, permission.chain)) deniedByScope.add(id)
      }
      for (const id of deniedByScope) permissions.delete(id)
    }
    const allowed = resource_ids.every((id) => permissions.has(id))

    // Store check in audit
    if (strict) {
      const fallbackPrincipalId = Array.isArray(principal_id)
        ? principal_id.join(",") || "unknown"
        : principal_id || "unknown"
      const duration = Math.round(performance.now() - start)
      const audits = resource_ids.map((id): authZSchema.auditTypeInsert => {
        const permission = permissions.get(id)
        return {
          audit_id: createId(),
          audit_origin: origin,
          audit_channel: channel,
          credential_id: credential_id ?? null,
          principal_id: permission?.matched_principal_id || fallbackPrincipalId,
          target_resource: resource,
          target_resource_id: id,
          granting_resource: permission?.granting_resource ?? "",
          granting_resource_id: permission?.granting_resource_id ?? "",
          action: action,
          allowed: !!permission,
          denied_by: deniedByScope.has(id) ? "scope" : null,
          duration: duration,
        }
      })
      // Denials by the key scope go through writeScopeDenial, so they are kept even when the
      // refusal rolls back the surrounding transaction
      const scopeDenials = audits.filter((audit) => audit.denied_by === "scope")
      if (scopeDenials.length > 0) {
        await writeScopeDenial(fdm, scopeDenials)
      }
      const roleAudits = audits.filter((audit) => audit.denied_by !== "scope")
      // Each row binds 13 values, so chunks stay far below PostgreSQL's limit of 65,535 parameters.
      // Several chunks are written in one transaction, so a check is audited completely or not at all.
      if (roleAudits.length > AUDIT_INSERT_CHUNK) {
        await fdm.transaction(async (tx) => {
          for (let i = 0; i < roleAudits.length; i += AUDIT_INSERT_CHUNK) {
            await tx.insert(authZSchema.audit).values(roleAudits.slice(i, i + AUDIT_INSERT_CHUNK))
          }
        })
      } else if (roleAudits.length > 0) {
        await fdm.insert(authZSchema.audit).values(roleAudits)
      }

      if (!allowed) {
        throw new Error("Permission denied")
      }
    }

    return allowed
  } catch (err) {
    let message = "Exception for checkPermission"
    if (err instanceof Error && err.message === "Permission denied") {
      message = "Principal does not have permission to perform this action"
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
 * @param fdm - Database context.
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

/** The number of audit rows `checkPermission` writes per insert. */
const AUDIT_INSERT_CHUNK = 1000

/**
 * The resource that grants a permission, the principal whose role grants it, and the resource
 * chain of the permitted resource.
 */
interface GrantedPermission {
  granting_resource: string
  granting_resource_id: string
  matched_principal_id: string
  chain: ResourceChain
}

/**
 * Gets, for each resource, the granting resource type and ID if the principal has permission to
 * perform the action on it.
 *
 * Each resource's chain is walked from the resource up to its farm. Per level of the chains, one
 * role query covers all resources that are not granted yet, so several farms are checked with a
 * single query.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param resource - The type of resource being accessed.
 * @param action - The action the principal intends to perform.
 * @param resource_ids - The unique identifiers of the specific resources, without duplicates.
 * @param principal_id - The principal identifier(s); supports a single ID or an array.
 * @returns A Map keyed by resource ID with the granting resource of each permitted resource:
 * `granting_resource` is the resource type, `granting_resource_id` is the id of the specific
 * granting resource, `chain` the resource chain of the resource. A resource the principal has no
 * permission for is not in the Map.
 */
async function getPermission(
  fdm: FdmType,
  resource: Resource,
  action: Action,
  resource_ids: string[],
  principal_id: PrincipalId,
): Promise<Map<string, GrantedPermission>> {
  const roles = getRolesForAction(action, resource)
  const chains = await Promise.all(
    resource_ids.map((resource_id) => getResourceChain(fdm, resource, resource_id)),
  )

  // Convert principal_id to array
  const principal_ids = Array.isArray(principal_id) ? principal_id : [principal_id]

  const chainOf = new Map(resource_ids.map((resource_id, i) => [resource_id, chains[i]]))
  const permissions = new Map<string, GrantedPermission>()
  await fdm.transaction(async (tx) => {
    for (let level = 0; ; level++) {
      // The bead at this level of each resource that is not granted yet, grouped by the bead's
      // resource and ID (resources can share a bead, such as the farm of two fields)
      const pending = new Map<string, Map<string, string[]>>()
      resource_ids.forEach((resource_id, i) => {
        const bead = chains[i][level]
        if (!bead || permissions.has(resource_id)) return
        const byId = pending.get(bead.resource) ?? new Map<string, string[]>()
        byId.set(bead.resource_id, [...(byId.get(bead.resource_id) ?? []), resource_id])
        pending.set(bead.resource, byId)
      })
      if (pending.size === 0) break

      for (const [bead_resource, byId] of pending) {
        const rows = await tx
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
              eq(authZSchema.role.resource, bead_resource),
              inArray(authZSchema.role.resource_id, [...byId.keys()]),
              or(
                inArray(authZSchema.role.principal_id, principal_ids),
                and(
                  isNotNull(authNSchema.member.userId),
                  inArray(authNSchema.member.userId, principal_ids),
                ),
              ),
              inArray(authZSchema.role.role, roles),
              isNull(authZSchema.role.deleted),
            ),
          )

        for (const row of rows) {
          for (const resource_id of byId.get(row.resource_id) ?? []) {
            if (permissions.has(resource_id)) continue
            permissions.set(resource_id, {
              granting_resource: bead_resource,
              granting_resource_id: row.resource_id,
              // Prefer the user ID when access was granted via org membership;
              // otherwise use the role's principal_id (a direct match).
              matched_principal_id: row.member_user_id ?? row.role_principal_id,
              chain: chainOf.get(resource_id) ?? [],
            })
          }
        }
      }
    }
  })

  return permissions
}

/**
 * Whether the scope of an API key allows an action on a resource: a key without `write` may only
 * read and list, and a restricted key only reaches resources on its farms and its farm groups.
 */
function isInScope(scope: CredentialScope, action: Action, chain: ResourceChain): boolean {
  if (!scope.write && action !== "read" && action !== "list") return false
  return chain.some((bead) => {
    const ids = getScopeIds(scope, bead.resource)
    return ids === null || ids.includes(bead.resource_id)
  })
}

/**
 * The IDs of a resource type that a key scope reaches: `null` when it reaches all of them, and an
 * empty array for a type a restricted key never reaches directly.
 */
function getScopeIds(scope: CredentialScope, resource: Resource): string[] | null {
  if (scope.farm_ids === null) return null
  if (resource === "farm") return scope.farm_ids
  if (resource === "farm_group") return scope.farm_group_ids ?? []
  if (resource === "organization") return scope.organization_ids ?? []
  return []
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
 * @param fdm - The FDM instance providing the connection to the database.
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
 * @param fdm - The FDM instance providing the connection to the database.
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
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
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
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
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
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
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

      // A list never fails on the scope of an API key; it only returns what is in scope
      const { scope } = getAuditContext()
      if (scope && !scope.write && action !== "read" && action !== "list") return []
      const scopeIds = scope ? getScopeIds(scope, resource) : null
      if (scopeIds !== null && scopeIds.length === 0) return []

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
            scopeIds ? inArray(authZSchema.role.resource_id, scopeIds) : undefined,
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
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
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

/**
 * Returns the condition that keeps only farms within the scope of the API key making the request,
 * for queries that authorize farm access in SQL instead of with {@link checkPermission}.
 *
 * @param b_id_farm - The column that holds the farm id.
 * @returns The condition, or `undefined` when no key scope restricts the farms.
 */
export function getScopeFarmFilter(b_id_farm: SQLWrapper): SQL | undefined {
  const { scope } = getAuditContext()
  if (!scope?.farm_ids) return undefined
  return scope.farm_ids.length > 0 ? inArray(b_id_farm, scope.farm_ids) : sql`false`
}

/**
 * Keeps only the IDs of a resource type that the API key making the request reaches, for list
 * functions that do not authorize through {@link listResources}. Without a key scope, or for a key
 * that reaches everything, all IDs are kept.
 *
 * @param resource - The resource type of the IDs: `farm`, `farm_group` or `organization`. A
 *   restricted key reaches no other type directly.
 * @param ids - The IDs to narrow.
 * @returns The IDs within the scope, in their original order.
 */
export function narrowToScope(resource: Resource, ids: string[]): string[] {
  const { scope } = getAuditContext()
  const scopeIds = scope ? getScopeIds(scope, resource) : null
  return scopeIds === null ? ids : ids.filter((id) => scopeIds.includes(id))
}

/**
 * Adds a farm group created during the request to the scope of the API key making it, so the
 * request can go on to use the new group. Call it only after checking that the scope reaches the
 * organization of the group: its groups are then in scope anyway, from the next request on.
 *
 * @param b_id_group - The new farm group.
 * @internal
 */
export function addFarmGroupToScope(b_id_group: string): void {
  const { scope } = getAuditContext()
  if (scope?.farm_group_ids && !scope.farm_group_ids.includes(b_id_group)) {
    scope.farm_group_ids.push(b_id_group)
  }
}

/**
 * Throws when the scope of the API key making the request does not reach an organization: a key
 * restricted to farms or farm groups never does, a key restricted to organizations only reaches
 * those, and a change also needs a key with `write`. Check the principal's own membership first:
 * a refusal here is recorded in the audit log as a denial by the scope (see
 * {@link recordScopeDenial}).
 *
 * @param fdm - The FDM instance or transaction, used to record a refusal.
 * @param organization_id - The organization.
 * @param principal_id - The principal making the request.
 * @param access - Whether the operation only reads (`"read"`) or changes data (`"write"`).
 * @param origin - The function that checks, for the audit log.
 * @throws {Error} "Principal does not have permission to perform this action" when the scope
 *   does not reach the organization.
 */
export async function assertScopeReachesOrganization(
  fdm: FdmType,
  organization_id: string,
  principal_id: string,
  access: "read" | "write",
  origin: string,
): Promise<void> {
  const { scope } = getAuditContext()
  if (!scope) return
  const reaches =
    (access === "read" || scope.write) &&
    narrowToScope("organization", [organization_id]).length > 0
  if (!reaches) {
    await recordScopeDenial(fdm, {
      origin,
      principal_id,
      target_resource: "organization",
      target_resource_id: organization_id,
      action: access,
    })
    throw new Error("Principal does not have permission to perform this action")
  }
}

/**
 * Throws when the scope of the API key making the request does not allow an operation that is
 * not authorized with {@link checkPermission} and not tied to one organization: creating a farm or
 * using invitations. Such an operation needs a key that reaches all farms, and a key with `write`
 * when it changes anything. Check the principal's own rights separately; a refusal here is
 * recorded in the audit log as a denial by the scope (see {@link recordScopeDenial}).
 *
 * @param fdm - The FDM instance or transaction, used to record a refusal.
 * @param resource - The type of resource the operation is about, such as `farm` or `invitation`.
 * @param resource_id - The resource, or an empty string when there is none yet or several.
 * @param principal_id - The principal making the request.
 * @param access - Whether the operation only reads (`"read"`) or changes data (`"write"`).
 * @param origin - The function that checks, for the audit log.
 * @throws {Error} "Principal does not have permission to perform this action" when the scope
 *   does not allow the operation.
 */
export async function assertScopeReachesAll(
  fdm: FdmType,
  resource: string,
  resource_id: string,
  principal_id: string,
  access: "read" | "write",
  origin: string,
): Promise<void> {
  const { scope } = getAuditContext()
  if (!scope) return
  if (scope.farm_ids !== null || (access === "write" && !scope.write)) {
    await recordScopeDenial(fdm, {
      origin,
      principal_id,
      target_resource: resource,
      target_resource_id: resource_id,
      action: access,
    })
    throw new Error("Principal does not have permission to perform this action")
  }
}

/** A refusal by the scope of an API key, for {@link recordScopeDenial}. */
export interface ScopeDenial {
  /** The function or component that refused, such as `addFarm` or the API's method check. */
  origin: string
  /** The owner of the API key. */
  principal_id: string
  /** The type of resource the refused request was about, or `request` when it is not known. */
  target_resource: string
  /** The resource, or what identifies the request when there is no single resource. */
  target_resource_id: string
  /** The refused action, such as `read` or `write`. */
  action: string
}

/** The denials by a key scope that wait to be written after the request, see {@link withScopeDenialAudit}. */
const pendingScopeDenials = new AsyncLocalStorage<authZSchema.auditTypeInsert[]>()

/**
 * Records in the audit log that the scope of an API key, not the roles of its owner, refused a
 * request: an entry with `allowed: false` and `denied_by: "scope"`, with the channel and
 * credential of the current audit context. Every refusal by a key scope is recorded this way, so
 * operators can count them apart from denials by a role.
 *
 * Within {@link withScopeDenialAudit} the entry is written when the request ends, so it is kept
 * even when the refusal rolls back a transaction, and a failed write is reported instead of
 * failing the request. Otherwise it is written right away with `fdm`, and a failed write throws,
 * as a failed audit write in {@link checkPermission} does: the request is refused either way.
 *
 * @param fdm - The FDM instance or transaction.
 * @param denial - What was refused.
 */
export async function recordScopeDenial(fdm: FdmType, denial: ScopeDenial): Promise<void> {
  const { channel, credential_id } = getAuditContext()
  await writeScopeDenial(fdm, [
    {
      audit_id: createId(),
      audit_origin: denial.origin,
      audit_channel: channel,
      credential_id: credential_id ?? null,
      principal_id: denial.principal_id || "unknown",
      target_resource: denial.target_resource,
      target_resource_id: denial.target_resource_id,
      granting_resource: "",
      granting_resource_id: "",
      action: denial.action,
      allowed: false,
      denied_by: "scope",
      duration: 0,
    },
  ])
}

/** Writes the audit entries of denials by a key scope, or keeps them for the end of the request. */
async function writeScopeDenial(
  fdm: FdmType,
  entries: authZSchema.auditTypeInsert[],
): Promise<void> {
  const rows = entries.map((entry) => ({
    ...entry,
    audit_timestamp: entry.audit_timestamp ?? new Date(),
  }))
  const pending = pendingScopeDenials.getStore()
  if (pending) {
    pending.push(...rows)
  } else {
    await fdm.insert(authZSchema.audit).values(rows)
  }
}

/**
 * Runs a request made with an API key so that every refusal by its scope reaches the audit log.
 * A refusal usually aborts the transaction it happens in, which would also roll back its audit
 * entry; within this function the entries are kept and written with `fdm` after `fn` ends,
 * whether it succeeds or fails.
 *
 * Writing these entries is best effort: the request has already been answered, and may have
 * committed changes, so a failed write is passed to `onAuditError` instead of failing the
 * request. What `fn` returns or throws is kept as it is.
 *
 * @param fdm - The FDM instance, not a transaction.
 * @param fn - The request.
 * @param onAuditError - Reports a failed write of the entries, such as to error monitoring.
 *   Defaults to `console.error`.
 * @returns What `fn` returns.
 */
export async function withScopeDenialAudit<T>(
  fdm: FdmType,
  fn: () => Promise<T>,
  onAuditError: (err: unknown) => void = (err) =>
    console.error("Failed to write the audit entries of denials by an API key scope", err),
): Promise<T> {
  const pending: authZSchema.auditTypeInsert[] = []
  try {
    return await pendingScopeDenials.run(pending, fn)
  } finally {
    if (pending.length > 0) {
      try {
        await fdm.insert(authZSchema.audit).values(pending)
      } catch (err) {
        onAuditError(err)
      }
    }
  }
}
