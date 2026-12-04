import type { MultiPolygon, Polygon } from "geojson"
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"
import { z } from "zod"
import type {
  DataRequest,
  DataRequestDefinition,
  DataRequestForFarm,
  DataRequestNotification,
  DataRequestOrganization,
  DataRequestParticipant,
  DataRequestParticipation,
} from "./data-request.types"
import type { FdmType } from "./fdm.types"
import { checkPermission, revokePrincipal } from "./authorization"
import { checkEligibility } from "./data-request-eligibility"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import * as authZSchema from "./db/schema-authz"
import { handleError } from "./error"
import { leaveGroupsWhenUnlinked } from "./farm-group"
import { lockFarm } from "./farm-scope"
import { createId } from "./id"
import { assertOrganizationMember } from "./organization"
import { getPrincipals } from "./principal"
import { getReport } from "./report"
import { listReceivedReports, reportTypeIsAvailable, shareReport } from "./report-sharing"
import { endExpiredSharings, getCurrentSharings } from "./report-sharing-state"

const PERMISSION_DENIED = "Principal does not have permission to perform this action"
const NOT_FOUND = "Data request not found"

/** The organization roles that may place, change and end data requests and see the KvK list. */
const ADMIN_ROLES = ["owner", "admin"]

// ---------------------------------------------------------------------------------------------
// The definition of a data request
// ---------------------------------------------------------------------------------------------

const geometrySchema = z.custom<Polygon | MultiPolygon>(
  (value) =>
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    "coordinates" in value &&
    (value.type === "Polygon" || value.type === "MultiPolygon"),
  { message: "The region must be a GeoJSON Polygon or MultiPolygon" },
)
const codesSchema = z.array(z.string().trim().min(1)).min(1).nullable().optional()

/** The rules a data request definition must meet. */
const definitionSchema = z
  .object({
    b_request_title: z.string().trim().min(1),
    b_request_purpose: z.string().trim().min(1),
    b_report_type: z.string().min(1),
    b_request_years: z.array(z.int().min(2000).max(2100)).min(1),
    b_request_deadline: z.date().nullable().optional(),
    b_request_access_end: z.date().nullable().optional(),
    b_request_region: geometrySchema.nullable().optional(),
    b_request_cultivations: codesSchema,
    b_request_croprotations: codesSchema,
    b_request_species: codesSchema,
    b_request_businessids: codesSchema,
    b_request_link_only: z.boolean().optional(),
  })
  .refine(
    (definition) =>
      !definition.b_request_deadline ||
      !definition.b_request_access_end ||
      definition.b_request_access_end > definition.b_request_deadline,
    { message: "The end date of access must be after the deadline" },
  )

/** Validates a definition and brings it in the stored form (region as MultiPolygon, years sorted). */
function parseDefinition(definition: DataRequestDefinition) {
  const parsed = definitionSchema.safeParse(definition)
  if (!parsed.success) {
    throw new Error(
      `Invalid data request: ${parsed.error.issues
        .map((issue) => `${issue.path.join(".") || "request"}: ${issue.message}`)
        .join("; ")}`,
    )
  }
  const region = parsed.data.b_request_region
  return {
    ...parsed.data,
    b_request_years: [...new Set(parsed.data.b_request_years)].sort((a, b) => a - b),
    b_request_region:
      region?.type === "Polygon"
        ? ({ type: "MultiPolygon", coordinates: [region.coordinates] } satisfies MultiPolygon)
        : (region ?? null),
  }
}

/** The roles of a user in an organization; empty when the user is not a member. */
async function getOrganizationRoles(
  tx: FdmType,
  principal_id: string,
  b_id_organization: string,
): Promise<string[]> {
  const rows = await tx
    .select({ role: authNSchema.member.role })
    .from(authNSchema.member)
    .where(
      and(
        eq(authNSchema.member.organizationId, b_id_organization),
        eq(authNSchema.member.userId, principal_id),
      ),
    )
  return rows.map((row: { role: string }) => row.role)
}

/**
 * Validates a definition and throws unless the user may place it for the organization: an owner
 * or admin of an organization the platform operator verified, asking for a report type it may use.
 * That the report type is registered is up to the caller, which knows the registry of fdm-reports.
 */
async function parseAndAuthorize(
  tx: FdmType,
  principal_id: string,
  b_id_organization: string,
  definition: DataRequestDefinition,
) {
  await assertOrganizationMember(tx, principal_id, b_id_organization, ADMIN_ROLES)
  const parsed = parseDefinition(definition)
  const organization = (await getPrincipals(tx, [b_id_organization])).get(b_id_organization)
  if (!organization?.isVerified) {
    throw new Error("Only verified organizations can place data requests")
  }
  if (!(await reportTypeIsAvailable(tx, parsed.b_report_type, b_id_organization))) {
    throw new Error("This report type is not available to this organization")
  }
  return parsed
}

/**
 * Throws when another data request of the organization asks for the same report type in one of
 * these years: an organization has one data request per report type and year. The caller holds
 * the lock of the organization's requests (see {@link lockRequestsOfOrganization}).
 */
