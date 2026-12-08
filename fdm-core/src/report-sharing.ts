import { and, desc, eq, inArray, isNull } from "drizzle-orm"
import type { FdmType } from "./fdm.types"
import type { ReceivedReport, ReportSharing, SharingNotification } from "./report-sharing.types"
import { checkPermission, grantRole, revokePrincipal } from "./authorization"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import { handleError } from "./error"
import { leaveGroupsWhenUnlinked } from "./farm-group"
import { lockFarm, lockFarmOf } from "./farm-scope"
import { createId } from "./id"
import { assertOrganizationMember } from "./organization"
import {
  endExpiredSharings,
  getCurrentSharings,
  getExpiredSharings,
  getParticipationTerms,
} from "./report-sharing-state"

const PERMISSION_DENIED = "Principal does not have permission to perform this action"

/** Why a sharing ended, see `reportUnsharingReasonOptions`. */
type UnsharingReason = NonNullable<ReceivedReport["b_unsharing_reason"]>

/**
 * Throws unless a farm may submit this report for a data request of this organization: it takes
 * part, the request did not end, it asks for this type and year, the end date of access has not
 * passed, and the report covers what the request asks: only the matching fields (a report made for
 * this request, `b_report_parameters.b_id_request`) or the whole farm. Internal.
 */
async function assertSubmittable(
  tx: FdmType,
  b_id_request: string,
  report: {
    b_id_farm: string
    b_report_type: string
    b_report_year: number
    b_report_parameters: Record<string, unknown>
  },
  b_id_organization: string,
): Promise<void> {
  const terms = await getParticipationTerms(tx, b_id_request, report.b_id_farm)
  if (terms?.ended && terms.b_id_organization === b_id_organization) {
    throw new Error("This data request has ended")
  }
  if (!terms?.active || terms.b_id_organization !== b_id_organization) {
    throw new Error("The farm does not take part in this data request")
  }
  if (
    terms.b_report_type !== report.b_report_type ||
    !terms.b_request_years.includes(report.b_report_year)
  ) {
    throw new Error("The data request does not ask for this report")
  }
  if (terms.accessEnd && terms.accessEnd.getTime() <= Date.now()) {
    throw new Error("The end date of access of this data request has passed")
  }
  const madeFor = report.b_report_parameters.b_id_request ?? null
  if (terms.matchingFieldsOnly && madeFor !== b_id_request) {
    throw new Error("The data request asks for a report of only the matching fields")
  }
  if (!terms.matchingFieldsOnly && madeFor !== null) {
    throw new Error("The data request asks for a report of the whole farm")
  }
}

/**
 * Ends, with reason `expired`, the current sharings of a data request whose end date of access has
 * passed (see `ParticipationTerms`). Called on the read paths after their permission check, so no
 * scheduled job is needed; only the sharings that the read concerns are checked. The farms
 * concerned are locked, in a fixed order, before anything is written. A farm that no longer has
 * any link to the organization leaves its farm groups. Safe to run concurrently. Internal.
 *
 * @returns How many organization–farm pairs lost a sharing; 0 when nothing ended.
 */
export async function expireSharings(
  fdm: FdmType,
  filter: { b_id_report?: string; b_id_farm?: string; b_id_organization?: string },
): Promise<number> {
  return await fdm.transaction(async (tx: FdmType) => {
    const expired = await getExpiredSharings(tx, filter)
    if (expired.length === 0) return 0
    // Locked in a fixed order, so two writes that lock the same farms cannot deadlock
    const farms = [...new Set(expired.map((sharing) => sharing.b_id_farm))].sort()
    for (const b_id_farm of farms) {
      await lockFarm(tx, b_id_farm)
    }
    // Only in the locked farms; read again, as another transaction may have ended some meanwhile
    const ended = []
    for (const b_id_farm of farms) {
      ended.push(...(await endExpiredSharings(tx, { ...filter, b_id_farm })))
    }
    for (const { b_id_organization, b_id_farm } of ended) {
      await leaveGroupsWhenUnlinked(tx, b_id_organization, b_id_farm)
    }
    return ended.length
  })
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
  if (!(await isReportTypeAvailableUnchecked(tx, b_report_type, b_id_organization))) {
    throw new Error("This report type is not available to this organization")
  }
}

/**
 * The grants of report types to organizations that are not revoked. A report type with such a
 * grant is limited to the organizations that hold one; once its last grant is revoked, it is
 * available to every organization again. Internal.
 */
