import type { FdmType } from "@nmi-agro/fdm-core"
import {
  checkPermission,
  fdmSchema,
  getPrincipals,
  getReport,
  leaveFarmGroupsWhenUnlinked,
  listReceivedReports,
  shareReport,
} from "@nmi-agro/fdm-core"
import { and, eq, inArray } from "drizzle-orm"
import type { DataRequest, DataRequestEligibility, DataRequestParticipation } from "./types"
import { checkEligibility } from "./eligibility"
import { assertOrganizationRole, getLatestVersions, getOrganizationOfRequest } from "./requests"

const NOT_FOUND = "Data request not found"

/** The organization that placed a data request, as a farm sees it. */
export interface DataRequestOrganization {
  b_id_organization: string
  name: string
  slug: string
  /** Verified by the platform operator. */
  isVerified: boolean
}

/** A data request as a farm sees it: without the KvK list. */
export interface DataRequestForFarm {
  request: DataRequest
  organization: DataRequestOrganization
  eligibility: DataRequestEligibility
  /** How the farm takes part, or `null` when it never did. */
  participation: DataRequestParticipation | null
}

/** Whether new farms can still join: the deadline and the end date of access have not passed. */
function isOpen(request: DataRequest, now = new Date()): boolean {
  return (
    (!request.b_request_deadline || request.b_request_deadline > now) &&
    (!request.b_request_access_end || request.b_request_access_end > now)
  )
}

/** Hides the KvK list, which only admins of the organization may see. */
function forFarm(request: DataRequest): DataRequest {
  return { ...request, b_request_businessids: null }
}

/**
 * Reads how farms take part in data requests. Internal: callers check access first.
 *
 * @param latest - The data requests as they are now, to tell whether a request changed since.
 */
async function getParticipations(
  fdm: FdmType,
  filter: { b_id_request?: string; b_id_farm?: string },
  latest: Map<string, DataRequest>,
): Promise<DataRequestParticipation[]> {
  const where = (
    table: typeof fdmSchema.dataRequestJoining | typeof fdmSchema.dataRequestLeaving,
  ) =>
    and(
      filter.b_id_request ? eq(table.b_id_request, filter.b_id_request) : undefined,
      filter.b_id_farm ? eq(table.b_id_farm, filter.b_id_farm) : undefined,
    )
  const joinings = await fdm
    .select({
      b_id_request: fdmSchema.dataRequestJoining.b_id_request,
      b_id_farm: fdmSchema.dataRequestJoining.b_id_farm,
      b_id_request_version: fdmSchema.dataRequestJoining.b_id_request_version,
      b_request_joined: fdmSchema.dataRequestJoining.b_request_joined,
      b_request_version: fdmSchema.dataRequestVersions.b_request_version,
    })
    .from(fdmSchema.dataRequestJoining)
    .innerJoin(
      fdmSchema.dataRequestVersions,
      eq(
        fdmSchema.dataRequestJoining.b_id_request_version,
        fdmSchema.dataRequestVersions.b_id_request_version,
      ),
    )
    .where(where(fdmSchema.dataRequestJoining))
  const leavings = await fdm
    .select({
      b_id_request: fdmSchema.dataRequestLeaving.b_id_request,
      b_id_farm: fdmSchema.dataRequestLeaving.b_id_farm,
      b_request_leaved: fdmSchema.dataRequestLeaving.b_request_leaved,
    })
    .from(fdmSchema.dataRequestLeaving)
    .where(where(fdmSchema.dataRequestLeaving))

  const participations = new Map<string, DataRequestParticipation>()
  for (const joining of joinings) {
    const key = `${joining.b_id_request}|${joining.b_id_farm}`
    const current = participations.get(key)
    if (current && current.b_request_joined >= joining.b_request_joined) continue
    participations.set(key, {
      b_id_request: joining.b_id_request,
      b_id_farm: joining.b_id_farm,
      active: true,
      b_id_request_version: joining.b_id_request_version,
      b_request_version: joining.b_request_version,
      b_request_joined: joining.b_request_joined,
      b_request_leaved: null,
      changed:
        latest.get(joining.b_id_request)?.b_id_request_version !== joining.b_id_request_version,
    })
  }
  for (const leaving of leavings) {
    const participation = participations.get(`${leaving.b_id_request}|${leaving.b_id_farm}`)
    if (participation && leaving.b_request_leaved >= participation.b_request_joined) {
      participation.active = false
      participation.b_request_leaved = leaving.b_request_leaved
    }
  }
  return [...participations.values()]
}

