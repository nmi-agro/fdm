import type { FdmType } from "@nmi-agro/fdm-core"
import type { MultiPolygon, Polygon } from "geojson"
import {
  createId,
  fdmSchema,
  getPrincipal,
  isReportTypeAvailable,
  listOrganizationRolesOfUser,
} from "@nmi-agro/fdm-core"
import { and, desc, eq, inArray } from "drizzle-orm"
import { z } from "zod"
import type { DataRequest, DataRequestDefinition } from "./types"
import { getReportType } from "../report"

export const PERMISSION_DENIED = "Principal does not have permission to perform this action"

/** The organization roles that may place and change data requests. */
const ADMIN_ROLES = ["owner", "admin"]

/**
 * Returns the roles of a user in an organization, and throws when the user is not a member, or
 * has none of the given roles.
 */
export async function assertOrganizationRole(
  fdm: FdmType,
  principal_id: string,
  b_id_organization: string,
  roles?: string[],
): Promise<string[]> {
  const own = (await listOrganizationRolesOfUser(fdm, principal_id, principal_id)).get(
    b_id_organization,
  )
  if (!own?.length || (roles && !own.some((role) => roles.includes(role)))) {
    throw new Error(PERMISSION_DENIED)
  }
  return own
}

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

/**
 * Throws when the report type is not registered, or not available to the organization.
 */
async function assertReportTypeUsable(
  fdm: FdmType,
  b_report_type: string,
  b_id_organization: string,
): Promise<void> {
  getReportType(b_report_type)
  if (!(await isReportTypeAvailable(fdm, b_report_type, b_id_organization))) {
    throw new Error("This report type is not available to this organization")
  }
}

/** Inserts a version of a data request with the next version number. */
async function insertVersion(
  tx: FdmType,
  principal_id: string,
  b_id_request: string,
  b_request_version: number,
  definition: ReturnType<typeof parseDefinition>,
): Promise<void> {
  await tx.insert(fdmSchema.dataRequestVersions).values({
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
    b_created_by: principal_id,
  })
}

/**
 * Places a data request ("uitvraag"): an organization asks farms for a report.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The user placing the request. Must be an owner or admin of the organization.
 * @param b_id_organization - The organization. It must be verified by the platform operator.
 * @param definition - What the request asks, see {@link DataRequestDefinition}.
 * @returns The ID of the new data request.
 * @throws When the user is not an admin, the organization is not verified, the report type is not
 *   available to the organization, or the definition is incomplete.
 */
export async function createDataRequest(
  fdm: FdmType,
  principal_id: string,
  b_id_organization: string,
  definition: DataRequestDefinition,
): Promise<string> {
  await assertOrganizationRole(fdm, principal_id, b_id_organization, ADMIN_ROLES)
  const parsed = parseDefinition(definition)
  if (!(await getPrincipal(fdm, b_id_organization))?.isVerified) {
    throw new Error("Only verified organizations can place data requests")
  }
  await assertReportTypeUsable(fdm, parsed.b_report_type, b_id_organization)

  return await fdm.transaction(async (tx: FdmType) => {
    const b_id_request = createId()
    await tx.insert(fdmSchema.dataRequests).values({ b_id_request, b_id_organization })
    await insertVersion(tx, principal_id, b_id_request, 1, parsed)
    return b_id_request
  })
}

/**
 * Changes a data request by adding a new version. Earlier versions stay as they were: a farm that
 * accepted one sees the request as changed and accepts it again before it submits a report.
 * Reports already submitted stay shared.
 *
 * @param fdm - The FDM instance.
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
  const b_id_organization = await getOrganizationOfRequest(fdm, b_id_request)
  await assertOrganizationRole(fdm, principal_id, b_id_organization, ADMIN_ROLES)
  const parsed = parseDefinition(definition)
  if (!(await getPrincipal(fdm, b_id_organization))?.isVerified) {
    throw new Error("Only verified organizations can place data requests")
  }
  await assertReportTypeUsable(fdm, parsed.b_report_type, b_id_organization)

  await fdm.transaction(async (tx: FdmType) => {
    // Locks the request, so two changes at the same time get consecutive version numbers
    await tx
      .select({ b_id_request: fdmSchema.dataRequests.b_id_request })
      .from(fdmSchema.dataRequests)
      .where(eq(fdmSchema.dataRequests.b_id_request, b_id_request))
      .for("update")
    const latest = await tx
      .select({ b_request_version: fdmSchema.dataRequestVersions.b_request_version })
      .from(fdmSchema.dataRequestVersions)
      .where(eq(fdmSchema.dataRequestVersions.b_id_request, b_id_request))
      .orderBy(desc(fdmSchema.dataRequestVersions.b_request_version))
      .limit(1)
    await insertVersion(
      tx,
      principal_id,
      b_id_request,
      (latest[0]?.b_request_version ?? 0) + 1,
      parsed,
    )
  })
}

/**
 * The organization of a data request. A missing request gives the same error as a denied one.
 * Internal: callers check access to the organization or farm right after.
 */
