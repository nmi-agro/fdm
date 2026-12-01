import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm"
import type { FdmType } from "./fdm.types"
import type { ReceivedReport, ReportSharing, SharingNotification } from "./report-sharing.types"
import { checkPermission, grantRole, revokePrincipal } from "./authorization"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import { handleError } from "./error"
import { leaveGroupsWhenUnlinked } from "./farm-group"
import { lockFarmOf } from "./farm-scope"
import { createId } from "./id"
import { assertOrganizationMember } from "./organization"

const PERMISSION_DENIED = "Principal does not have permission to perform this action"

/** Why a sharing ended, see `reportUnsharingReasonOptions`. */
type UnsharingReason = NonNullable<ReceivedReport["b_unsharing_reason"]>

/**
 * Ends, with reason `expired`, the current sharings of a data request whose end date of access
 * (in the latest version of the request) has passed. Called on the read paths, so no scheduled
 * job is needed; only the sharings that the read concerns are checked. Safe to run concurrently.
 * Internal: it reads and changes no data beyond what the end date says.
 */
export async function expireSharings(
  tx: FdmType,
  filter: { b_id_report?: string; b_id_farm?: string; b_id_organization?: string },
): Promise<void> {
  const linked = await tx
    .select({
      b_id_sharing: schema.reportSharing.b_id_sharing,
      b_id_report: schema.reportSharing.b_id_report,
      b_id_organization: schema.reportSharing.b_id_organization,
      b_id_request: schema.reportSharing.b_id_request,
    })
    .from(schema.reportSharing)
    .leftJoin(
      schema.reportUnsharing,
      eq(schema.reportSharing.b_id_sharing, schema.reportUnsharing.b_id_sharing),
    )
    .where(
      and(
        isNull(schema.reportUnsharing.b_id_sharing),
        isNotNull(schema.reportSharing.b_id_request),
        filter.b_id_report ? eq(schema.reportSharing.b_id_report, filter.b_id_report) : undefined,
        filter.b_id_farm ? eq(schema.reportSharing.b_id_farm, filter.b_id_farm) : undefined,
        filter.b_id_organization
          ? eq(schema.reportSharing.b_id_organization, filter.b_id_organization)
          : undefined,
      ),
    )
  if (linked.length === 0) return

  const versions = await tx
    .select({
      b_id_request: schema.dataRequestVersions.b_id_request,
      b_request_version: schema.dataRequestVersions.b_request_version,
      b_request_access_end: schema.dataRequestVersions.b_request_access_end,
    })
    .from(schema.dataRequestVersions)
    .where(
      inArray(schema.dataRequestVersions.b_id_request, [
        ...new Set(linked.map((sharing: { b_id_request: string | null }) => sharing.b_id_request)),
      ] as string[]),
    )
  const latest = new Map<string, { b_request_version: number; b_request_access_end: Date | null }>()
  for (const version of versions) {
    const current = latest.get(version.b_id_request)
    if (!current || version.b_request_version > current.b_request_version) {
      latest.set(version.b_id_request, version)
    }
  }

  const now = Date.now()
  for (const sharing of linked) {
    const accessEnd = sharing.b_id_request
      ? latest.get(sharing.b_id_request)?.b_request_access_end
      : null
    if (!accessEnd || accessEnd.getTime() > now) continue
    if (sharing.b_id_report) {
      await revokePrincipal(tx, "report", sharing.b_id_report, sharing.b_id_organization)
    }
    // The organization set the end date, so it is recorded as the one that ended the sharing
    await tx
      .insert(schema.reportUnsharing)
      .values({
        b_id_sharing: sharing.b_id_sharing,
        b_unsharing_reason: "expired",
        b_unshared_by: sharing.b_id_organization,
        b_unsharing_date: accessEnd,
      })
      .onConflictDoNothing()
  }
}

/**
 * Throws when a report type is meant for some organizations only and this organization is not
 * one of them. Internal.
 */