/** Names and verification of organizations, as a farm may see them. */
async function getOrganizations(
  fdm: FdmType,
  b_id_organizations: string[],
): Promise<Map<string, DataRequestOrganization>> {
  const principals = await getPrincipals(fdm, [...new Set(b_id_organizations)])
  const result = new Map<string, DataRequestOrganization>()
  for (const [id, principal] of principals) {
    result.set(id, {
      b_id_organization: id,
      name: principal.displayUserName ?? principal.username,
      slug: principal.username,
      isVerified: principal.isVerified,
    })
  }
  return result
}

/**
 * Lists the data requests of a farm: the ones it takes part in or took part in, and the open
 * requests it fits ("Uitvragen voor uw bedrijf"). A request the farm does not fit is left out; the
 * farm is not told which criterion it misses.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - A user who may read the farm.
 * @param b_id_farm - The farm.
 * @returns The requests with their organization and, per request, the participation or eligibility.
 */
export async function listDataRequestsForFarm(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
): Promise<{ participating: DataRequestForFarm[]; open: DataRequestForFarm[] }> {
  await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "listDataRequestsForFarm")

  const all = await getLatestVersions(fdm, {}, true)
  const latest = new Map(all.map((request) => [request.b_id_request, request]))
  const participations = await getParticipations(fdm, { b_id_farm }, latest)
  const organizations = await getOrganizations(
    fdm,
    all.map((request) => request.b_id_organization),
  )

  const participating: DataRequestForFarm[] = []
  const open: DataRequestForFarm[] = []
  for (const request of all) {
    const organization = organizations.get(request.b_id_organization)
    if (!organization) continue
    const participation =
      participations.find((p) => p.b_id_request === request.b_id_request) ?? null
    if (participation?.active) {
      participating.push({
        request: forFarm(request),
        organization,
        eligibility: await checkEligibility(fdm, principal_id, b_id_farm, request),
        participation,
      })
      continue
    }
    if (!isOpen(request)) {
      if (participation) {
        participating.push({
          request: forFarm(request),
          organization,
          eligibility: { fits: false },
          participation,
        })
      }
      continue
    }
    const eligibility = await checkEligibility(fdm, principal_id, b_id_farm, request)
    if (eligibility.fits) {
      open.push({ request: forFarm(request), organization, eligibility, participation })
    } else if (participation) {
      participating.push({ request: forFarm(request), organization, eligibility, participation })
    }
  }
  return { participating, open }
}

/**
 * Gets a data request for the consent screen of a farm: what it asks, the organization, whether
 * the farm fits and how it takes part. A request that the farm never took part in and that is
 * closed or does not fit the farm is "not found", so the farm learns nothing about it.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - A user who may read the farm.
 * @param b_id_request - The data request.
 * @param b_id_farm - The farm.
 */
export async function getDataRequestForFarm(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
  b_id_farm: string,
): Promise<DataRequestForFarm> {
  await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "getDataRequestForFarm")
  const [request] = await getLatestVersions(fdm, { b_id_requests: [b_id_request] }, true)
  if (!request) throw new Error(NOT_FOUND)

  const [participation] = await getParticipations(
    fdm,
    { b_id_request, b_id_farm },
    new Map([[b_id_request, request]]),
  )
  const eligibility = await checkEligibility(fdm, principal_id, b_id_farm, request)
  if (!participation && (!isOpen(request) || !eligibility.fits)) {
    throw new Error(NOT_FOUND)
  }
  const organization = (await getOrganizations(fdm, [request.b_id_organization])).get(
    request.b_id_organization,
  )
  if (!organization) throw new Error(NOT_FOUND)
  return {
    request: forFarm(request),
    organization,
    eligibility,
    participation: participation ?? null,
  }
}

