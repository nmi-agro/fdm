import { and, asc, eq, inArray, isNull } from "drizzle-orm"
import type { FarmGroup, FarmGroupMembership } from "./farm-group.types"
import type { FdmType } from "./fdm.types"
import {
  addFarmGroupToScope,
  assertScopeReachesOrganization,
  checkPermission,
  grantRole,
  listPrincipalsForResource,
  listResources,
  narrowToScope,
  recordScopeDenial,
  revokePrincipal,
} from "./authorization"
import { getJoinings, getRequestStates } from "./data-request-state"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import * as authZSchema from "./db/schema-authz"
import { handleError } from "./error"
import { getFarms } from "./farm"
import { lockFarm } from "./farm-scope"
import { createId } from "./id"
import { assertOrganizationMember } from "./organization"
import { endExpiredSharings, getCurrentSharings } from "./report-sharing-state"

const PERMISSION_DENIED = "Principal does not have permission to perform this action"

/**
 * Trims a group name and rejects empty names.
 */
function normalizeGroupName(b_name_group: string): string {
  const name = b_name_group.trim()
  if (name.length === 0) {
    throw new Error("Name of the farm group is required")
  }
  return name
}

/**
 * Throws when the date is not a valid date.
 */
function assertValidDate(date: Date, description: string): void {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error(`${description} is not a valid date`)
  }
}

/**
 * Returns midnight (UTC) at the start of the day of a date. Dates of farm group periods are
 * calendar dates, so defaults that are based on "now" use the start of the day.
 */
function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

/**
 * Throws when another group in the organization already uses the name.
 */
async function assertGroupNameAvailable(
  fdm: FdmType,
  b_id_organization: string,
  b_name_group: string,
  b_id_group?: string,
): Promise<void> {
  const groups = await fdm
    .select({
      b_id_group: schema.farmGroups.b_id_group,
      b_name_group: schema.farmGroups.b_name_group,
    })
    .from(schema.farmGroups)
    .where(eq(schema.farmGroups.b_id_organization, b_id_organization))
  const taken = groups.some(
    (g: { b_id_group: string; b_name_group: string }) =>
      g.b_id_group !== b_id_group && g.b_name_group.toLowerCase() === b_name_group.toLowerCase(),
  )
  if (taken) {
    throw new Error("A farm group with this name already exists in the organization")
  }
}

type Period = { b_group_joined: Date; b_group_leaved: Date | null }

/**
 * Derives the periods in which farms are part of the given groups from the joining and leaving events.
 *
 * Every joining starts a period. The period ends at the first leaving that is later than the
 * joining and not later than the next joining of the same farm; without such a leaving the
 * period has no end date. The dates are the dates that users have chosen: from when and until
 * when the farm is part of the group.
 *
 * @returns A map of group id to a map of farm id to the periods of that farm, ordered by start date.
 */
async function getPeriods(
  fdm: FdmType,
  b_id_groups: string[],
): Promise<Map<string, Map<string, Period[]>>> {
  const result = new Map<string, Map<string, Period[]>>()
  for (const id of b_id_groups) {
    result.set(id, new Map())
  }
  if (b_id_groups.length === 0) {
    return result
  }

  const joinings = await fdm
    .select({
      b_id_group: schema.farmGroupJoining.b_id_group,
      b_id_farm: schema.farmGroupJoining.b_id_farm,
      b_group_joined: schema.farmGroupJoining.b_group_joined,
    })
    .from(schema.farmGroupJoining)
    .where(inArray(schema.farmGroupJoining.b_id_group, b_id_groups))
    .orderBy(asc(schema.farmGroupJoining.b_group_joined))
  const leavings = await fdm
    .select({
      b_id_group: schema.farmGroupLeaving.b_id_group,
      b_id_farm: schema.farmGroupLeaving.b_id_farm,
      b_group_leaved: schema.farmGroupLeaving.b_group_leaved,
    })
    .from(schema.farmGroupLeaving)
    .where(inArray(schema.farmGroupLeaving.b_id_group, b_id_groups))
    .orderBy(asc(schema.farmGroupLeaving.b_group_leaved))

  const joinedByKey = new Map<string, Date[]>()
  for (const j of joinings) {
    const key = `${j.b_id_group}|${j.b_id_farm}`
    joinedByKey.set(key, [...(joinedByKey.get(key) ?? []), j.b_group_joined])
  }
  const leavedByKey = new Map<string, Date[]>()
  for (const l of leavings) {
    const key = `${l.b_id_group}|${l.b_id_farm}`
    leavedByKey.set(key, [...(leavedByKey.get(key) ?? []), l.b_group_leaved])
  }

  for (const [key, joined] of joinedByKey) {
    const [b_id_group, b_id_farm] = key.split("|")
    const leaved = leavedByKey.get(key) ?? []
    const periods: Period[] = joined.map((start, index) => {
      const next = joined[index + 1]
      const end = leaved.find(
        (date) => date > start && (next === undefined || date.getTime() <= next.getTime()),
      )
      return { b_group_joined: start, b_group_leaved: end ?? null }
    })
    result.get(b_id_group)?.set(b_id_farm, periods)
  }
  return result
}

/**
 * Deletes the leaving event of a farm in a group on a date.
 */
async function deleteLeaving(
  tx: FdmType,
  b_id_group: string,
  b_id_farm: string,
  b_group_leaved: Date,
): Promise<void> {
  await tx
    .delete(schema.farmGroupLeaving)
    .where(
      and(
        eq(schema.farmGroupLeaving.b_id_group, b_id_group),
        eq(schema.farmGroupLeaving.b_id_farm, b_id_farm),
        eq(schema.farmGroupLeaving.b_group_leaved, b_group_leaved),
      ),
    )
}

/**
 * How a farm belongs to an organization: through a role of the organization on the farm, through
 * a report the farm shared with the organization, or not at all (`null`). A farm that only shared
 * a report may be grouped, but the group grants nothing on the farm.
 */