async function assertReportTypeAvailable(
  tx: FdmType,
  b_report_type: string,
  b_id_organization: string,
): Promise<void> {
  if (!(await isReportTypeAvailable(tx, b_report_type, b_id_organization))) {
    throw new Error("This report type is not available to this organization")
  }
}

/**
 * Whether an organization may ask for and receive a report type. A report type is available to
 * every organization, unless the platform operator limited it to some organizations
 * (`report_type_audiences`).
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param b_report_type The report type, e.g. `"fertilizer_plan"`.
 * @param b_id_organization The organization.
 * @returns Whether the organization may use the report type.
 */
export async function isReportTypeAvailable(
  fdm: FdmType,
  b_report_type: string,
  b_id_organization: string,
): Promise<boolean> {
  try {
    const audience = await fdm
      .select({ b_id_organization: schema.reportTypeAudiences.b_id_organization })
      .from(schema.reportTypeAudiences)
      .where(eq(schema.reportTypeAudiences.b_report_type, b_report_type))
    return (
      audience.length === 0 ||
      audience.some(
        (entry: { b_id_organization: string }) => entry.b_id_organization === b_id_organization,
      )
    )
  } catch (err) {
    throw handleError(err, "Exception for isReportTypeAvailable", {
      b_report_type,
      b_id_organization,
    })
  }
}

/**
 * Lists the sharings that are current (not withdrawn or replaced) and match the filter. A sharing
 * with an organization that no longer exists does not count.
 * Internal: callers check permissions first.
 */
export async function getCurrentSharings(
  tx: FdmType,
  filter: {
    b_id_report?: string
    b_id_farm?: string
    b_id_organization?: string
    b_report_type?: string
    b_report_year?: number
  },
) {
  return await tx
    .select({
      b_id_sharing: schema.reportSharing.b_id_sharing,
      b_id_report: schema.reportSharing.b_id_report,
      b_id_farm: schema.reportSharing.b_id_farm,
      b_id_organization: schema.reportSharing.b_id_organization,
      b_report_date: schema.reportSharing.b_report_date,
      b_id_request: schema.reportSharing.b_id_request,
    })
    .from(schema.reportSharing)
    .innerJoin(
      authNSchema.organization,
      eq(schema.reportSharing.b_id_organization, authNSchema.organization.id),
    )
    .leftJoin(
      schema.reportUnsharing,
      eq(schema.reportSharing.b_id_sharing, schema.reportUnsharing.b_id_sharing),
    )
    .where(
      and(
        isNull(schema.reportUnsharing.b_id_sharing),
        filter.b_id_report ? eq(schema.reportSharing.b_id_report, filter.b_id_report) : undefined,
        filter.b_id_farm ? eq(schema.reportSharing.b_id_farm, filter.b_id_farm) : undefined,
        filter.b_id_organization
          ? eq(schema.reportSharing.b_id_organization, filter.b_id_organization)
          : undefined,
        filter.b_report_type
          ? eq(schema.reportSharing.b_report_type, filter.b_report_type)
          : undefined,
        filter.b_report_year !== undefined
          ? eq(schema.reportSharing.b_report_year, filter.b_report_year)
          : undefined,
      ),
    )
}

/**
 * Reads the report with the farm it belongs to, or throws when it does not exist.
 */
async function getReportWithFarm(tx: FdmType, b_id_report: string) {
  const found = await tx
    .select({
      b_id_report: schema.reports.b_id_report,
      b_report_type: schema.reports.b_report_type,
      b_report_year: schema.reports.b_report_year,
      b_id_farm: schema.reportEstablishing.b_id_farm,
      b_report_date: schema.reportEstablishing.b_report_date,
    })
    .from(schema.reports)
    .innerJoin(
      schema.reportEstablishing,
      eq(schema.reports.b_id_report, schema.reportEstablishing.b_id_report),
    )
    .where(eq(schema.reports.b_id_report, b_id_report))
    .limit(1)
  if (found.length === 0) {
    throw new Error("Report not found")
  }
  return found[0]
}

