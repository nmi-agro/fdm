import { and, asc, eq, inArray, isNull } from "drizzle-orm"
import type { Role } from "./authorization.types"
import type { FdmType } from "./fdm.types"
import { assertScopeReachesOrganization, narrowToScope } from "./authorization"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import * as authZSchema from "./db/schema-authz"
import { handleError } from "./error"

const PERMISSION_DENIED = "Principal does not have permission to perform this action"

/**
 * Every farm role, in the order owner, advisor, researcher. This is also what an organization
 * accepts when it never chose. Kept here rather than imported from `authorization.ts`, which
 * imports this module.
 */
export const ALL_FARM_ROLES: readonly Role[] = ["owner", "advisor", "researcher"]

/**
 * Turns the stored setting of an organization into the list of farm roles it accepts.
 *
 * A missing setting (`null`) means the organization accepts every farm role, so organizations that
 * never changed the setting keep working as before. An empty list means the organization accepts no
 * farm role. Unknown values are ignored.
 *
 * @param stored - The value of the `acceptedFarmRoles` column of the organization.
 * @returns The farm roles the organization accepts, in the order owner, advisor, researcher.
 */
export function toAcceptedFarmRoles(stored: string[] | null | undefined): Role[] {
  if (stored === null || stored === undefined) return [...ALL_FARM_ROLES]
  return ALL_FARM_ROLES.filter((role) => stored.includes(role))
}

/**
 * Turns the stored default farm role of an organization into the role a farm gets preselected
 * when it invites the organization.
 *
 * The default only counts while the organization accepts that role. After the organization
 * narrowed its accepted roles, a default it no longer accepts gives `null`, so the farm chooses.
 *
 * @param stored - The value of the `defaultFarmRole` column of the organization; `null` or an empty string means no default.
 * @param accepted - The farm roles the organization accepts (see {@link toAcceptedFarmRoles}).
 * @returns The default farm role, or `null` when there is none or it is not accepted.
 */
export function toDefaultFarmRole(
  stored: string | null | undefined,
  accepted: Role[],
): Role | null {
  return accepted.find((role) => role === stored) ?? null
}

/**
 * Reads the farm roles an organization accepts, or `undefined` when the principal is not an
 * organization. The row is read `FOR SHARE`, so a grant inside a transaction waits for a change of
 * the setting that is being saved at the same moment.
 */
async function getAcceptedFarmRolesOfOrganization(
  fdm: FdmType,
  organization_id: string,
): Promise<Role[] | undefined> {
  const organizations = await fdm
    .select({ acceptedFarmRoles: authNSchema.organization.acceptedFarmRoles })
    .from(authNSchema.organization)
    .where(eq(authNSchema.organization.id, organization_id))
    .limit(1)
    .for("share")
  if (organizations.length === 0) return undefined
  return toAcceptedFarmRoles(organizations[0].acceptedFarmRoles)
}

/**
 * Throws when the target is an organization that does not accept the given farm role.
 *
 * Users accept every role. Only roles on a farm are checked; roles an organization gets on its own
 * resources, such as its farm groups, are not farm roles.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param target_id - The principal that would receive the role.
 * @param role - The farm role to check.
 * @throws {Error} "Organization does not accept this farm role" when the organization does not accept it.
 * @internal
 */
export async function assertFarmRoleAccepted(
  fdm: FdmType,
  target_id: string,
  role: Role,
): Promise<void> {
  const accepted = await getAcceptedFarmRolesOfOrganization(fdm, target_id)
  if (accepted !== undefined && !accepted.includes(role)) {
    throw new Error("Organization does not accept this farm role")
  }
}

/**
 * Throws when the principal is not a member of the organization, or, when `memberRoles` is given,
 * has none of those roles in it. Also throws when the API key making the request does not reach
 * the organization (see {@link assertScopeReachesOrganization}).
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - The user to check.
 * @param organization_id - The organization.
 * @param memberRoles - Optional roles in the organization the user must have, such as `["owner", "admin"]`.
 * @param access - Whether the caller reads (`"read"`) or changes data (`"write"`), so a read-only
 *   API key is refused for changes. Use `"list"` for a list that narrows its results to the scope
 *   of the key itself: then the key's scope is not checked here. Defaults to `"read"`.
 * @throws {Error} "Principal does not have permission to perform this action" when the check fails.
 * @internal
 */