async function getLinkOfFarm(
  tx: FdmType,
  b_id_organization: string,
  b_id_farm: string,
): Promise<"role" | "report" | "participation" | null> {
  const organizationRole = await tx
    .select({ role_id: authZSchema.role.role_id })
    .from(authZSchema.role)
    .where(
      and(
        eq(authZSchema.role.resource, "farm"),
        eq(authZSchema.role.resource_id, b_id_farm),
        eq(authZSchema.role.principal_id, b_id_organization),
        isNull(authZSchema.role.deleted),
      ),
    )
    .limit(1)
  if (organizationRole.length > 0) {
    return "role"
  }
  // A report whose end date of access passed no longer links the farm
  await endExpiredSharings(tx, { b_id_farm, b_id_organization })
  const shared = await getCurrentSharings(tx, { b_id_farm, b_id_organization })
  if (shared.length > 0) {
    return "report"
  }
  return (await takesPartInDataRequest(tx, b_id_organization, b_id_farm)) ? "participation" : null
}

/**
 * Whether a farm takes part in a data request of an organization now: it joined one that did not
 * end, and did not leave it since.
 */
async function takesPartInDataRequest(
  tx: FdmType,
  b_id_organization: string,
  b_id_farm: string,
): Promise<boolean> {
  const requests: { b_id_request: string }[] = await tx
    .select({ b_id_request: schema.dataRequests.b_id_request })
    .from(schema.dataRequests)
    .where(eq(schema.dataRequests.b_id_organization, b_id_organization))
  const joinings = (
    await getJoinings(tx, {
      b_id_requests: requests.map((request) => request.b_id_request),
      b_id_farm,
    })
  ).filter((joining) => joining.b_request_leaved === null)
  if (joinings.length === 0) return false
  const states = await getRequestStates(
    tx,
    joinings.map((joining) => joining.b_id_request),
  )
  return joinings.some((joining) => states.get(joining.b_id_request)?.b_request_status !== "ended")
}

/**
 * Ends the memberships of a farm in the groups of an organization that no longer has a role on
 * the farm nor a current report of it, for example after the farm withdrew its last report.
 * Internal: the caller checks permissions and holds the farm lock.
 *
 * @param tx - The transaction.
 * @param b_id_organization - The organization.
 * @param b_id_farm - The farm.
 */
export async function leaveGroupsWhenUnlinked(
  tx: FdmType,
  b_id_organization: string,
  b_id_farm: string,
): Promise<void> {
  if ((await getLinkOfFarm(tx, b_id_organization, b_id_farm)) !== null) {
    return
  }
  const now = new Date()
  const groups = await tx
    .select({ b_id_group: schema.farmGroups.b_id_group })
    .from(schema.farmGroups)
    .where(eq(schema.farmGroups.b_id_organization, b_id_organization))
  const periods = await getPeriods(
    tx,
    groups.map((group: { b_id_group: string }) => group.b_id_group),
  )
  for (const { b_id_group } of groups) {
    for (const period of periods.get(b_id_group)?.get(b_id_farm) ?? []) {
      if (period.b_group_joined.getTime() > now.getTime()) {
        // A period that has not started yet is removed, as if it was never planned
        await deleteJoining(tx, b_id_group, b_id_farm, period.b_group_joined)
        if (period.b_group_leaved) {
          await deleteLeaving(tx, b_id_group, b_id_farm, period.b_group_leaved)
        }
      } else if (isMemberAt([period], now)) {
        // The current period ends today; a planned end date after today is replaced
        if (period.b_group_leaved) {
          await deleteLeaving(tx, b_id_group, b_id_farm, period.b_group_leaved)
        }
        await tx
          .insert(schema.farmGroupLeaving)
          .values({ b_id_group, b_id_farm, b_group_leaved: now })
      }
    }
  }
}

/**
 * Checks that a farm may be part of a group from now on: it must belong to the organization of
 * the group, and when it belongs through a role of the organization, the principal must be able
 * to read it, which also applies the scope of an API key. When it belongs through a report or a
 * data request, a restricted key must already reach the farm or the organization. A farm that is
 * part of a group is in the scope of a key restricted to that group, so a membership must never
 * reach a farm that the key could not reach before. The caller holds the farm lock, so the link
 * cannot end while it is checked.
 *
 * @throws {Error} When the group does not exist, the farm does not belong to its organization, or
 *   the principal may not read the farm.
 */
async function assertFarmMayJoinGroup(
  tx: FdmType,
  principal_id: string,
  b_id_group: string,
  b_id_farm: string,
  procedure: string,
): Promise<void> {
  const groups = await tx
    .select({ b_id_organization: schema.farmGroups.b_id_organization })
    .from(schema.farmGroups)
    .where(eq(schema.farmGroups.b_id_group, b_id_group))
    .limit(1)
  if (groups.length === 0) {
    throw new Error("Farm group not found")
  }
  const link = await getLinkOfFarm(tx, groups[0].b_id_organization, b_id_farm)
  if (link === null) {
    throw new Error("Farm does not belong to the organization of the group")
  }
  if (link === "role") {
    await checkPermission(tx, "farm", "read", b_id_farm, principal_id, procedure)
  } else if (
    // A report or a data request links the farm without a role to check, so the key must reach
    // the farm already, or the organization, whose scope does not take in the farms of its groups
    narrowToScope("farm", [b_id_farm]).length === 0 &&
    narrowToScope("organization", [groups[0].b_id_organization]).length === 0
  ) {
    await recordScopeDenial(tx, {
      origin: procedure,
      principal_id,
      target_resource: "farm",
      target_resource_id: b_id_farm,
      action: "read",
    })
    throw new Error("Principal does not have permission to perform this action")
  }
}

/**
 * Whether a changed period makes the farm part of the group at a moment from now on at which the
 * old period did not. Such a change gives the group reach it did not have, just like adding the
 * farm, now or once the period starts.
 */