export async function getOrganizationOfRequest(
  fdm: FdmType,
  b_id_request: string,
): Promise<string> {
  const found = await fdm
    .select({ b_id_organization: fdmSchema.dataRequests.b_id_organization })
    .from(fdmSchema.dataRequests)
    .where(eq(fdmSchema.dataRequests.b_id_request, b_id_request))
    .limit(1)
  if (found.length === 0) {
    throw new Error(PERMISSION_DENIED)
  }
  return found[0].b_id_organization
}

/**
 * Reads the latest version of data requests. Internal: callers check access first.
 *
 * @param withBusinessIds - Whether to include the KvK list; only for admins of the organization.
 */
export async function getLatestVersions(
  fdm: FdmType,
  filter: { b_id_requests?: string[]; b_id_organization?: string },
  withBusinessIds: boolean,
): Promise<DataRequest[]> {
  if (filter.b_id_requests && filter.b_id_requests.length === 0) return []
  const rows = await fdm
    .select({
      b_id_request: fdmSchema.dataRequests.b_id_request,
      b_id_organization: fdmSchema.dataRequests.b_id_organization,
      version: fdmSchema.dataRequestVersions,
    })
    .from(fdmSchema.dataRequests)
    .innerJoin(
      fdmSchema.dataRequestVersions,
      eq(fdmSchema.dataRequests.b_id_request, fdmSchema.dataRequestVersions.b_id_request),
    )
    .where(
      and(
        filter.b_id_requests
          ? inArray(fdmSchema.dataRequests.b_id_request, filter.b_id_requests)
          : undefined,
        filter.b_id_organization
          ? eq(fdmSchema.dataRequests.b_id_organization, filter.b_id_organization)
          : undefined,
      ),
    )
    .orderBy(desc(fdmSchema.dataRequestVersions.b_request_version))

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
      b_request_businessids: withBusinessIds ? version.b_request_businessids : null,
      b_version_date: version.created,
    })
  }
  return [...latest.values()]
}

/**
 * Gets a data request as it is now, for a member of its organization. The KvK list is only
 * included for owners and admins of the organization.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - A member of the organization of the request.
 * @param b_id_request - The data request.
 * @returns The latest version of the request.
 */
export async function getDataRequest(
  fdm: FdmType,
  principal_id: string,
  b_id_request: string,
): Promise<DataRequest> {
  const b_id_organization = await getOrganizationOfRequest(fdm, b_id_request)
  const roles = await assertOrganizationRole(fdm, principal_id, b_id_organization)
  const isAdmin = roles.some((role) => ADMIN_ROLES.includes(role))
  const [request] = await getLatestVersions(fdm, { b_id_requests: [b_id_request] }, isAdmin)
  return request
}

/**
 * Lists the data requests of an organization as they are now, newest first, for its members. The
 * KvK lists are only included for owners and admins of the organization.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - A member of the organization.
 * @param b_id_organization - The organization.
 * @returns The latest version of each request.
 */
export async function listDataRequests(
  fdm: FdmType,
  principal_id: string,
  b_id_organization: string,
): Promise<DataRequest[]> {
  const roles = await assertOrganizationRole(fdm, principal_id, b_id_organization)
  const isAdmin = roles.some((role) => ADMIN_ROLES.includes(role))
  const requests = await getLatestVersions(fdm, { b_id_organization }, isAdmin)
  return requests.sort((a, b) => b.b_version_date.getTime() - a.b_version_date.getTime())
}