export async function assertOrganizationMember(
  fdm: FdmType,
  principal_id: string,
  organization_id: string,
  memberRoles?: string[],
  access: "read" | "write" | "list" = "read",
): Promise<void> {
  const member = await fdm
    .select({ id: authNSchema.member.id })
    .from(authNSchema.member)
    .where(
      and(
        eq(authNSchema.member.organizationId, organization_id),
        eq(authNSchema.member.userId, principal_id),
        memberRoles ? inArray(authNSchema.member.role, memberRoles) : undefined,
      ),
    )
    .limit(1)
  if (member.length === 0) {
    throw new Error(PERMISSION_DENIED)
  }
  // Only a member can be refused by the key scope, so the audit log counts it as a scope denial
  if (access !== "list") {
    await assertScopeReachesOrganization(
      fdm,
      organization_id,
      principal_id,
      access,
      "assertOrganizationMember",
    )
  }
}

/**
 * Lists the farms of which an organization is the only owner. Deleting such an organization would
 * leave the farm without anyone who can open it.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param organization_id - The organization.
 * @returns The ids of the farms where no other principal holds the owner role.
 * @internal Called by the `beforeDeleteOrganization` hook of the auth library.
 */
export async function listFarmsOwnedOnlyByOrganization(
  fdm: FdmType,
  organization_id: string,
): Promise<string[]> {
  try {
    const ownerRole = and(
      eq(authZSchema.role.resource, "farm"),
      eq(authZSchema.role.role, "owner"),
      isNull(authZSchema.role.deleted),
    )
    const owned: { b_id_farm: string }[] = await fdm
      .select({ b_id_farm: authZSchema.role.resource_id })
      .from(authZSchema.role)
      .where(and(ownerRole, eq(authZSchema.role.principal_id, organization_id)))
    if (owned.length === 0) return []

    const owners: { b_id_farm: string; principal_id: string }[] = await fdm
      .select({
        b_id_farm: authZSchema.role.resource_id,
        principal_id: authZSchema.role.principal_id,
      })
      .from(authZSchema.role)
      .where(
        and(
          ownerRole,
          inArray(
            authZSchema.role.resource_id,
            owned.map((farm) => farm.b_id_farm),
          ),
        ),
      )
    const sharedOwnership = new Set(
      owners
        .filter((owner) => owner.principal_id !== organization_id)
        .map((owner) => owner.b_id_farm),
    )
    return [...new Set(owned.map((farm) => farm.b_id_farm))].filter(
      (b_id_farm) => !sharedOwnership.has(b_id_farm),
    )
  } catch (err) {
    throw handleError(err, "Exception for listFarmsOwnedOnlyByOrganization", { organization_id })
  }
}

/**
 * Revokes the roles a deleted organization still holds on farms and shared reports. The roles are
 * marked as deleted, not removed, so the history of who had access stays.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param organization_id - The deleted organization.
 * @internal Called by the `afterDeleteOrganization` hook of the auth library, which only runs
 *   once a user who may delete the organization has deleted it.
 */
export async function revokeRolesOfOrganization(
  fdm: FdmType,
  organization_id: string,
): Promise<void> {
  try {
    await fdm
      .update(authZSchema.role)
      .set({ deleted: new Date() })
      .where(
        and(eq(authZSchema.role.principal_id, organization_id), isNull(authZSchema.role.deleted)),
      )
  } catch (err) {
    throw handleError(err, "Exception for revokeRolesOfOrganization", { organization_id })
  }
}

/**
 * Returns the roles a user has in each organization the user is a member of, with one query.
 *
 * Use it instead of listing the members of every organization to find the user's own role.
 * The roles are the stored role values of the organization memberships, such as `owner`,
 * `admin` or `member`.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - The principal making the request. Only the user itself may read its memberships.
 * @param user_id - The user whose memberships are read.
 * @returns A map of organization id to the roles of the user in that organization. Organizations the user is not a member of are not in the map.
 *
 * @throws {Error} If the principal is not the user, or the database query fails.
 *
 * @alpha
 */
export async function listOrganizationRolesOfUser(
  fdm: FdmType,
  principal_id: string,
  user_id: string,
): Promise<Map<string, string[]>> {
  try {
    if (principal_id !== user_id) {
      throw new Error(PERMISSION_DENIED)
    }

    const memberships: { organizationId: string; role: string }[] = await fdm
      .select({
        organizationId: authNSchema.member.organizationId,
        role: authNSchema.member.role,
      })
      .from(authNSchema.member)
      .where(eq(authNSchema.member.userId, user_id))

    const result = new Map<string, string[]>()
    for (const { organizationId, role } of memberships) {
      result.set(organizationId, [...(result.get(organizationId) ?? []), role])
    }
    return result
  } catch (err) {
    throw handleError(err, "Exception for listOrganizationRolesOfUser", { principal_id, user_id })
  }
}