function addsReachFromNow(old: Period, next: Period, now: Date): boolean {
  const from = Math.max(next.b_group_joined.getTime(), now.getTime())
  const until = next.b_group_leaved?.getTime() ?? Number.POSITIVE_INFINITY
  if (from >= until) return false
  const oldUntil = old.b_group_leaved?.getTime() ?? Number.POSITIVE_INFINITY
  return old.b_group_joined.getTime() > from || oldUntil < until
}

/**
 * Deletes the joining event of a farm in a group on a date.
 */
async function deleteJoining(
  tx: FdmType,
  b_id_group: string,
  b_id_farm: string,
  b_group_joined: Date,
): Promise<void> {
  await tx
    .delete(schema.farmGroupJoining)
    .where(
      and(
        eq(schema.farmGroupJoining.b_id_group, b_id_group),
        eq(schema.farmGroupJoining.b_id_farm, b_id_farm),
        eq(schema.farmGroupJoining.b_group_joined, b_group_joined),
      ),
    )
}

/**
 * Checks whether a farm is part of the group at a moment in time.
 */
function isMemberAt(periods: Period[] | undefined, at: Date): boolean {
  return (periods ?? []).some(
    (period) =>
      period.b_group_joined.getTime() <= at.getTime() &&
      (period.b_group_leaved === null || period.b_group_leaved.getTime() > at.getTime()),
  )
}

/**
 * Lists the periods of all farms in a group and the farms that are part of it now.
 */
function summarizeMembers(farms: Map<string, Period[]> | undefined): {
  b_id_farms: string[]
  memberships: FarmGroupMembership[]
} {
  const now = new Date()
  const b_id_farms: string[] = []
  const memberships: FarmGroupMembership[] = []
  for (const [b_id_farm, periods] of farms ?? []) {
    if (isMemberAt(periods, now)) {
      b_id_farms.push(b_id_farm)
    }
    for (const period of periods) {
      memberships.push({ b_id_farm, ...period })
    }
  }
  memberships.sort(
    (a, b) =>
      a.b_group_joined.getTime() - b.b_group_joined.getTime() ||
      a.b_id_farm.localeCompare(b.b_id_farm),
  )
  return { b_id_farms: b_id_farms.sort(), memberships }
}

/**
 * Creates a farm group within an organization.
 *
 * A farm group is a named, organization-scoped grouping of farms. A farm can belong to
 * multiple groups. Groups organize the farm overviews and act as a saved selection of
 * farms; they do not grant any access to the farms. The organization is granted the
 * "owner" role on the group, so all its members can use it.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal creating the group. Must be a member of the organization.
 * @param b_id_organization - The identifier of the organization the group belongs to.
 * @param b_name_group - The name of the group. Must be unique within the organization (case-insensitive).
 * @returns The identifier of the new group.
 *
 * @throws {Error} If the principal is not a member of the organization, the name is empty or already in use.
 *
 * @alpha
 */
export async function createFarmGroup(
  fdm: FdmType,
  principal_id: string,
  b_id_organization: schema.farmGroupsTypeInsert["b_id_organization"],
  b_name_group: schema.farmGroupsTypeInsert["b_name_group"],
): Promise<schema.farmGroupsTypeSelect["b_id_group"]> {
  try {
    return await fdm.transaction(async (tx: FdmType) => {
      await assertOrganizationMember(tx, principal_id, b_id_organization, undefined, "write")
      const name = normalizeGroupName(b_name_group)
      await assertGroupNameAvailable(tx, b_id_organization, name)

      const b_id_group = createId()
      await tx.insert(schema.farmGroups).values({
        b_id_group,
        b_id_organization,
        b_name_group: name,
      })
      await grantRole(tx, "farm_group", "owner", b_id_group, b_id_organization)
      // The key reaches the organization, so it reaches the new group too
      addFarmGroupToScope(b_id_group)
      return b_id_group
    })
  } catch (err) {
    throw handleError(err, "Exception for createFarmGroup", {
      b_id_organization,
      b_name_group,
    })
  }
}

/**
 * Retrieves a farm group, including the farms that are part of it now and all membership periods.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal requesting the group.
 * @param b_id_group - The identifier of the group.
 * @returns The group with `b_id_farms` (the farms that are part of the group at this moment) and `memberships` (every period in which a farm is or was part of the group).
 *
 * @throws {Error} If the principal lacks read permission or the group does not exist.
 *
 * @alpha
 */
export async function getFarmGroup(
  fdm: FdmType,
  principal_id: string,
  b_id_group: schema.farmGroupsTypeSelect["b_id_group"],
): Promise<FarmGroup> {
  try {
    await checkPermission(fdm, "farm_group", "read", b_id_group, principal_id, "getFarmGroup")

    const groups = await fdm
      .select()
      .from(schema.farmGroups)
      .where(eq(schema.farmGroups.b_id_group, b_id_group))
      .limit(1)
    if (groups.length === 0) {
      throw new Error("Farm group not found")
    }
    const periods = await getPeriods(fdm, [b_id_group])
    return { ...groups[0], ...summarizeMembers(periods.get(b_id_group)) }
  } catch (err) {
    throw handleError(err, "Exception for getFarmGroup", { b_id_group })
  }
}

/**
 * Lists the farm groups of an organization with their members, ordered by name.
 *
 * During a request made with an API key, only the groups within the key's scope are listed.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal requesting the groups. Must be a member of the organization.
 * @param b_id_organization - The identifier of the organization.
 * @returns The groups of the organization; an empty array when there are none. See `getFarmGroup` for `b_id_farms` and `memberships`.
 *
 * @throws {Error} If the principal is not a member of the organization.
 *
 * @alpha
 */