/**
 * Takes the farm lock and checks the `share` action for a report, before anything else of the
 * report is read, so a principal without access learns nothing, also not whether it exists.
 * Owners have `share` on their reports through the farm.
 */
async function lockAndCheckShare(
  tx: FdmType,
  principal_id: string,
  b_id_report: string,
  origin: string,
): Promise<Awaited<ReturnType<typeof getReportWithFarm>>> {
  await lockFarmOf(tx, { b_id_report })
  await checkPermission(tx, "report", "share", b_id_report, principal_id, origin)
  return await getReportWithFarm(tx, b_id_report)
}

/**
 * Shares a report with an organization inside a transaction that already checked the `share`
 * action and holds the farm lock. An earlier report of the same farm, type and year that the
 * organization holds is replaced, so the organization holds one current report per type and year;
 * a newer one is never replaced by an older one.
 *
 * @returns The new sharing, and whether it replaced an earlier report.
 */
async function shareInTransaction(
  tx: FdmType,
  principal_id: string,
  report: Awaited<ReturnType<typeof getReportWithFarm>>,
  b_id_organization: string,
  b_id_request: string | null,
): Promise<{ b_id_sharing: string; replaced: boolean }> {
  const organization = await tx
    .select({ id: authNSchema.organization.id })
    .from(authNSchema.organization)
    .where(eq(authNSchema.organization.id, b_id_organization))
    .limit(1)
  if (organization.length === 0) {
    throw new Error("Reports can only be shared with an organization")
  }
  await assertReportTypeAvailable(tx, report.b_report_type, b_id_organization)

  await expireSharings(tx, { b_id_farm: report.b_id_farm, b_id_organization })
  const held = await getCurrentSharings(tx, {
    b_id_farm: report.b_id_farm,
    b_id_organization,
    b_report_type: report.b_report_type,
    b_report_year: report.b_report_year,
  })
  if (held.some((sharing) => sharing.b_id_report === report.b_id_report)) {
    throw new Error("Report is already shared with this organization")
  }
  if (held.some((sharing) => sharing.b_report_date.getTime() > report.b_report_date.getTime())) {
    throw new Error("A newer report of this type and year is shared with this organization")
  }
  for (const sharing of held) {
    await endSharing(tx, principal_id, sharing, "replaced")
  }

  await grantRole(tx, "report", "recipient", report.b_id_report, b_id_organization)
  const b_id_sharing = createId()
  await tx.insert(schema.reportSharing).values({
    b_id_sharing,
    b_id_report: report.b_id_report,
    b_id_farm: report.b_id_farm,
    b_id_organization,
    b_report_type: report.b_report_type,
    b_report_year: report.b_report_year,
    b_report_date: report.b_report_date,
    b_shared_by: principal_id,
    b_id_request,
  })
  return { b_id_sharing, replaced: held.length > 0 }
}

/**
 * Shares a report with an organization.
 *
 * The members of the organization may then read this report: its content as PDF and JSON, the
 * farm name and the farm ID. The organization gets no role on the farm, so it cannot read the
 * farm, its fields, its other reports or the input of this report.
 *
 * An organization holds one current report per farm, report type and year: when it holds an
 * earlier report of the same type and year of this farm, that report is replaced (see
 * {@link replaceSharedReport}). When it holds a newer one, sharing is refused. A report type that
 * is meant for some organizations only (see {@link isReportTypeAvailable}) is only shared with
 * those.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The user sharing the report. Needs the `share` action on the farm.
 * @param b_id_report The ID of the report.
 * @param b_id_organization The ID of the organization receiving the report.
 * @param options `b_id_request`: the data request the report is submitted for. Its end date of
 *   access then also ends the sharing. The caller checks that the farm takes part in it.
 * @returns The ID of the sharing, and whether it replaced an earlier report.
 */