export async function getReportTypeGrants(
  tx: FdmType,
  b_report_type?: string,
): Promise<{ b_report_type: string; b_id_organization: string }[]> {
  return await tx
    .select({
      b_report_type: schema.reportTypeGranting.b_report_type,
      b_id_organization: schema.reportTypeGranting.b_id_organization,
    })
    .from(schema.reportTypeGranting)
    .leftJoin(
      schema.reportTypeRevoking,
      eq(schema.reportTypeGranting.b_id_granting, schema.reportTypeRevoking.b_id_granting),
    )
    .where(
      and(
        isNull(schema.reportTypeRevoking.b_id_granting),
        b_report_type ? eq(schema.reportTypeGranting.b_report_type, b_report_type) : undefined,
      ),
    )
}

/**
 * Whether an organization may use a report type, without a permission check. Internal: callers
 * check access first; see {@link isReportTypeAvailable} for the checked version.
 */
export async function isReportTypeAvailableUnchecked(
  tx: FdmType,
  b_report_type: string,
  b_id_organization: string,
): Promise<boolean> {
  const grants = await getReportTypeGrants(tx, b_report_type)
  return (
    grants.length === 0 || grants.some((grant) => grant.b_id_organization === b_id_organization)
  )
}

/**
 * Whether an organization may ask for and receive a report type. A report type is available to
 * every organization, unless the platform operator granted it to some organizations
 * (`report_type_granting`): then only those may use it. Once every grant is revoked
 * (`report_type_revoking`), the report type is available to every organization again.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id A member of the organization.
 * @param b_report_type The report type, e.g. `"fertilizer_plan"`.
 * @param b_id_organization The organization.
 * @returns Whether the organization may use the report type.
 */
export async function isReportTypeAvailable(
  fdm: FdmType,
  principal_id: string,
  b_report_type: string,
  b_id_organization: string,
): Promise<boolean> {
  try {
    await assertOrganizationMember(fdm, principal_id, b_id_organization)
    return await isReportTypeAvailableUnchecked(fdm, b_report_type, b_id_organization)
  } catch (err) {
    throw handleError(err, "Exception for isReportTypeAvailable", {
      principal_id,
      b_report_type,
      b_id_organization,
    })
  }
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
      b_report_parameters: schema.reports.b_report_parameters,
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
  b_id_request: string,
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
  await assertSubmittable(tx, b_id_request, report, b_id_organization)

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
 * Shares a report with the organization of a data request the farm takes part in. Reports reach
 * an organization only this way, so an organization only receives what it asked for; the public
 * entry point is `submitReport` of data requests ("Indienen").
 *
 * The members of the organization may then read this report: its content as PDF and JSON, the
 * farm name and the farm ID. The organization gets no role on the farm, so it cannot read the
 * farm, its fields, its other reports or the input of this report.
 *
 * An organization holds one current report per farm, report type and year: when it holds an
 * earlier report of the same type and year of this farm, that report is replaced ("Opnieuw
 * indienen"). When it holds a newer one, sharing is refused. A report type that is meant for some
 * organizations only (see {@link isReportTypeAvailable}) is only shared with those. Internal.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The user sharing the report. Needs the `share` action on the farm.
 * @param b_id_report The ID of the report.
 * @param b_id_organization The ID of the organization receiving the report.
 * @param b_id_request The data request of this organization the report is submitted for. The farm
 *   must take part in it, the request must not have ended and must ask for this type, year and
 *   scope, and its end date of access must not have passed; that end date then also ends the
 *   sharing.
 * @returns The ID of the sharing, and whether it replaced an earlier report.
 */
export async function shareReport(
  fdm: FdmType,
  principal_id: string,
  b_id_report: schema.reportsTypeSelect["b_id_report"],
  b_id_organization: schema.reportSharingTypeInsert["b_id_organization"],
  b_id_request: string,
): Promise<{ b_id_sharing: string; replaced: boolean }> {
  try {
    return await fdm.transaction(async (tx: FdmType) => {
      const report = await lockAndCheckShare(tx, principal_id, b_id_report, "shareReport")
      return await shareInTransaction(tx, principal_id, report, b_id_organization, b_id_request)
    })
  } catch (err) {
    throw handleError(err, "Exception for shareReport", {
      principal_id,
      b_id_report,
      b_id_organization,
      b_id_request,
    })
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
 * @param b_id_sharing The ID of the sharing, as returned by `submitReport`.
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
 * @returns The current sharings, with the name, slug, logo and verification of the organization.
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
        organization_logo: authNSchema.organization.logo,
        organization_is_verified: authNSchema.organization.isVerified,
        b_sharing_date: schema.reportSharing.b_sharing_date,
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
          eq(schema.reportSharing.b_id_farm, b_id_farm),
          isNull(schema.reportUnsharing.b_id_sharing),
        ),
      )
      .orderBy(desc(schema.reportSharing.b_sharing_date))
    // A current sharing always has its report: deleting a shared report is refused
    return rows.flatMap((row) =>
      row.b_id_report
        ? [
            {
              ...row,
              b_id_report: row.b_id_report,
              organization_is_verified: row.organization_is_verified ?? false,
            },
          ]
        : [],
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