export async function listFarmGroups(
  fdm: FdmType,
  principal_id: string,
  b_id_organization: schema.farmGroupsTypeSelect["b_id_organization"],
): Promise<FarmGroup[]> {
  try {
    await assertOrganizationMember(fdm, principal_id, b_id_organization, undefined, "list")

    const groups = await fdm
      .select()
      .from(schema.farmGroups)
      .where(eq(schema.farmGroups.b_id_organization, b_id_organization))
      .orderBy(asc(schema.farmGroups.b_name_group))
    return await withMembers(fdm, narrowGroupsToScope(groups))
  } catch (err) {
    throw handleError(err, "Exception for listFarmGroups", { b_id_organization })
  }
}

/**
 * Lists every farm group the principal may read, across all organizations the principal is a
 * member of, with their members, ordered by name.
 *
 * During a request made with an API key, only the groups within the key's scope are listed.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal requesting the groups.
 * @returns The groups; an empty array when there are none. See `getFarmGroup` for `b_id_farms` and `memberships`.
 *
 * @alpha
 */
export async function getFarmGroups(fdm: FdmType, principal_id: string): Promise<FarmGroup[]> {
  try {
    const ids = await listResources(fdm, "farm_group", "read", principal_id)
    if (ids.length === 0) return []
    const groups = await fdm
      .select()
      .from(schema.farmGroups)
      .where(inArray(schema.farmGroups.b_id_group, ids))
      .orderBy(asc(schema.farmGroups.b_name_group))
    return await withMembers(fdm, groups)
  } catch (err) {
    throw handleError(err, "Exception for getFarmGroups", {})
  }
}

/** Keeps the farm groups within the scope of the API key making the request. */
function narrowGroupsToScope(groups: schema.farmGroupsTypeSelect[]): schema.farmGroupsTypeSelect[] {
  const inScope = new Set(
    narrowToScope(
      "farm_group",
      groups.map((g) => g.b_id_group),
    ),
  )
  return groups.filter((g) => inScope.has(g.b_id_group))
}

/** Adds the current farms and the membership periods to farm groups. */
async function withMembers(
  fdm: FdmType,
  groups: schema.farmGroupsTypeSelect[],
): Promise<FarmGroup[]> {
  const periods = await getPeriods(
    fdm,
    groups.map((g) => g.b_id_group),
  )
  return groups.map((g) => ({ ...g, ...summarizeMembers(periods.get(g.b_id_group)) }))
}

/**
 * Lists the farm groups of several organizations with their members, with a fixed number of
 * queries. Gives the same groups per organization as {@link listFarmGroups}, so during a request
 * made with an API key only the groups within the key's scope.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal requesting the groups. Must be a member of every organization.
 * @param b_id_organizations - The identifiers of the organizations.
 * @returns A map of organization id to the groups of that organization, ordered by name. Every requested organization is in the map, with an empty array when it has no groups.
 *
 * @throws {Error} If the principal is not a member of one of the organizations.
 *
 * @alpha
 */
export async function listFarmGroupsOfOrganizations(
  fdm: FdmType,
  principal_id: string,
  b_id_organizations: schema.farmGroupsTypeSelect["b_id_organization"][],
): Promise<Map<string, FarmGroup[]>> {
  try {
    const ids = [...new Set(b_id_organizations)]
    const result = new Map<string, FarmGroup[]>(ids.map((id) => [id, []]))
    if (ids.length === 0) {
      return result
    }

    const memberships = await fdm
      .select({ organizationId: authNSchema.member.organizationId })
      .from(authNSchema.member)
      .where(
        and(
          eq(authNSchema.member.userId, principal_id),
          inArray(authNSchema.member.organizationId, ids),
        ),
      )
    const memberOf = new Set(memberships.map((m: { organizationId: string }) => m.organizationId))
    if (ids.some((id) => !memberOf.has(id))) {
      throw new Error(PERMISSION_DENIED)
    }

    const groups = await fdm
      .select()
      .from(schema.farmGroups)
      .where(inArray(schema.farmGroups.b_id_organization, ids))
      .orderBy(asc(schema.farmGroups.b_name_group))
    for (const group of await withMembers(fdm, narrowGroupsToScope(groups))) {
      result.get(group.b_id_organization)?.push(group)
    }
    return result
  } catch (err) {
    throw handleError(err, "Exception for listFarmGroupsOfOrganizations", { b_id_organizations })
  }
}

/**
 * Renames a farm group.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal renaming the group. Needs write permission on the group; during a request made with an API key, the key must reach the organization of the group, as for creating a group.
 * @param b_id_group - The identifier of the group.
 * @param b_name_group - The new name. Must be unique within the organization (case-insensitive).
 *
 * @throws {Error} If the principal lacks write permission, the name is empty or already in use.
 *
 * @alpha
 */
export async function renameFarmGroup(
  fdm: FdmType,
  principal_id: string,
  b_id_group: schema.farmGroupsTypeSelect["b_id_group"],
  b_name_group: schema.farmGroupsTypeSelect["b_name_group"],
): Promise<void> {
  try {
    await fdm.transaction(async (tx: FdmType) => {
      await checkPermission(tx, "farm_group", "write", b_id_group, principal_id, "renameFarmGroup")
      const name = normalizeGroupName(b_name_group)

      const groups = await tx
        .select({ b_id_organization: schema.farmGroups.b_id_organization })
        .from(schema.farmGroups)
        .where(eq(schema.farmGroups.b_id_group, b_id_group))
        .limit(1)
      if (groups.length === 0) {
        throw new Error("Farm group not found")
      }
      // Like creating a group, changing one is up to keys that reach its organization
      await assertScopeReachesOrganization(
        tx,
        groups[0].b_id_organization,
        principal_id,
        "write",
        "renameFarmGroup",
      )
      await assertGroupNameAvailable(tx, groups[0].b_id_organization, name, b_id_group)

      await tx
        .update(schema.farmGroups)
        .set({ b_name_group: name, updated: new Date() })
        .where(eq(schema.farmGroups.b_id_group, b_id_group))
    })
  } catch (err) {
    throw handleError(err, "Exception for renameFarmGroup", { b_id_group, b_name_group })
  }
}

