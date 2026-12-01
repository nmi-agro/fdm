import { and, asc, eq, isNull } from "drizzle-orm"
import type { Role } from "./authorization.types"
import type { FdmType } from "./fdm.types"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import * as authZSchema from "./db/schema-authz"
import { handleError } from "./error"

/** The farm roles an organization accepts when it has not chosen any. */
const ALL_FARM_ROLES: readonly Role[] = ["owner", "advisor", "researcher"]

/**
 * Turns the stored setting of an organization into the list of farm roles it accepts.
 *
 * A missing setting (`null`) means the organization accepts every farm role, so organizations that
 * never changed the setting keep working as before. An empty list means the organization accepts no
 * farm role and only receives reports.
 *
 * @param stored - The value of the `acceptedFarmRoles` column of the organization.
 * @returns The farm roles the organization accepts, in the order owner, advisor, researcher.
 */
export function toAcceptedFarmRoles(stored: string[] | null | undefined): Role[] {
  if (stored === null || stored === undefined) return [...ALL_FARM_ROLES]
  return ALL_FARM_ROLES.filter((role) => stored.includes(role))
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
  const organizations = await fdm
    .select({ acceptedFarmRoles: authNSchema.organization.acceptedFarmRoles })
    .from(authNSchema.organization)
    .where(eq(authNSchema.organization.id, target_id))
    .limit(1)
  if (organizations.length === 0) return
  if (!toAcceptedFarmRoles(organizations[0].acceptedFarmRoles).includes(role)) {
    throw new Error("Organization does not accept this farm role")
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
      throw new Error("Principal does not have permission to perform this action")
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

/**
 * Lists the farms on which an organization holds a farm role that it no longer accepts.
 *
 * Narrowing the accepted farm roles of an organization leaves its existing roles in place. This
 * list lets the organization find those farms, so it can give up the roles it no longer wants.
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
    const membership = await fdm
      .select({ id: authNSchema.member.id })
      .from(authNSchema.member)
      .where(
        and(
          eq(authNSchema.member.organizationId, organization_id),
          eq(authNSchema.member.userId, principal_id),
        ),
      )
      .limit(1)
    if (membership.length === 0) {
      throw new Error("Principal does not have permission to perform this action")
    }

    const organizations = await fdm
      .select({ acceptedFarmRoles: authNSchema.organization.acceptedFarmRoles })
      .from(authNSchema.organization)
      .where(eq(authNSchema.organization.id, organization_id))
      .limit(1)
    const accepted = toAcceptedFarmRoles(organizations[0]?.acceptedFarmRoles)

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