/** An organization the principal is a member of, with the principal's roles in it. */
export interface OrganizationOfPrincipal {
  /** The identifier of the organization. */
  organization_id: string
  /** The name of the organization. */
  name: string
  /** The unique, URL-friendly name of the organization. */
  slug: string
  /** The roles of the principal in the organization, such as `owner`, `admin` or `member`. */
  roles: string[]
}

/**
 * Lists the organizations the principal is a member of, with the principal's roles in each,
 * ordered by name.
 *
 * During a request made with an API key, only the organizations within the key's scope are
 * listed: none for a key restricted to farms or farm groups.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - The user whose organizations are listed.
 * @returns The organizations; an empty array when there are none.
 * @throws {Error} If the database query fails.
 *
 * @alpha
 */
export async function getOrganizations(
  fdm: FdmType,
  principal_id: string,
): Promise<OrganizationOfPrincipal[]> {
  try {
    const rows: { organization_id: string; name: string; slug: string; role: string }[] = await fdm
      .select({
        organization_id: authNSchema.organization.id,
        name: authNSchema.organization.name,
        slug: authNSchema.organization.slug,
        role: authNSchema.member.role,
      })
      .from(authNSchema.member)
      .innerJoin(
        authNSchema.organization,
        eq(authNSchema.member.organizationId, authNSchema.organization.id),
      )
      .where(eq(authNSchema.member.userId, principal_id))
      .orderBy(asc(authNSchema.organization.name), asc(authNSchema.organization.id))

    const inScope = new Set(
      narrowToScope(
        "organization",
        rows.map((row) => row.organization_id),
      ),
    )
    const result = new Map<string, OrganizationOfPrincipal>()
    for (const { organization_id, name, slug, role } of rows) {
      if (!inScope.has(organization_id)) continue
      const organization = result.get(organization_id) ?? { organization_id, name, slug, roles: [] }
      organization.roles.push(role)
      result.set(organization_id, organization)
    }
    return [...result.values()]
  } catch (err) {
    throw handleError(err, "Exception for getOrganizations", { principal_id })
  }
}

/**
 * Lists the farms on which an organization holds a farm role that it no longer accepts.
 *
 * Narrowing the accepted farm roles of an organization leaves its existing roles in place. This
 * list lets the organization find those farms, so its admins can give up the roles it no longer
 * wants with {@link revokeOrganizationFromFarm}.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - The user making the request. Must be a member of the organization.
 * @param organization_id - The organization whose farm roles are checked.
 * @returns The farms, with their name and the role the organization holds, ordered by farm name.
 * @throws {Error} If the principal is not a member of the organization, or the query fails.
 *
 * @alpha
 */
export async function listFarmsWithUnacceptedRole(
  fdm: FdmType,
  principal_id: string,
  organization_id: string,
): Promise<{ b_id_farm: string; b_name_farm: string | null; role: Role }[]> {
  try {
    await assertOrganizationMember(fdm, principal_id, organization_id)
    const accepted = (await getAcceptedFarmRolesOfOrganization(fdm, organization_id)) ?? [
      ...ALL_FARM_ROLES,
    ]

    const rows = await fdm
      .select({
        b_id_farm: schema.farms.b_id_farm,
        b_name_farm: schema.farms.b_name_farm,
        role: authZSchema.role.role,
      })
      .from(authZSchema.role)
      .innerJoin(schema.farms, eq(schema.farms.b_id_farm, authZSchema.role.resource_id))
      .where(
        and(
          eq(authZSchema.role.resource, "farm"),
          eq(authZSchema.role.principal_id, organization_id),
          isNull(authZSchema.role.deleted),
        ),
      )
      .orderBy(asc(schema.farms.b_name_farm))

    return rows
      .filter((row) => !accepted.includes(row.role as Role))
      .map((row) => ({ ...row, role: row.role as Role }))
  } catch (err) {
    throw handleError(err, "Exception for listFarmsWithUnacceptedRole", {
      principal_id,
      organization_id,
    })
  }
}