export async function shareReport(
  fdm: FdmType,
  principal_id: string,
  b_id_report: schema.reportsTypeSelect["b_id_report"],
  b_id_organization: schema.reportSharingTypeInsert["b_id_organization"],
  options: { b_id_request?: schema.reportSharingTypeInsert["b_id_request"] } = {},
): Promise<{ b_id_sharing: string; replaced: boolean }> {
  try {
    return await fdm.transaction(async (tx: FdmType) => {
      const report = await lockAndCheckShare(tx, principal_id, b_id_report, "shareReport")
      return await shareInTransaction(
        tx,
        principal_id,
        report,
        b_id_organization,
        options.b_id_request ?? null,
      )
    })
  } catch (err) {
    throw handleError(err, "Exception for shareReport", {
      principal_id,
      b_id_report,
      b_id_organization,
    })
  }
}

/**
 * Shares a report in place of an earlier report of the same farm, type and year ("Opnieuw
 * delen"), with every organization that holds that earlier report.
 *
 * The earlier report ends as "replaced": the organization keeps an entry with the date, without
 * content.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The user sharing the report. Needs the `share` action on the farm.
 * @param b_id_report The ID of the newer report.
 * @returns The new sharings: one per organization that now holds this report.
 */
export async function replaceSharedReport(
  fdm: FdmType,
  principal_id: string,
  b_id_report: schema.reportsTypeSelect["b_id_report"],
): Promise<{ b_id_sharing: string; b_id_organization: string }[]> {
  try {
    return await fdm.transaction(async (tx: FdmType) => {
      const report = await lockAndCheckShare(tx, principal_id, b_id_report, "replaceSharedReport")

      await expireSharings(tx, { b_id_farm: report.b_id_farm })
      const held = await getCurrentSharings(tx, {
        b_id_farm: report.b_id_farm,
        b_report_type: report.b_report_type,
        b_report_year: report.b_report_year,
      })
      // Per organization, the data request of the earlier report: the newer one is submitted for it too
      const organizations = new Map<string, string | null>()
      for (const sharing of held) {
        if (sharing.b_report_date.getTime() < report.b_report_date.getTime()) {
          organizations.set(sharing.b_id_organization, sharing.b_id_request)
        }
      }
      if (organizations.size === 0) {
        throw new Error("No earlier report of this type and year is shared")
      }
      const sharings: { b_id_sharing: string; b_id_organization: string }[] = []
      for (const [b_id_organization, b_id_request] of organizations) {
        const { b_id_sharing } = await shareInTransaction(
          tx,
          principal_id,
          report,
          b_id_organization,
          b_id_request,
        )
        sharings.push({ b_id_sharing, b_id_organization })
      }
      return sharings
    })
  } catch (err) {
    throw handleError(err, "Exception for replaceSharedReport", { principal_id, b_id_report })
  }
}

/**
 * Withdraws a report from an organization ("Intrekken").
 *
 * The members of the organization can no longer read the report. The organization keeps an entry
 * with the farm, report type, year and dates, without content, see {@link listReceivedReports}.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The user withdrawing the report. Needs the `share` action on the farm.
 * @param b_id_report The ID of the report.
 * @param b_id_organization The ID of the organization the report is shared with.
 */
export async function withdrawReport(
  fdm: FdmType,
  principal_id: string,
  b_id_report: schema.reportsTypeSelect["b_id_report"],
  b_id_organization: schema.reportSharingTypeSelect["b_id_organization"],
): Promise<void> {
  try {
    await fdm.transaction(async (tx: FdmType) => {
      const report = await lockAndCheckShare(tx, principal_id, b_id_report, "withdrawReport")

      await expireSharings(tx, { b_id_report })
      const current = await getCurrentSharings(tx, { b_id_report, b_id_organization })
      if (current.length === 0) {
        throw new Error("Report is not shared with this organization")
      }
      await endSharing(tx, principal_id, current[0], "withdrawn")
      await leaveGroupsWhenUnlinked(tx, b_id_organization, report.b_id_farm)
    })
  } catch (err) {
    throw handleError(err, "Exception for withdrawReport", {
      principal_id,
      b_id_report,
      b_id_organization,
    })
  }
}