/**
 * Lets a farm take part in a data request by accepting its current version ("Deelnemen"). When the
 * request changed since the farm accepted it, this accepts the new version.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The user accepting. Needs the `share` action on the farm (the owner).
 * @param b_id_request - The data request.
 * @param b_id_farm - The farm.
 * @throws When the request is closed, the farm does not fit, or it already accepted this version.
 */
export async function joinDataRequest(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
  b_id_farm: string,
): Promise<void> {
  await checkPermission(fdm, "farm", "share", b_id_farm, principal_id, "joinDataRequest")
  const { request, participation, eligibility } = await getDataRequestForFarm(
    fdm,
    principal_id,
    b_id_request,
    b_id_farm,
  )
  if (participation?.active && !participation.changed) {
    throw new Error("The farm already takes part in this data request")
  }
  // A farm that takes part can accept a changed request after the deadline; a new farm cannot join
  if (!participation?.active && !isOpen(request)) {
    throw new Error("This data request is closed")
  }
  if (!eligibility.fits) {
    throw new Error(NOT_FOUND)
  }
  await fdm.insert(fdmSchema.dataRequestJoining).values({
    b_id_request,
    b_id_farm,
    b_id_request_version: request.b_id_request_version,
    b_joined_by: principal_id,
  })
}

/**
 * Ends the participation of a farm in a data request ("Deelname beëindigen"), by the farm or by
 * the organization. Reports already submitted stay shared until the farm withdraws them or the end
 * date of access passes. When nothing else links the farm to the organization, it leaves the
 * organization's farm groups.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The farm owner (`share` on the farm) or an owner or admin of the organization.
 * @param b_id_request - The data request.
 * @param b_id_farm - The farm.
 */
export async function leaveDataRequest(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
  b_id_farm: string,
): Promise<void> {
  const b_id_organization = await getOrganizationOfRequest(fdm, b_id_request)
  const byFarm = await checkPermission(
    fdm,
    "farm",
    "share",
    b_id_farm,
    principal_id,
    "leaveDataRequest",
    false,
  )
  if (!byFarm) {
    await assertOrganizationRole(fdm, principal_id, b_id_organization, ["owner", "admin"])
  }
  const [request] = await getLatestVersions(fdm, { b_id_requests: [b_id_request] }, false)
  const [participation] = await getParticipations(
    fdm,
    { b_id_request, b_id_farm },
    new Map([[b_id_request, request]]),
  )
  if (!participation?.active) {
    throw new Error("The farm does not take part in this data request")
  }
  await fdm.insert(fdmSchema.dataRequestLeaving).values({
    b_id_request,
    b_id_farm,
    b_leaved_by: principal_id,
  })
  await leaveFarmGroupsWhenUnlinked(fdm, principal_id, b_id_organization, b_id_farm)
}

/**
 * Submits a report of a farm for a data request it takes part in ("Indienen"): shares the report
 * with the organization of the request. A report of the same type and year submitted earlier is
 * replaced ("Opnieuw indienen"), so the organization has one current report per year. A report
 * submitted after the deadline is accepted and marked as late.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The farm owner (`share` on the farm).
 * @param b_id_request - The data request.
 * @param b_id_farm - The farm.
 * @param b_id_report - A report of the farm of the requested type and one of the requested years.
 * @returns The sharing, whether it replaced an earlier report, and whether it came after the deadline.
 */