/**
 * Removes a farm group, including its membership events and the roles granted on it.
 *
 * The farms themselves are not affected. Unlike ending a single membership, which records
 * a leaving event, removing a group removes the group and its history entirely.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal removing the group. Needs write permission on the group; during a request made with an API key, the key must reach the organization of the group, as for creating a group.
 * @param b_id_group - The identifier of the group.
 *
 * @throws {Error} If the principal lacks write permission.
 *
 * @alpha
 */
export async function removeFarmGroup(
  fdm: FdmType,
  principal_id: string,
  b_id_group: schema.farmGroupsTypeSelect["b_id_group"],
): Promise<void> {
  try {
    await checkPermission(fdm, "farm_group", "write", b_id_group, principal_id, "removeFarmGroup")
    const groups = await fdm
      .select({ b_id_organization: schema.farmGroups.b_id_organization })
      .from(schema.farmGroups)
      .where(eq(schema.farmGroups.b_id_group, b_id_group))
      .limit(1)
    // Like creating a group, removing one is up to keys that reach its organization
    if (groups.length > 0) {
      await assertScopeReachesOrganization(
        fdm,
        groups[0].b_id_organization,
        principal_id,
        "write",
        "removeFarmGroup",
      )
    }

    await fdm.transaction(async (tx: FdmType) => {
      await tx
        .delete(schema.farmGroupJoining)
        .where(eq(schema.farmGroupJoining.b_id_group, b_id_group))
      await tx
        .delete(schema.farmGroupLeaving)
        .where(eq(schema.farmGroupLeaving.b_id_group, b_id_group))

      const principals = await listPrincipalsForResource(tx, "farm_group", b_id_group)
      for (const principal of principals) {
        await revokePrincipal(tx, "farm_group", b_id_group, principal.principal_id)
      }

      await tx.delete(schema.farmGroups).where(eq(schema.farmGroups.b_id_group, b_id_group))
    })
  } catch (err) {
    throw handleError(err, "Exception for removeFarmGroup", { b_id_group })
  }
}

/**
 * Adds a farm to a group from a date, by recording a joining event.
 *
 * The date is the date from which the farm is part of the group, as chosen by the user. It is
 * not the moment this function is called, so it can lie in the past or in the future. Without a
 * date the farm is part of the group from the start of today (UTC). Does nothing if the farm
 * already is part of the group on that date.
 *
 * Optionally the date until which the farm is part of the group can be given. Both dates are then
 * recorded in one transaction, so either the whole period is stored or nothing is. A period with
 * an end date may lie before a later period of the farm, as long as the periods do not overlap.
 *
 * The farm must belong to the organization of the group, meaning the organization holds a role on it.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal adding the farm. Needs write permission on the group and read permission on the farm.
 * @param b_id_group - The identifier of the group.
 * @param b_id_farm - The identifier of the farm.
 * @param b_group_joined - Optional. The date from which the farm is part of the group. Defaults to the start of today (UTC).
 * @param b_group_leaved - Optional. The date until which the farm is part of the group. Must be after the date from which the farm is part of the group.
 *
 * @throws {Error} If the principal lacks permission, a date is invalid, the end date is not after the start date, the farm does not belong to the organization of the group, no end date is given while the farm already is part of the group from a later date, or an end date is given while the farm already is part of the group on the start date or the period overlaps another period of the farm.
 *
 * @alpha
 */