/**
 * Ends a current sharing: revokes the recipient role and records why the sharing ended.
 */
async function endSharing(
  tx: FdmType,
  principal_id: string,
  sharing: { b_id_sharing: string; b_id_report: string | null; b_id_organization: string },
  b_unsharing_reason: UnsharingReason,
): Promise<void> {
  if (sharing.b_id_report) {
    await revokePrincipal(tx, "report", sharing.b_id_report, sharing.b_id_organization)
  }
  await tx.insert(schema.reportUnsharing).values({
    b_id_sharing: sharing.b_id_sharing,
    b_unsharing_reason,
    b_unshared_by: principal_id,
  })
}

/**
 * What the owners and admins of an organization are told when a farm shared a report with it:
 * the organization, farm and report, and the e-mail addresses to send the message to.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The user who shared the report. Needs the `share` action on the farm.
 * @param b_id_sharing The ID of the sharing, as returned by {@link shareReport}.
 * @returns The details of the message and its recipients.
 */
export async function getSharingNotification(
  fdm: FdmType,
  principal_id: string,
  b_id_sharing: schema.reportSharingTypeSelect["b_id_sharing"],
): Promise<SharingNotification> {
  try {
    // The sharing is read before the check, because it names the farm; a missing sharing gives
    // the same error as a denied one, so it reveals nothing
    const found = await fdm
      .select({
        b_id_farm: schema.reportSharing.b_id_farm,
        b_id_organization: schema.reportSharing.b_id_organization,
        organization_name: authNSchema.organization.name,
        organization_slug: authNSchema.organization.slug,
        b_name_farm: schema.farms.b_name_farm,
        b_report_type: schema.reportSharing.b_report_type,
        b_report_year: schema.reportSharing.b_report_year,
        b_report_date: schema.reportSharing.b_report_date,
      })
      .from(schema.reportSharing)
      .innerJoin(
        authNSchema.organization,
        eq(schema.reportSharing.b_id_organization, authNSchema.organization.id),
      )
      .innerJoin(schema.farms, eq(schema.reportSharing.b_id_farm, schema.farms.b_id_farm))
      .where(eq(schema.reportSharing.b_id_sharing, b_id_sharing))
      .limit(1)
    if (found.length === 0) {
      throw new Error(PERMISSION_DENIED)
    }
    const { b_id_farm, b_id_organization, ...details } = found[0]
    await checkPermission(fdm, "farm", "share", b_id_farm, principal_id, "getSharingNotification")

    const admins = await fdm
      .select({ email: authNSchema.user.email })
      .from(authNSchema.member)
      .innerJoin(authNSchema.user, eq(authNSchema.member.userId, authNSchema.user.id))
      .where(
        and(
          eq(authNSchema.member.organizationId, b_id_organization),
          inArray(authNSchema.member.role, ["owner", "admin"]),
        ),
      )
    return { ...details, recipients: admins.map((admin: { email: string }) => admin.email) }
  } catch (err) {
    throw handleError(err, "Exception for getSharingNotification", { principal_id, b_id_sharing })
  }
}

/**
 * Lists with which organizations the reports of a farm are shared now, newest first. Withdrawn
 * and replaced sharings are left out.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The principal requesting the list. Needs read access to the farm.
 * @param b_id_farm The ID of the farm.
 * @returns The current sharings, with the name and slug of the organization.
 */