export async function submitReport(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
  b_id_farm: string,
  b_id_report: string,
): Promise<{ b_id_sharing: string; replaced: boolean; afterDeadline: boolean }> {
  await checkPermission(fdm, "farm", "share", b_id_farm, principal_id, "submitReport")
  const { request, participation } = await getDataRequestForFarm(
    fdm,
    principal_id,
    b_id_request,
    b_id_farm,
  )
  if (!participation?.active) {
    throw new Error("The farm does not take part in this data request")
  }
  if (participation.changed) {
    throw new Error("The data request changed; accept it again before submitting")
  }
  const report = await getReport(fdm, principal_id, b_id_report)
  if (!report || report.b_id_farm !== b_id_farm) {
    throw new Error("The report is not a report of this farm")
  }
  if (report.b_report_type !== request.b_report_type) {
    throw new Error("The data request asks for another report type")
  }
  if (!request.b_request_years.includes(report.b_report_year)) {
    throw new Error("The data request does not ask for this year")
  }

  const shared = await shareReport(fdm, principal_id, b_id_report, request.b_id_organization, {
    b_id_request,
  })
  return {
    ...shared,
    afterDeadline: request.b_request_deadline !== null && new Date() > request.b_request_deadline,
  }
}

/** A farm that takes part in a data request, as the organization sees it. */
export interface DataRequestParticipant {
  b_id_farm: string
  b_name_farm: string | null
  participation: DataRequestParticipation
  /** The reports submitted for the request, per year, including withdrawn and replaced ones. */
  submissions: {
    b_id_sharing: string
    b_report_year: number
    /** Set while the report is shared; the organization reads it with this ID. */
    b_id_report: string | null
    b_report_date: Date
    b_sharing_date: Date
    b_unsharing_reason: "withdrawn" | "replaced" | "expired" | null
    /** Submitted after the deadline of the request. */
    afterDeadline: boolean
  }[]
}

/**
 * Lists the farms that take part or took part in a data request, with the reports they submitted,
 * for the members of its organization. The organization learns the farm name when the farm accepts
 * the request; it gets no access to the farm.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - A member of the organization of the request.
 * @param b_id_request - The data request.
 */
export async function listDataRequestParticipants(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
): Promise<DataRequestParticipant[]> {
  const b_id_organization = await getOrganizationOfRequest(fdm, b_id_request)
  await assertOrganizationRole(fdm, principal_id, b_id_organization)
  const [request] = await getLatestVersions(fdm, { b_id_requests: [b_id_request] }, false)
  const participations = await getParticipations(
    fdm,
    { b_id_request },
    new Map([[b_id_request, request]]),
  )
  if (participations.length === 0) return []

  const farms = await fdm
    .select({ b_id_farm: fdmSchema.farms.b_id_farm, b_name_farm: fdmSchema.farms.b_name_farm })
    .from(fdmSchema.farms)
    .where(
      inArray(
        fdmSchema.farms.b_id_farm,
        participations.map((participation) => participation.b_id_farm),
      ),
    )
  const names = new Map(
    farms.map((farm: { b_id_farm: string; b_name_farm: string | null }) => [
      farm.b_id_farm,
      farm.b_name_farm,
    ]),
  )
  const received = (await listReceivedReports(fdm, principal_id, b_id_organization)).filter(
    (entry) => entry.b_id_request === b_id_request,
  )

  return participations.map((participation) => ({
    b_id_farm: participation.b_id_farm,
    b_name_farm: names.get(participation.b_id_farm) ?? null,
    participation,
    submissions: received
      .filter((entry) => entry.b_id_farm === participation.b_id_farm)
      .map((entry) => ({
        b_id_sharing: entry.b_id_sharing,
        b_report_year: entry.b_report_year,
        b_id_report: entry.b_id_report,
        b_report_date: entry.b_report_date,
        b_sharing_date: entry.b_sharing_date,
        b_unsharing_reason: entry.b_unsharing_reason,
        afterDeadline:
          request.b_request_deadline !== null && entry.b_sharing_date > request.b_request_deadline,
      })),
  }))
}