async function assertYearsAvailable(
  tx: FdmType,
  b_id_organization: string,
  b_report_type: string,
  b_request_years: number[],
  b_id_request?: string,
): Promise<void> {
  const others = await getLatestVersions(tx, { b_id_organization }, { withBusinessIds: false })
  for (const other of others) {
    if (other.b_id_request === b_id_request || other.b_report_type !== b_report_type) continue
    const year = b_request_years.find((y) => other.b_request_years.includes(y))
    if (year !== undefined) {
      throw new Error(`The organization already has a data request for this report type in ${year}`)
    }
  }
}

/**
 * Takes an advisory lock on the data requests of an organization for the rest of the transaction,
 * so that two requests placed or changed at the same time cannot both claim a year.
 */
async function lockRequestsOfOrganization(tx: FdmType, b_id_organization: string): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`data_requests|${b_id_organization}`}))`,
  )
}

/** Inserts a version of a data request. */
async function insertVersion(
  tx: FdmType,
  principal_id: string,
  b_id_request: string,
  b_request_version: number,
  definition: ReturnType<typeof parseDefinition>,
): Promise<void> {
  await tx.insert(schema.dataRequestVersions).values({
    b_id_request_version: createId(),
    b_id_request,
    b_request_version,
    b_request_title: definition.b_request_title,
    b_request_purpose: definition.b_request_purpose,
    b_report_type: definition.b_report_type,
    b_request_years: definition.b_request_years,
    b_request_deadline: definition.b_request_deadline ?? null,
    b_request_access_end: definition.b_request_access_end ?? null,
    b_request_region: definition.b_request_region,
    b_request_cultivations: definition.b_request_cultivations ?? null,
    b_request_croprotations: definition.b_request_croprotations ?? null,
    b_request_species: definition.b_request_species ?? null,
    b_request_businessids: definition.b_request_businessids ?? null,
    b_request_link_only: definition.b_request_link_only ?? false,
    b_created_by: principal_id,
  })
}

/** The organization of a data request. A missing request gives the same error as a denied one. */
async function getOrganizationOfRequest(tx: FdmType, b_id_request: string): Promise<string> {
  const found = await tx
    .select({ b_id_organization: schema.dataRequests.b_id_organization })
    .from(schema.dataRequests)
    .where(eq(schema.dataRequests.b_id_request, b_id_request))
    .limit(1)
  if (found.length === 0) {
    throw new Error(PERMISSION_DENIED)
  }
  return found[0].b_id_organization
}

/** Reads the latest version of data requests. Internal: callers check access first. */
async function getLatestVersions(
  tx: FdmType,
  filter: { b_id_requests?: string[]; b_id_organization?: string },
  options: { withBusinessIds: boolean },
): Promise<DataRequest[]> {
  if (filter.b_id_requests && filter.b_id_requests.length === 0) return []
  const rows = await tx
    .select({
      b_id_request: schema.dataRequests.b_id_request,
      b_id_organization: schema.dataRequests.b_id_organization,
      version: schema.dataRequestVersions,
    })
    .from(schema.dataRequests)
    .innerJoin(
      schema.dataRequestVersions,
      eq(schema.dataRequests.b_id_request, schema.dataRequestVersions.b_id_request),
    )
    .where(
      and(
        filter.b_id_requests
          ? inArray(schema.dataRequests.b_id_request, filter.b_id_requests)
          : undefined,
        filter.b_id_organization
          ? eq(schema.dataRequests.b_id_organization, filter.b_id_organization)
          : undefined,
      ),
    )
    .orderBy(desc(schema.dataRequestVersions.b_request_version))

  const latest = new Map<string, DataRequest>()
  for (const { b_id_request, b_id_organization, version } of rows) {
    if (latest.has(b_id_request)) continue
    latest.set(b_id_request, {
      b_id_request,
      b_id_organization,
      b_id_request_version: version.b_id_request_version,
      b_request_version: version.b_request_version,
      b_request_title: version.b_request_title,
      b_request_purpose: version.b_request_purpose,
      b_report_type: version.b_report_type,
      b_request_years: version.b_request_years,
      b_request_deadline: version.b_request_deadline,
      b_request_access_end: version.b_request_access_end,
      b_request_region: (version.b_request_region as MultiPolygon | null) ?? null,
      b_request_cultivations: version.b_request_cultivations,
      b_request_croprotations: version.b_request_croprotations,
      b_request_species: version.b_request_species,
      b_request_businessids: options.withBusinessIds ? version.b_request_businessids : null,
      b_request_link_only: version.b_request_link_only,
      b_version_date: version.created,
    })
  }
  return [...latest.values()]
}

/**
 * Places a data request ("uitvraag"): an organization asks farms for a report.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - The user placing the request. Must be an owner or admin of the organization.
 * @param b_id_organization - The organization. It must be verified by the platform operator.
 * @param definition - What the request asks, see {@link DataRequestDefinition}. The caller checks
 *   that the report type is registered.
 * @returns The ID of the new data request.
 */
export async function createDataRequest(
  fdm: FdmType,
  principal_id: string,
  b_id_organization: string,
  definition: DataRequestDefinition,
): Promise<string> {
  try {
    return await fdm.transaction(async (tx: FdmType) => {
      const parsed = await parseAndAuthorize(tx, principal_id, b_id_organization, definition)
      await lockRequestsOfOrganization(tx, b_id_organization)
      await assertYearsAvailable(
        tx,
        b_id_organization,
        parsed.b_report_type,
        parsed.b_request_years,
      )
      const b_id_request = createId()
      await tx.insert(schema.dataRequests).values({ b_id_request, b_id_organization })
      await insertVersion(tx, principal_id, b_id_request, 1, parsed)
      return b_id_request
    })
  } catch (err) {
    throw handleError(err, "Exception for createDataRequest", { principal_id, b_id_organization })
  }
}

/**
 * Changes a data request by adding a new version. Earlier versions stay as they were. A farm that
 * takes part keeps submitting under the version it accepted until it accepts the new one; reports
 * already submitted stay shared.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - The user changing the request. Must be an owner or admin of its organization.
 * @param b_id_request - The data request.
 * @param definition - The new definition, see {@link DataRequestDefinition}.
 */
export async function updateDataRequest(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
  definition: DataRequestDefinition,
): Promise<void> {
  try {
    await fdm.transaction(async (tx: FdmType) => {
      const b_id_organization = await getOrganizationOfRequest(tx, b_id_request)
      const parsed = await parseAndAuthorize(tx, principal_id, b_id_organization, definition)
      // Also makes two changes at the same time get consecutive version numbers
      await lockRequestsOfOrganization(tx, b_id_organization)
      await assertYearsAvailable(
        tx,
        b_id_organization,
        parsed.b_report_type,
        parsed.b_request_years,
        b_id_request,
      )
      const latest = await tx
        .select({ b_request_version: schema.dataRequestVersions.b_request_version })
        .from(schema.dataRequestVersions)
        .where(eq(schema.dataRequestVersions.b_id_request, b_id_request))
        .orderBy(desc(schema.dataRequestVersions.b_request_version))
        .limit(1)
      await insertVersion(
        tx,
        principal_id,
        b_id_request,
        (latest[0]?.b_request_version ?? 0) + 1,
        parsed,
      )
    })
  } catch (err) {
    throw handleError(err, "Exception for updateDataRequest", { principal_id, b_id_request })
  }
}

/**
 * Deletes a data request ("Uitvraag verwijderen") with its versions and the participations of
 * farms. The reports submitted for it are no longer shared: the organization keeps the entries in
 * its received reports, without content and with reason `request_removed`, and the farms keep
 * their reports. Farms that nothing else links to the organization leave its farm groups.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - The user deleting the request. Must be an owner or admin of its organization.
 * @param b_id_request - The data request.
 */
export async function removeDataRequest(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
): Promise<void> {
  try {
    await fdm.transaction(async (tx: FdmType) => {
      const b_id_organization = await getOrganizationOfRequest(tx, b_id_request)
      await assertOrganizationMember(tx, principal_id, b_id_organization, ADMIN_ROLES)

      const joined = await tx
        .selectDistinct({ b_id_farm: schema.dataRequestJoining.b_id_farm })
        .from(schema.dataRequestJoining)
        .where(eq(schema.dataRequestJoining.b_id_request, b_id_request))
      const shared = await tx
        .selectDistinct({ b_id_farm: schema.reportSharing.b_id_farm })
        .from(schema.reportSharing)
        .where(eq(schema.reportSharing.b_id_request, b_id_request))
      // Locked in a fixed order, so two writes that lock the same farms cannot deadlock
      const farms = [...new Set([...joined, ...shared].map((row) => row.b_id_farm))].sort()
      for (const b_id_farm of farms) {
        await lockFarm(tx, b_id_farm)
        // A sharing whose end date of access passed already ended as expired
        await endExpiredSharings(tx, { b_id_farm, b_id_organization })
      }

      for (const sharing of await getCurrentSharings(tx, { b_id_request })) {
        if (sharing.b_id_report) {
          await revokePrincipal(tx, "report", sharing.b_id_report, sharing.b_id_organization)
        }
        await tx.insert(schema.reportUnsharing).values({
          b_id_sharing: sharing.b_id_sharing,
          b_unsharing_reason: "request_removed",
          b_unshared_by: principal_id,
        })
      }
      await tx
        .update(schema.reportSharing)
        .set({ b_id_request: null, updated: new Date() })
        .where(eq(schema.reportSharing.b_id_request, b_id_request))
      // The versions, joinings and leavings go with it
      await tx.delete(schema.dataRequests).where(eq(schema.dataRequests.b_id_request, b_id_request))

      for (const b_id_farm of farms) {
        await leaveGroupsWhenUnlinked(tx, b_id_organization, b_id_farm)
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for removeDataRequest", { principal_id, b_id_request })
  }
}

/**
 * Gets a data request as it is now, for a member of its organization. The KvK list is only
 * included for owners and admins of the organization.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - A member of the organization of the request.
 * @param b_id_request - The data request.
 * @returns The latest version of the request.
 */
export async function getDataRequest(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
): Promise<DataRequest> {
  try {
    const b_id_organization = await getOrganizationOfRequest(fdm, b_id_request)
    await assertOrganizationMember(fdm, principal_id, b_id_organization)
    const roles = await getOrganizationRoles(fdm, principal_id, b_id_organization)
    const [request] = await getLatestVersions(
      fdm,
      { b_id_requests: [b_id_request] },
      { withBusinessIds: roles.some((role) => ADMIN_ROLES.includes(role)) },
    )
    return request
  } catch (err) {
    throw handleError(err, "Exception for getDataRequest", { principal_id, b_id_request })
  }
}

/**
 * Lists the data requests of an organization as they are now, newest first, for its members. The
 * KvK lists are only included for owners and admins of the organization.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - A member of the organization.
 * @param b_id_organization - The organization.
 * @returns The latest version of each request.
 */
export async function listDataRequests(
  fdm: FdmType,
  principal_id: string,
  b_id_organization: string,
): Promise<DataRequest[]> {
  try {
    await assertOrganizationMember(fdm, principal_id, b_id_organization)
    const roles = await getOrganizationRoles(fdm, principal_id, b_id_organization)
    const requests = await getLatestVersions(
      fdm,
      { b_id_organization },
      { withBusinessIds: roles.some((role) => ADMIN_ROLES.includes(role)) },
    )
    return requests.sort((a, b) => b.b_version_date.getTime() - a.b_version_date.getTime())
  } catch (err) {
    throw handleError(err, "Exception for listDataRequests", { principal_id, b_id_organization })
  }
}

// ---------------------------------------------------------------------------------------------
// Taking part in a data request
// ---------------------------------------------------------------------------------------------

/** A version a farm accepted, with its terms. */
type Joining = {
  b_id_request: string
  b_id_farm: string
  b_id_request_version: string
  b_request_version: number
  b_request_joined: Date
  b_report_type: string
  b_request_years: number[]
  b_request_deadline: Date | null
  b_request_access_end: Date | null
}

/** Whether new farms can still join: the end date of access of the request has not passed. */
function isOpen(request: DataRequest, now = new Date()): boolean {
  return !request.b_request_access_end || request.b_request_access_end > now
}

/** Hides the KvK list, which only admins of the organization may see. */
function forFarm(request: DataRequest): DataRequest {
  return { ...request, b_request_businessids: null }
}

/**
 * Reads how farms take part in data requests, with every version each farm accepted. Internal:
 * callers check access first.
 *
 * @param latest - The data requests as they are now, to tell whether a request changed since.
 */
async function getParticipations(
  tx: FdmType,
  filter: { b_id_request?: string; b_id_farm?: string },
  latest: Map<string, DataRequest>,
): Promise<(DataRequestParticipation & { joinings: Joining[] })[]> {
  const where = (table: typeof schema.dataRequestJoining | typeof schema.dataRequestLeaving) =>
    and(
      filter.b_id_request ? eq(table.b_id_request, filter.b_id_request) : undefined,
      filter.b_id_farm ? eq(table.b_id_farm, filter.b_id_farm) : undefined,
    )
  const joinings: Joining[] = await tx
    .select({
      b_id_request: schema.dataRequestJoining.b_id_request,
      b_id_farm: schema.dataRequestJoining.b_id_farm,
      b_id_request_version: schema.dataRequestJoining.b_id_request_version,
      b_request_joined: schema.dataRequestJoining.b_request_joined,
      b_request_version: schema.dataRequestVersions.b_request_version,
      b_report_type: schema.dataRequestVersions.b_report_type,
      b_request_years: schema.dataRequestVersions.b_request_years,
      b_request_deadline: schema.dataRequestVersions.b_request_deadline,
      b_request_access_end: schema.dataRequestVersions.b_request_access_end,
    })
    .from(schema.dataRequestJoining)
    .innerJoin(
      schema.dataRequestVersions,
      eq(
        schema.dataRequestJoining.b_id_request_version,
        schema.dataRequestVersions.b_id_request_version,
      ),
    )
    .where(where(schema.dataRequestJoining))
  const leavings: { b_id_request: string; b_id_farm: string; b_request_leaved: Date }[] = await tx
    .select({
      b_id_request: schema.dataRequestLeaving.b_id_request,
      b_id_farm: schema.dataRequestLeaving.b_id_farm,
      b_request_leaved: schema.dataRequestLeaving.b_request_leaved,
    })
    .from(schema.dataRequestLeaving)
    .where(where(schema.dataRequestLeaving))

  const byKey = new Map<string, Joining[]>()
  for (const joining of joinings) {
    const key = `${joining.b_id_request}|${joining.b_id_farm}`
    byKey.set(key, [...(byKey.get(key) ?? []), joining])
  }
  return [...byKey.values()].map((ofFarm) => {
    ofFarm.sort((a, b) => a.b_request_joined.getTime() - b.b_request_joined.getTime())
    const last = ofFarm[ofFarm.length - 1]
    const leaved = leavings
      .filter(
        (leaving) =>
          leaving.b_id_request === last.b_id_request &&
          leaving.b_id_farm === last.b_id_farm &&
          leaving.b_request_leaved >= last.b_request_joined,
      )
      .map((leaving) => leaving.b_request_leaved)
      .sort((a, b) => b.getTime() - a.getTime())[0]
    return {
      b_id_request: last.b_id_request,
      b_id_farm: last.b_id_farm,
      active: leaved === undefined,
      b_id_request_version: last.b_id_request_version,
      b_request_version: last.b_request_version,
      b_request_joined: last.b_request_joined,
      b_request_leaved: leaved ?? null,
      changed: latest.get(last.b_id_request)?.b_id_request_version !== last.b_id_request_version,
      accepted: {
        b_report_type: last.b_report_type,
        b_request_years: last.b_request_years,
        b_request_deadline: last.b_request_deadline,
        b_request_access_end: last.b_request_access_end,
      },
      joinings: ofFarm,
    }
  })
}

/** Leaves out the version history, which is not part of the public participation. */
function toParticipation({
  joinings: _joinings,
  ...participation
}: DataRequestParticipation & { joinings: Joining[] }): DataRequestParticipation {
  return participation
}

/** Names, verification and logos of organizations, as a farm may see them. */
async function getOrganizations(
  tx: FdmType,
  b_id_organizations: string[],
): Promise<Map<string, DataRequestOrganization>> {
  const principals = await getPrincipals(tx, [...new Set(b_id_organizations)])
  const result = new Map<string, DataRequestOrganization>()
  for (const [id, principal] of principals) {
    result.set(id, {
      b_id_organization: id,
      name: principal.displayUserName ?? principal.username,
      slug: principal.username,
      isVerified: principal.isVerified,
      logo: principal.image,
    })
  }
  return result
}

/** When the farm declined each of these data requests ("Niet deelnemen"), by request. */
async function getDeclinings(
  tx: FdmType,
  b_id_farm: string,
  b_id_request?: string,
): Promise<Map<string, Date>> {
  const rows = await tx
    .select({
      b_id_request: schema.dataRequestDeclining.b_id_request,
      b_request_declined: schema.dataRequestDeclining.b_request_declined,
    })
    .from(schema.dataRequestDeclining)
    .where(
      and(
        eq(schema.dataRequestDeclining.b_id_farm, b_id_farm),
        b_id_request ? eq(schema.dataRequestDeclining.b_id_request, b_id_request) : undefined,
      ),
    )
  return new Map(rows.map((row) => [row.b_id_request, row.b_request_declined]))
}

/** A data request for a farm, see {@link getDataRequestForFarm}. Internal: callers check first. */
async function readDataRequestForFarm(
  tx: FdmType,
  principal_id: string,
  b_id_request: string,
  b_id_farm: string,
): Promise<DataRequestForFarm> {
  const [request] = await getLatestVersions(
    tx,
    { b_id_requests: [b_id_request] },
    { withBusinessIds: true },
  )
  if (!request) throw new Error(NOT_FOUND)

  const [found] = await getParticipations(
    tx,
    { b_id_request, b_id_farm },
    new Map([[b_id_request, request]]),
  )
  const eligibility = await checkEligibility(tx, principal_id, b_id_farm, request)
  if (!found && (!isOpen(request) || !eligibility.fits)) {
    throw new Error(NOT_FOUND)
  }
  const organization = (await getOrganizations(tx, [request.b_id_organization])).get(
    request.b_id_organization,
  )
  if (!organization) throw new Error(NOT_FOUND)
  const declinings = await getDeclinings(tx, b_id_farm, b_id_request)
  return {
    request: forFarm(request),
    organization,
    eligibility,
    participation: found ? toParticipation(found) : null,
    b_request_declined: declinings.get(b_id_request) ?? null,
  }
}

/**
 * Lists the data requests of a farm: the ones it takes part in or took part in, and the open
 * requests it fits ("Uitvragen voor uw bedrijf"). A request the farm does not fit is left out; the
 * farm is not told which criterion it misses. An open request that is only for farms with the
 * invitation link is left out too, until the farm takes part. An open request the farm declined
 * ("Niet deelnemen") is listed apart, under `declined`.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - A user who may read the farm.
 * @param b_id_farm - The farm.
 * @returns The requests with their organization, eligibility and participation: `participating`
 *   the ones the farm takes or took part in, `open` the open ones it fits and did not decline, and
 *   `declined` the open ones it fits and declined.
 */
export async function listDataRequestsForFarm(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
): Promise<{
  participating: DataRequestForFarm[]
  open: DataRequestForFarm[]
  declined: DataRequestForFarm[]
}> {
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "listDataRequestsForFarm")

    const all = await getLatestVersions(fdm, {}, { withBusinessIds: true })
    const latest = new Map(all.map((request) => [request.b_id_request, request]))
    const participations = await getParticipations(fdm, { b_id_farm }, latest)
    const declinings = await getDeclinings(fdm, b_id_farm)
    const organizations = await getOrganizations(
      fdm,
      all.map((request) => request.b_id_organization),
    )

    const participating: DataRequestForFarm[] = []
    const open: DataRequestForFarm[] = []
    const declined: DataRequestForFarm[] = []
    for (const request of all) {
      const organization = organizations.get(request.b_id_organization)
      if (!organization) continue
      const b_request_declined = declinings.get(request.b_id_request) ?? null
      const found = participations.find((p) => p.b_id_request === request.b_id_request)
      if (found) {
        participating.push({
          request: forFarm(request),
          organization,
          eligibility: found.active
            ? await checkEligibility(fdm, principal_id, b_id_farm, request)
            : { fits: false },
          participation: toParticipation(found),
          b_request_declined,
        })
        continue
      }
      // A request that is only for farms with the link is not listed
      if (!isOpen(request) || request.b_request_link_only) continue
      const eligibility = await checkEligibility(fdm, principal_id, b_id_farm, request)
      if (eligibility.fits) {
        const entry = {
          request: forFarm(request),
          organization,
          eligibility,
          participation: null,
          b_request_declined,
        }
        if (b_request_declined) declined.push(entry)
        else open.push(entry)
      }
    }
    return { participating, open, declined }
  } catch (err) {
    throw handleError(err, "Exception for listDataRequestsForFarm", { principal_id, b_id_farm })
  }
}

/**
 * Gets a data request for the consent screen of a farm: what it asks, the organization, whether
 * the farm fits and how it takes part. A request that the farm never took part in and that is
 * closed or does not fit the farm is "not found", so the farm learns nothing about it.
 *
 * @param fdm - The FDM instance providing the connection to the database.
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
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "getDataRequestForFarm")
    return await readDataRequestForFarm(fdm, principal_id, b_id_request, b_id_farm)
  } catch (err) {
    throw handleError(err, "Exception for getDataRequestForFarm", {
      principal_id,
      b_id_request,
      b_id_farm,
    })
  }
}

/**
 * Tells which report types are limited to some organizations, and which of those a farm may
 * generate because a data request it takes part in asks for them. A limited report type is meant
 * for data requests: the farm generates it while it takes part in such a request and submits it
 * there, instead of sharing it on its own.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - A user who may read the farm.
 * @param b_id_farm - The farm.
 * @returns `limited`: the report types limited to some organizations; `requested`: those of them
 *   that the version accepted by the farm of a data request it takes part in asks for, as long as
 *   the end of access of that request has not passed.
 */
export async function getLimitedReportTypesForFarm(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
): Promise<{ limited: string[]; requested: string[] }> {
  try {
    await checkPermission(
      fdm,
      "farm",
      "read",
      b_id_farm,
      principal_id,
      "getLimitedReportTypesForFarm",
    )
    const audiences: { b_report_type: string }[] = await fdm
      .selectDistinct({ b_report_type: schema.reportTypeAudiences.b_report_type })
      .from(schema.reportTypeAudiences)
    const limited = audiences.map((audience) => audience.b_report_type)

    // Only requests the farm can still submit to: it takes part, and neither the accepted nor the
    // latest version has reached its end of access
    const active = (await getParticipations(fdm, { b_id_farm }, new Map())).filter(
      (participation) => participation.active,
    )
    const latest = new Map(
      (
        await getLatestVersions(
          fdm,
          { b_id_requests: active.map((participation) => participation.b_id_request) },
          { withBusinessIds: false },
        )
      ).map((request) => [request.b_id_request, request]),
    )
    const now = new Date()
    const types = active
      .filter((participation) => {
        const request = latest.get(participation.b_id_request)
        const acceptedEnd = participation.accepted.b_request_access_end
        return request && isOpen(request, now) && (!acceptedEnd || acceptedEnd > now)
      })
      .map((participation) => participation.accepted.b_report_type)
    const requested = [...new Set(types)].filter((type) => limited.includes(type))
    return { limited, requested }
  } catch (err) {
    throw handleError(err, "Exception for getLimitedReportTypesForFarm", {
      principal_id,
      b_id_farm,
    })
  }
}

/**
 * Lets a farm take part in a data request by accepting its current version ("Deelnemen"). When the
 * request changed since the farm accepted it, this accepts the new version.
 *
 * @param fdm - The FDM instance providing the connection to the database.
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
  try {
    await fdm.transaction(async (tx: FdmType) => {
      await lockFarm(tx, b_id_farm)
      await checkPermission(tx, "farm", "share", b_id_farm, principal_id, "joinDataRequest")
      const { request, participation, eligibility } = await readDataRequestForFarm(
        tx,
        principal_id,
        b_id_request,
        b_id_farm,
      )
      if (participation?.active && !participation.changed) {
        throw new Error("The farm already takes part in this data request")
      }
      if (!isOpen(request)) {
        throw new Error("This data request is closed")
      }
      if (!eligibility.fits) {
        // A farm that took part may know it no longer fits; others learn nothing
        throw new Error(
          participation ? "The farm does not fit the changed data request" : NOT_FOUND,
        )
      }
      await tx.insert(schema.dataRequestJoining).values({
        b_id_request,
        b_id_farm,
        b_id_request_version: request.b_id_request_version,
        b_joined_by: principal_id,
      })
    })
  } catch (err) {
    throw handleError(err, "Exception for joinDataRequest", {
      principal_id,
      b_id_request,
      b_id_farm,
    })
  }
}

/**
 * Lets a farm say it does not take part in an open data request ("Niet deelnemen"), so the request
 * no longer asks for its attention: {@link listDataRequestsForFarm} lists it under `declined`
 * instead of `open`. The organization is not told. The farm can still take part later with
 * {@link joinDataRequest}. Declining again changes nothing.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - The user declining. Needs the `share` action on the farm (the owner).
 * @param b_id_request - The data request.
 * @param b_id_farm - The farm.
 * @throws When the request is closed or the farm takes or took part in it.
 */
export async function declineDataRequest(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
  b_id_farm: string,
): Promise<void> {
  try {
    await fdm.transaction(async (tx: FdmType) => {
      await lockFarm(tx, b_id_farm)
      await checkPermission(tx, "farm", "share", b_id_farm, principal_id, "declineDataRequest")
      const { request, participation } = await readDataRequestForFarm(
        tx,
        principal_id,
        b_id_request,
        b_id_farm,
      )
      if (participation) {
        throw new Error("The farm takes or took part in this data request")
      }
      if (!isOpen(request)) {
        throw new Error("This data request is closed")
      }
      await tx
        .insert(schema.dataRequestDeclining)
        .values({ b_id_request, b_id_farm, b_declined_by: principal_id })
        .onConflictDoNothing()
    })
  } catch (err) {
    throw handleError(err, "Exception for declineDataRequest", {
      principal_id,
      b_id_request,
      b_id_farm,
    })
  }
}

/**
 * Ends the participation of a farm in a data request ("Deelname beëindigen"), by the farm or by
 * the organization. Reports already submitted stay shared until the farm withdraws them or the end
 * date of access passes. When nothing else links the farm to the organization, it leaves the
 * organization's farm groups.
 *
 * @param fdm - The FDM instance providing the connection to the database.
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
  try {
    await fdm.transaction(async (tx: FdmType) => {
      await lockFarm(tx, b_id_farm)
      const b_id_organization = await getOrganizationOfRequest(tx, b_id_request)
      const byFarm = await checkPermission(
        tx,
        "farm",
        "share",
        b_id_farm,
        principal_id,
        "leaveDataRequest",
        false,
      )
      if (!byFarm) {
        await assertOrganizationMember(tx, principal_id, b_id_organization, ADMIN_ROLES)
      }
      const [request] = await getLatestVersions(
        tx,
        { b_id_requests: [b_id_request] },
        { withBusinessIds: false },
      )
      const [participation] = await getParticipations(
        tx,
        { b_id_request, b_id_farm },
        new Map([[b_id_request, request]]),
      )
      if (!participation?.active) {
        throw new Error("The farm does not take part in this data request")
      }
      await tx.insert(schema.dataRequestLeaving).values({
        b_id_request,
        b_id_farm,
        b_leaved_by: principal_id,
      })
      await leaveGroupsWhenUnlinked(tx, b_id_organization, b_id_farm)
    })
  } catch (err) {
    throw handleError(err, "Exception for leaveDataRequest", {
      principal_id,
      b_id_request,
      b_id_farm,
    })
  }
}

/**
 * Submits a report of a farm for a data request it takes part in ("Indienen"): shares the report
 * with the organization of the request. The version the farm accepted applies: a changed request
 * applies once the farm accepts it. A report of the same type and year submitted earlier is
 * replaced ("Opnieuw indienen"), so the organization has one current report per year. A report
 * submitted after the deadline is accepted and marked as late.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - The farm owner (`share` on the farm).
 * @param b_id_request - The data request.
 * @param b_id_farm - The farm.
 * @param b_id_report - A report of the farm of a type and year the accepted version asks for.
 * @returns The sharing, whether it replaced an earlier report, and whether it came after the deadline.
 */
export async function submitReport(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
  b_id_farm: string,
  b_id_report: string,
): Promise<{ b_id_sharing: string; replaced: boolean; afterDeadline: boolean }> {
  try {
    return await fdm.transaction(async (tx: FdmType) => {
      await lockFarm(tx, b_id_farm)
      await checkPermission(tx, "farm", "share", b_id_farm, principal_id, "submitReport")
      const { request, participation } = await readDataRequestForFarm(
        tx,
        principal_id,
        b_id_request,
        b_id_farm,
      )
      if (!participation?.active) {
        throw new Error("The farm does not take part in this data request")
      }
      const report = await getReport(tx, principal_id, b_id_report)
      if (!report || report.b_id_farm !== b_id_farm) {
        throw new Error("The report is not a report of this farm")
      }

      // shareReport checks that the accepted version asks for this report and that access has not ended
      const shared = await shareReport(tx, principal_id, b_id_report, request.b_id_organization, {
        b_id_request,
      })
      const [accepted] = await tx
        .select({ b_request_deadline: schema.dataRequestVersions.b_request_deadline })
        .from(schema.dataRequestVersions)
        .where(
          eq(schema.dataRequestVersions.b_id_request_version, participation.b_id_request_version),
        )
      return {
        ...shared,
        afterDeadline:
          accepted?.b_request_deadline != null && new Date() > accepted.b_request_deadline,
      }
    })
  } catch (err) {
    throw handleError(err, "Exception for submitReport", {
      principal_id,
      b_id_request,
      b_id_farm,
      b_id_report,
    })
  }
}

/**
 * Lists the farms that take part or took part in a data request, with the reports they submitted,
 * for the members of its organization. The organization learns the farm name when the farm accepts
 * the request; it gets no access to the farm.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - A member of the organization of the request.
 * @param b_id_request - The data request.
 */
export async function listDataRequestParticipants(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
): Promise<DataRequestParticipant[]> {
  try {
    const b_id_organization = await getOrganizationOfRequest(fdm, b_id_request)
    await assertOrganizationMember(fdm, principal_id, b_id_organization)
    const [request] = await getLatestVersions(
      fdm,
      { b_id_requests: [b_id_request] },
      { withBusinessIds: false },
    )
    const participations = await getParticipations(
      fdm,
      { b_id_request },
      new Map([[b_id_request, request]]),
    )
    if (participations.length === 0) return []

    const farms = await fdm
      .select({ b_id_farm: schema.farms.b_id_farm, b_name_farm: schema.farms.b_name_farm })
      .from(schema.farms)
      .where(
        inArray(
          schema.farms.b_id_farm,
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
      participation: toParticipation(participation),
      submissions: received
        .filter((entry) => entry.b_id_farm === participation.b_id_farm)
        .map((entry) => {
          // The deadline of the version the farm had accepted when it submitted
          const inForce = participation.joinings
            .filter((joining) => joining.b_request_joined <= entry.b_sharing_date)
            .at(-1)
          return {
            b_id_sharing: entry.b_id_sharing,
            b_report_year: entry.b_report_year,
            b_id_report: entry.b_id_report,
            b_report_date: entry.b_report_date,
            b_sharing_date: entry.b_sharing_date,
            b_unsharing_reason: entry.b_unsharing_reason,
            b_unsharing_date: entry.b_unsharing_date,
            afterDeadline:
              inForce?.b_request_deadline != null &&
              entry.b_sharing_date > inForce.b_request_deadline,
          }
        }),
    }))
  } catch (err) {
    throw handleError(err, "Exception for listDataRequestParticipants", {
      principal_id,
      b_id_request,
    })
  }
}

/**
 * Who an organization tells when it changes or deletes a data request, or ends the participation of
 * a farm: the farms concerned, each with the e-mail addresses of its owners. A farm owned by an
 * organization is reached through the owners and admins of that organization.
 *
 * The addresses are personal data. A farm is told when it joins that the organization gets the
 * addresses of its owners for messages about the request, so use them for those messages only: do
 * not list them, store them elsewhere or return them through an API or other tool.
 *
 * Call it before deleting the request: afterwards the request and its participations are gone.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - An owner or admin of the organization of the request.
 * @param b_id_request - The data request.
 * @param b_id_farm - Only this farm, if it takes or took part in the request. Without it: every
 *   farm that takes part now, and every farm with a report submitted for the request that is still
 *   shared.
 * @returns The request, its organization and the farms concerned with their recipients.
 */
export async function getDataRequestNotification(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
  b_id_farm?: string,
): Promise<DataRequestNotification> {
  try {
    const b_id_organization = await getOrganizationOfRequest(fdm, b_id_request)
    await assertOrganizationMember(fdm, principal_id, b_id_organization, ADMIN_ROLES)
    const [request] = await getLatestVersions(
      fdm,
      { b_id_requests: [b_id_request] },
      { withBusinessIds: false },
    )
    const participations = await getParticipations(
      fdm,
      { b_id_request, b_id_farm },
      new Map([[b_id_request, request]]),
    )

    const farmIds = new Set<string>()
    if (b_id_farm) {
      if (participations.length > 0) farmIds.add(b_id_farm)
    } else {
      for (const participation of participations) {
        if (participation.active) farmIds.add(participation.b_id_farm)
      }
      for (const sharing of await getCurrentSharings(fdm, { b_id_request })) {
        farmIds.add(sharing.b_id_farm)
      }
    }
    const organization = (await getOrganizations(fdm, [b_id_organization])).get(b_id_organization)
    const result: DataRequestNotification = {
      b_id_request,
      b_request_title: request.b_request_title,
      organization_name: organization?.name ?? "",
      farms: [],
    }
    if (farmIds.size === 0) return result

    const ids = [...farmIds]
    const farms: { b_id_farm: string; b_name_farm: string | null }[] = await fdm
      .select({ b_id_farm: schema.farms.b_id_farm, b_name_farm: schema.farms.b_name_farm })
      .from(schema.farms)
      .where(inArray(schema.farms.b_id_farm, ids))
    const owners: { b_id_farm: string; principal_id: string }[] = await fdm
      .select({
        b_id_farm: authZSchema.role.resource_id,
        principal_id: authZSchema.role.principal_id,
      })
      .from(authZSchema.role)
      .where(
        and(
          eq(authZSchema.role.resource, "farm"),
          inArray(authZSchema.role.resource_id, ids),
          eq(authZSchema.role.role, "owner"),
          isNull(authZSchema.role.deleted),
        ),
      )

    // An owner is a user, or an organization that is reached through its owners and admins
    const principalIds = [...new Set(owners.map((owner) => owner.principal_id))]
    const emails = new Map<string, string[]>()
    if (principalIds.length > 0) {
      const users: { id: string; email: string }[] = await fdm
        .select({ id: authNSchema.user.id, email: authNSchema.user.email })
        .from(authNSchema.user)
        .where(inArray(authNSchema.user.id, principalIds))
      for (const user of users) emails.set(user.id, [user.email])
      const members: { organizationId: string; email: string }[] = await fdm
        .select({
          organizationId: authNSchema.member.organizationId,
          email: authNSchema.user.email,
        })
        .from(authNSchema.member)
        .innerJoin(authNSchema.user, eq(authNSchema.member.userId, authNSchema.user.id))
        .where(
          and(
            inArray(authNSchema.member.organizationId, principalIds),
            inArray(authNSchema.member.role, ADMIN_ROLES),
          ),
        )
      for (const member of members) {
        emails.set(member.organizationId, [
          ...(emails.get(member.organizationId) ?? []),
          member.email,
        ])
      }
    }

    result.farms = farms.map((farm) => ({
      b_id_farm: farm.b_id_farm,
      b_name_farm: farm.b_name_farm,
      recipients: [
        ...new Set(
          owners
            .filter((owner) => owner.b_id_farm === farm.b_id_farm)
            .flatMap((owner) => emails.get(owner.principal_id) ?? []),
        ),
      ],
    }))
    return result
  } catch (err) {
    throw handleError(err, "Exception for getDataRequestNotification", {
      principal_id,
      b_id_request,
      b_id_farm,
    })
  }
}