export async function listReportSharings(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: schema.farmsTypeSelect["b_id_farm"],
): Promise<ReportSharing[]> {
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "listReportSharings")
    await expireSharings(fdm, { b_id_farm })

    const rows = await fdm
      .select({
        b_id_sharing: schema.reportSharing.b_id_sharing,
        b_id_report: schema.reportSharing.b_id_report,
        b_id_organization: schema.reportSharing.b_id_organization,
        organization_name: authNSchema.organization.name,
        organization_slug: authNSchema.organization.slug,
        b_sharing_date: schema.reportSharing.b_sharing_date,
      })
      .from(schema.reportSharing)
      .innerJoin(
        authNSchema.organization,
        eq(schema.reportSharing.b_id_organization, authNSchema.organization.id),
      )
      .leftJoin(
        schema.reportUnsharing,
        eq(schema.reportSharing.b_id_sharing, schema.reportUnsharing.b_id_sharing),
      )
      .where(
        and(
          eq(schema.reportSharing.b_id_farm, b_id_farm),
          isNull(schema.reportUnsharing.b_id_sharing),
        ),
      )
      .orderBy(desc(schema.reportSharing.b_sharing_date))
    // A current sharing always has its report: deleting a shared report is refused
    return rows.flatMap((row) =>
      row.b_id_report ? [{ ...row, b_id_report: row.b_id_report }] : [],
    )
  } catch (err) {
    throw handleError(err, "Exception for listReportSharings", { principal_id, b_id_farm })
  }
}

/**
 * Lists the reports that farms shared with an organization, newest first: the current ones and
 * the ones that were withdrawn or replaced.
 *
 * A current report has its `b_id_report`, with which a member reads it through
 * {@link getReport}. A withdrawn or replaced report has `b_id_report` `null` and its reason and
 * date: the organization keeps the entry, not the content. The farm name is the current name of
 * the farm; the organization gets no access to the farm itself.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The user requesting the list. Must be a member of the organization.
 * @param b_id_organization The ID of the organization.
 * @returns The received reports.
 */
export async function listReceivedReports(
  fdm: FdmType,
  principal_id: string,
  b_id_organization: schema.reportSharingTypeSelect["b_id_organization"],
): Promise<ReceivedReport[]> {
  try {
    await assertOrganizationMember(fdm, principal_id, b_id_organization)
    await expireSharings(fdm, { b_id_organization })

    const rows = await fdm
      .select({
        b_id_sharing: schema.reportSharing.b_id_sharing,
        b_id_report: schema.reportSharing.b_id_report,
        b_id_farm: schema.reportSharing.b_id_farm,
        b_name_farm: schema.farms.b_name_farm,
        b_report_type: schema.reportSharing.b_report_type,
        b_report_year: schema.reportSharing.b_report_year,
        b_report_date: schema.reportSharing.b_report_date,
        b_report_schema_version: schema.reports.b_report_schema_version,
        b_sharing_date: schema.reportSharing.b_sharing_date,
        b_unsharing_reason: schema.reportUnsharing.b_unsharing_reason,
        b_unsharing_date: schema.reportUnsharing.b_unsharing_date,
        b_id_request: schema.reportSharing.b_id_request,
      })
      .from(schema.reportSharing)
      .innerJoin(schema.farms, eq(schema.reportSharing.b_id_farm, schema.farms.b_id_farm))
      .leftJoin(schema.reports, eq(schema.reportSharing.b_id_report, schema.reports.b_id_report))
      .leftJoin(
        schema.reportUnsharing,
        eq(schema.reportSharing.b_id_sharing, schema.reportUnsharing.b_id_sharing),
      )
      .where(eq(schema.reportSharing.b_id_organization, b_id_organization))
      .orderBy(desc(schema.reportSharing.b_sharing_date))

    // The content of a report that is no longer shared is not the organization's to open
    return rows.map((row) => ({
      ...row,
      b_id_report: row.b_unsharing_reason === null ? row.b_id_report : null,
      b_report_schema_version: row.b_unsharing_reason === null ? row.b_report_schema_version : null,
      b_unsharing_reason: row.b_unsharing_reason as ReceivedReport["b_unsharing_reason"],
    }))
  } catch (err) {
    throw handleError(err, "Exception for listReceivedReports", {
      principal_id,
      b_id_organization,
    })
  }
}
