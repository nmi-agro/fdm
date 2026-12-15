import { type FarmGroup, getFarms, listReceivedReports } from "@nmi-agro/fdm-core"
import { data } from "react-router"
import { auth } from "~/lib/auth.server"
import { fdm } from "~/lib/fdm.server"

/**
 * The farms an organization can put in its groups, sorted by name: the farms it has a role on
 * and the farms that share a report with it now. A group grants nothing on a farm, so a farm
 * that only shared a report stays out of every page that reads live farm data.
 *
 * @param principal_id - The signed-in member of the organization.
 * @param organization_id - The organization.
 * @returns The farms with their names.
 */
export async function getGroupableFarms(
  principal_id: string,
  organization_id: string,
): Promise<{ b_id_farm: string; b_name_farm: string | null }[]> {
  const [farms, received] = await Promise.all([
    getFarms(fdm, organization_id),
    listReceivedReports(fdm, principal_id, organization_id),
  ])
  const byId = new Map<string, string | null>()
  for (const farm of farms) byId.set(farm.b_id_farm, farm.b_name_farm)
  for (const report of received) {
    if (report.b_id_report && !byId.has(report.b_id_farm)) {
      byId.set(report.b_id_farm, report.b_name_farm)
    }
  }
  return [...byId]
    .map(([b_id_farm, b_name_farm]) => ({ b_id_farm, b_name_farm }))
    .sort((a, b) => (a.b_name_farm ?? "").localeCompare(b.b_name_farm ?? "", "nl"))
}

/**
 * Finds the organization of the route among the organizations of the signed-in user.
 *
 * @param request - The request, used to identify the user.
 * @param slug - The slug of the organization from the route.
 * @returns The organization.
 * @throws A 404 response when the slug is missing or the user is not a member.
 */
export async function getOrganizationForGroups(request: Request, slug: string | undefined) {
  if (!slug) {
    throw data("not found: organization", { status: 404, statusText: "not found: organization" })
  }
  const organizations = await auth.api.listOrganizations({ headers: request.headers })
  const organization = organizations.find((org) => org.slug === slug)
  if (!organization) {
    throw data("not found: organization", { status: 404, statusText: "not found: organization" })
  }
  return organization
}

/** Formats a date as `YYYY-MM-DD`. */
export function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * Prepares a farm group for the interface: dates become `YYYY-MM-DD` strings and periods of farms
 * that are no longer part of the organization are left out.
 *
 * @param group - The farm group from `fdm-core`.
 * @param farmNames - The names of the farms of the organization, by farm id.
 * @returns The group with its periods.
 */
export function serializeGroup(group: FarmGroup, farmNames: Map<string, string | null>) {
  return {
    b_id_group: group.b_id_group,
    b_name_group: group.b_name_group,
    memberships: group.memberships
      .filter((membership) => farmNames.has(membership.b_id_farm))
      .map((membership) => ({
        b_id_farm: membership.b_id_farm,
        b_name_farm: farmNames.get(membership.b_id_farm) ?? null,
        b_group_joined: toDateString(membership.b_group_joined),
        b_group_leaved: membership.b_group_leaved ? toDateString(membership.b_group_leaved) : null,
      })),
  }
}