export async function addFarmToGroup(
  fdm: FdmType,
  principal_id: string,
  b_id_group: schema.farmGroupsTypeSelect["b_id_group"],
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  b_group_joined?: schema.farmGroupJoiningTypeInsert["b_group_joined"],
  b_group_leaved?: schema.farmGroupLeavingTypeInsert["b_group_leaved"],
): Promise<void> {
  try {
    await fdm.transaction(async (tx: FdmType) => {
      await checkPermission(tx, "farm_group", "write", b_id_group, principal_id, "addFarmToGroup")
      if (b_group_joined !== undefined) {
        assertValidDate(b_group_joined, "The date from which the farm is part of the group")
      }
      if (b_group_leaved !== undefined) {
        assertValidDate(b_group_leaved, "The date until which the farm is part of the group")
      }

      // Withdrawing a report takes the farm lock too, so the link cannot end while it is checked
      await lockFarm(tx, b_id_farm)
      await assertFarmMayJoinGroup(tx, principal_id, b_id_group, b_id_farm, "addFarmToGroup")

      const periods = (await getPeriods(tx, [b_id_group])).get(b_id_group)?.get(b_id_farm) ?? []

      // Without a date the farm is part of the group from today, but never before it last left
      const latestLeaved = Math.max(
        0,
        ...periods.map((period) => period.b_group_leaved?.getTime() ?? 0),
      )
      const joined =
        b_group_joined ?? new Date(Math.max(startOfUtcDay(new Date()).getTime(), latestLeaved))

      if (b_group_leaved !== undefined && b_group_leaved.getTime() <= joined.getTime()) {
        throw new Error(
          "The end date must be after the date from which the farm is part of the group",
        )
      }
      if (isMemberAt(periods, joined)) {
        if (b_group_leaved !== undefined) {
          throw new Error("The farm already is part of the group on that date")
        }
        return
      }
      if (b_group_leaved === undefined) {
        // An open period would run into a later period of the farm
        if (periods.some((period) => period.b_group_joined.getTime() > joined.getTime())) {
          throw new Error("Farm already is part of the group from a later date")
        }
      } else if (
        // A closed period may lie before a later period, but periods may touch, not overlap
        periods.some(
          (period) =>
            joined.getTime() < (period.b_group_leaved?.getTime() ?? Number.POSITIVE_INFINITY) &&
            period.b_group_joined.getTime() < b_group_leaved.getTime(),
        )
      ) {
        throw new Error("The period overlaps another period of the farm in the group")
      }

      await tx
        .insert(schema.farmGroupJoining)
        .values({ b_id_group, b_id_farm, b_group_joined: joined })
      if (b_group_leaved !== undefined) {
        await tx.insert(schema.farmGroupLeaving).values({ b_id_group, b_id_farm, b_group_leaved })
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for addFarmToGroup", {
      b_id_group,
      b_id_farm,
      b_group_joined: b_group_joined?.toString(),
      b_group_leaved: b_group_leaved?.toString(),
    })
  }
}

/**
 * Ends the membership of a farm in a group on a date, by recording a leaving event.
 *
 * The date is the date until which the farm is part of the group, as chosen by the user. It is
 * not the moment this function is called, so it can lie in the past or in the future. Without a
 * date the farm leaves the group at the start of today (UTC). When the membership already has a
 * later end date, that end date is moved forward to the given date (or today). The history stays
 * available, except when no date is given for a
 * membership that starts today: that membership is cancelled by deleting its events, because it
 * never took effect. Does nothing if the farm is not part of the group on that date, unless the date
 * lies on or before the start of the open period of the farm; that is rejected. Without a date, a
 * membership that starts in the future is rejected as well, because it has not started yet.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal removing the farm. Needs write permission on the group.
 * @param b_id_group - The identifier of the group.
 * @param b_id_farm - The identifier of the farm.
 * @param b_group_leaved - Optional. The date until which the farm is part of the group. Defaults to the start of today (UTC).
 *
 * @throws {Error} If the principal lacks write permission, the date is invalid or not after the date from which the farm is part of the group, or no date is given for a membership that starts in the future.
 *
 * @alpha
 */
export async function removeFarmFromGroup(
  fdm: FdmType,
  principal_id: string,
  b_id_group: schema.farmGroupsTypeSelect["b_id_group"],
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  b_group_leaved?: schema.farmGroupLeavingTypeInsert["b_group_leaved"],
): Promise<void> {
  try {
    await fdm.transaction(async (tx: FdmType) => {
      await checkPermission(
        tx,
        "farm_group",
        "write",
        b_id_group,
        principal_id,
        "removeFarmFromGroup",
      )
      if (b_group_leaved !== undefined) {
        assertValidDate(b_group_leaved, "The date until which the farm is part of the group")
      }

      const periods = (await getPeriods(tx, [b_id_group])).get(b_id_group)?.get(b_id_farm) ?? []

      // Without a date the farm leaves today, but never before it last joined
      const latestJoined = Math.max(0, ...periods.map((p) => p.b_group_joined.getTime()))
      const leaved =
        b_group_leaved ?? new Date(Math.max(startOfUtcDay(new Date()).getTime(), latestJoined))
      const period = periods.find(
        (p) =>
          p.b_group_joined.getTime() <= leaved.getTime() &&
          (p.b_group_leaved === null || p.b_group_leaved.getTime() > leaved.getTime()),
      )
      if (!period) {
        // An end date on or before the start of an open period is a mistake, not a no-op
        if (
          b_group_leaved !== undefined &&
          periods.some(
            (p) =>
              p.b_group_leaved === null && p.b_group_joined.getTime() >= b_group_leaved.getTime(),
          )
        ) {
          throw new Error(
            "The end date must be after the date from which the farm is part of the group",
          )
        }
        return
      }
      if (period.b_group_joined.getTime() === leaved.getTime()) {
        if (b_group_leaved !== undefined) {
          throw new Error(
            "The end date must be after the date from which the farm is part of the group",
          )
        }
        // A membership that starts in the future has not started yet, so there is nothing to end
        if (period.b_group_joined.getTime() > Date.now()) {
          throw new Error(
            "The membership has not started yet; give an end date or change the period",
          )
        }
        // Without a date, a membership that starts today is cancelled instead of ended
        await tx
          .delete(schema.farmGroupJoining)
          .where(
            and(
              eq(schema.farmGroupJoining.b_id_group, b_id_group),
              eq(schema.farmGroupJoining.b_id_farm, b_id_farm),
              eq(schema.farmGroupJoining.b_group_joined, period.b_group_joined),
            ),
          )
        if (period.b_group_leaved !== null) {
          await deleteLeaving(tx, b_id_group, b_id_farm, period.b_group_leaved)
        }
        return
      }
      if (period.b_group_leaved !== null) {
        // A planned end date later than the given date (or today) is moved forward to it
        await deleteLeaving(tx, b_id_group, b_id_farm, period.b_group_leaved)
      }

      await tx
        .insert(schema.farmGroupLeaving)
        .values({ b_id_group, b_id_farm, b_group_leaved: leaved })
    })
  } catch (err) {
    throw handleError(err, "Exception for removeFarmFromGroup", {
      b_id_group,
      b_id_farm,
      b_group_leaved: b_group_leaved?.toString(),
    })
  }
}

/**
 * Changes the dates of an existing period in which a farm is part of a group.
 *
 * The period is identified by its current start date. The start date can be moved, the end date
 * can be set, moved or removed (`null`). The dates are the dates that users have chosen, not the
 * moment of the change. The new period may not overlap another period of the same farm in the
 * group.
 *
 * A change that makes the farm part of the group at a moment from now on at which it was not, for
 * example removing the end date of a past period, needs what adding the farm needs: the farm must
 * still belong to the organization of the group, and when it belongs through a role of the
 * organization, the principal needs read permission on the farm. Shortening a period needs neither.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal changing the period. Needs write permission on the group, and read permission on the farm when the change makes the farm part of the group from now on.
 * @param b_id_group - The identifier of the group.
 * @param b_id_farm - The identifier of the farm.
 * @param b_group_joined - The current start date of the period, which identifies it.
 * @param changes - The new dates. Omit a date to keep it. Use `null` for `b_group_leaved` to remove the end date.
 *
 * @throws {Error} If the principal lacks permission, a date is invalid, the period does not exist, the end date is not after the start date, the period would overlap another period of the farm, or the change makes the farm part of the group from now on while it no longer belongs to the organization of the group.
 *
 * @alpha
 */
export async function updateFarmGroupMembership(
  fdm: FdmType,
  principal_id: string,
  b_id_group: schema.farmGroupsTypeSelect["b_id_group"],
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  b_group_joined: schema.farmGroupJoiningTypeSelect["b_group_joined"],
  changes: {
    b_group_joined?: schema.farmGroupJoiningTypeInsert["b_group_joined"]
    b_group_leaved?: schema.farmGroupLeavingTypeInsert["b_group_leaved"] | null
  },
): Promise<void> {
  try {
    await fdm.transaction(async (tx: FdmType) => {
      await checkPermission(
        tx,
        "farm_group",
        "write",
        b_id_group,
        principal_id,
        "updateFarmGroupMembership",
      )
      // Withdrawing a report takes the farm lock too, so the link cannot end while it is checked
      await lockFarm(tx, b_id_farm)
      assertValidDate(b_group_joined, "The current start date of the period")
      if (changes.b_group_joined !== undefined) {
        assertValidDate(changes.b_group_joined, "The date from which the farm is part of the group")
      }
      if (changes.b_group_leaved) {
        assertValidDate(
          changes.b_group_leaved,
          "The date until which the farm is part of the group",
        )
      }

      const periods = (await getPeriods(tx, [b_id_group])).get(b_id_group)?.get(b_id_farm) ?? []
      const current = periods.find((p) => p.b_group_joined.getTime() === b_group_joined.getTime())
      if (!current) {
        throw new Error("Farm group membership not found")
      }

      const newJoined = changes.b_group_joined ?? current.b_group_joined
      const newLeaved =
        changes.b_group_leaved === undefined ? current.b_group_leaved : changes.b_group_leaved
      if (newLeaved && newLeaved.getTime() <= newJoined.getTime()) {
        throw new Error(
          "The end date must be after the date from which the farm is part of the group",
        )
      }
      const unchanged =
        newJoined.getTime() === current.b_group_joined.getTime() &&
        (newLeaved?.getTime() ?? null) === (current.b_group_leaved?.getTime() ?? null)
      if (unchanged) {
        return
      }

      // A farm is part of a group once at a time, so periods may touch but not overlap
      const overlaps = periods.some(
        (p) =>
          p !== current &&
          newJoined.getTime() < (p.b_group_leaved?.getTime() ?? Number.POSITIVE_INFINITY) &&
          p.b_group_joined.getTime() < (newLeaved?.getTime() ?? Number.POSITIVE_INFINITY),
      )
      if (overlaps) {
        throw new Error("The period overlaps another period of the farm in the group")
      }

      // A change that makes the farm part of the group now or later needs what adding it needs
      const next = { b_group_joined: newJoined, b_group_leaved: newLeaved }
      if (addsReachFromNow(current, next, new Date())) {
        await assertFarmMayJoinGroup(
          tx,
          principal_id,
          b_id_group,
          b_id_farm,
          "updateFarmGroupMembership",
        )
      }

      // The period consists of events, so replace them
      await tx
        .delete(schema.farmGroupJoining)
        .where(
          and(
            eq(schema.farmGroupJoining.b_id_group, b_id_group),
            eq(schema.farmGroupJoining.b_id_farm, b_id_farm),
            eq(schema.farmGroupJoining.b_group_joined, current.b_group_joined),
          ),
        )
      if (current.b_group_leaved) {
        await tx
          .delete(schema.farmGroupLeaving)
          .where(
            and(
              eq(schema.farmGroupLeaving.b_id_group, b_id_group),
              eq(schema.farmGroupLeaving.b_id_farm, b_id_farm),
              eq(schema.farmGroupLeaving.b_group_leaved, current.b_group_leaved),
            ),
          )
      }
      await tx
        .insert(schema.farmGroupJoining)
        .values({ b_id_group, b_id_farm, b_group_joined: newJoined })
      if (newLeaved) {
        await tx
          .insert(schema.farmGroupLeaving)
          .values({ b_id_group, b_id_farm, b_group_leaved: newLeaved })
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for updateFarmGroupMembership", {
      b_id_group,
      b_id_farm,
      b_group_joined: b_group_joined?.toString(),
    })
  }
}

/**
 * Deletes a period in which a farm is part of a group, as if the farm never was part of the group
 * in that period.
 *
 * Unlike `removeFarmFromGroup`, which records an end date and keeps the history, this deletes
 * the joining event and, when present, the leaving event of the period. Use it to correct a period
 * that was recorded by mistake. Other periods of the farm in the group are kept.
 *
 * @param fdm The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The identifier of the principal deleting the period. Needs write permission on the group.
 * @param b_id_group - The identifier of the group.
 * @param b_id_farm - The identifier of the farm.
 * @param b_group_joined - The start date of the period, which identifies it.
 *
 * @throws {Error} If the principal lacks write permission, the date is invalid or the period does not exist.
 *
 * @alpha
 */
export async function removeFarmGroupMembership(
  fdm: FdmType,
  principal_id: string,
  b_id_group: schema.farmGroupsTypeSelect["b_id_group"],
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
  b_group_joined: schema.farmGroupJoiningTypeSelect["b_group_joined"],
): Promise<void> {
  try {
    await fdm.transaction(async (tx: FdmType) => {
      await checkPermission(
        tx,
        "farm_group",
        "write",
        b_id_group,
        principal_id,
        "removeFarmGroupMembership",
      )
      assertValidDate(b_group_joined, "The start date of the period")

      const periods = (await getPeriods(tx, [b_id_group])).get(b_id_group)?.get(b_id_farm) ?? []
      const period = periods.find((p) => p.b_group_joined.getTime() === b_group_joined.getTime())
      if (!period) {
        throw new Error("Farm group membership not found")
      }

      await tx
        .delete(schema.farmGroupJoining)
        .where(
          and(
            eq(schema.farmGroupJoining.b_id_group, b_id_group),
            eq(schema.farmGroupJoining.b_id_farm, b_id_farm),
            eq(schema.farmGroupJoining.b_group_joined, period.b_group_joined),
          ),
        )
      if (period.b_group_leaved) {
        await deleteLeaving(tx, b_id_group, b_id_farm, period.b_group_leaved)
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for removeFarmGroupMembership", {
      b_id_group,
      b_id_farm,
      b_group_joined: b_group_joined?.toString(),
    })
  }
}

/**
 * Checks whether a period of a farm in a farm group lies (partly) in a calendar year.
 *
 * `b_group_leaved` is the first day the farm is no longer part of the group, so a period that
 * ends on 1 January does not reach into that year. Dates are compared as `YYYY-MM-DD` days.
 *
 * @param membership - The period of the farm in the group.
 * @param year - The calendar year. When `undefined`, every period counts.
 * @returns `true` when the period overlaps the year.
 */
export function isFarmGroupMembershipInYear(
  membership: Pick<FarmGroupMembership, "b_group_joined" | "b_group_leaved">,
  year: number | undefined,
): boolean {
  if (year === undefined) return true
  const toDay = (date: Date | string) =>
    typeof date === "string" ? date.slice(0, 10) : date.toISOString().slice(0, 10)
  return (
    toDay(membership.b_group_joined) < `${year + 1}-01-01` &&
    (membership.b_group_leaved === null || toDay(membership.b_group_leaved) > `${year}-01-01`)
  )
}

/**
 * Returns the farms that are part of a farm group at some point in a calendar year.
 *
 * @param group - The farm group, for example from `getFarmGroup`.
 * @param year - The calendar year. When `undefined`, all farms that were ever part of the group are returned.
 * @returns The unique farm IDs, in the order of the periods.
 */
export function getFarmIdsOfFarmGroupInYear(
  group: Pick<FarmGroup, "memberships">,
  year: number | undefined,
): string[] {
  return [
    ...new Set(
      group.memberships
        .filter((membership) => isFarmGroupMembershipInYear(membership, year))
        .map((membership) => membership.b_id_farm),
    ),
  ]
}

/**
 * Returns which of the given farm groups the principal may read, and the farms that are part of
 * those groups now. It writes no audit entries, and a group the principal cannot read, or that no
 * longer exists, is left out and adds no farms.
 *
 * @param fdm - The FDM instance providing the connection to the database. The instance can be created with {@link createFdmServer}.
 * @param principal_id - The principal whose access to the groups counts.
 * @param b_id_groups - The identifiers of the groups.
 * @returns The unique IDs of the readable groups and of their current farms.
 * @internal
 */
export async function getReadableFarmGroupsWithCurrentFarms(
  fdm: FdmType,
  principal_id: string,
  b_id_groups: string[],
): Promise<{ b_id_groups: string[]; b_id_farms: string[] }> {
  const readable = new Set(await listResources(fdm, "farm_group", "read", principal_id))
  const ids = [...new Set(b_id_groups.filter((id) => readable.has(id)))]
  const periods = await getPeriods(fdm, ids)
  return {
    b_id_groups: ids,
    b_id_farms: [...new Set(ids.flatMap((id) => summarizeMembers(periods.get(id)).b_id_farms))],
  }
}

/**
 * Returns the IDs of the farm groups of the given organizations. It checks no permissions and
 * writes no audit entries: the caller checks that the principal is a member of each organization.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param b_id_organizations - The identifiers of the organizations.
 * @returns The IDs of their farm groups.
 * @internal
 */
export async function getFarmGroupIdsOfOrganizations(
  fdm: FdmType,
  b_id_organizations: string[],
): Promise<string[]> {
  if (b_id_organizations.length === 0) return []
  const groups: { b_id_group: string }[] = await fdm
    .select({ b_id_group: schema.farmGroups.b_id_group })
    .from(schema.farmGroups)
    .where(inArray(schema.farmGroups.b_id_organization, b_id_organizations))
  return groups.map((group) => group.b_id_group)
}

/**
 * Returns the IDs of the farms an organization has access to, for a member of that organization.
 * Use it to calculate results for all farms of an organization, as the organization overview of
 * the web app does.
 *
 * During a request made with an API key, the key must reach the organization or one of its farm
 * groups, and only the farms within the key's scope are returned. A key restricted to farm groups
 * can so tell which of its farms the organization of its groups has access to.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The user requesting the farms. Must be a member of the organization.
 * @param b_id_organization - The organization.
 * @returns The IDs of the farms the organization has access to.
 * @throws When the user is not a member of the organization, or the API key reaches neither the
 *   organization nor one of its farm groups.
 */
export async function getFarmIdsOfOrganization(
  fdm: FdmType,
  principal_id: string,
  b_id_organization: string,
): Promise<string[]> {
  try {
    const reachesOrganization = narrowToScope("organization", [b_id_organization]).length > 0
    const reachesGroupOfOrganization =
      !reachesOrganization &&
      narrowToScope("farm_group", await getFarmGroupIdsOfOrganizations(fdm, [b_id_organization]))
        .length > 0
    // getFarms narrows the farms to the scope of the key
    await assertOrganizationMember(
      fdm,
      principal_id,
      b_id_organization,
      undefined,
      reachesGroupOfOrganization ? "list" : "read",
    )
    const farms = await getFarms(fdm, b_id_organization)
    return farms.map((farm) => farm.b_id_farm)
  } catch (err) {
    throw handleError(err, "Exception for getFarmIdsOfOrganization", { b_id_organization })
  }
}
