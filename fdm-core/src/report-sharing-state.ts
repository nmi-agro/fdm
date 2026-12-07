/**
 * The state of report sharings, for the modules that build on it (report sharing, reports and farm
 * groups): which sharings are current, the terms of a participation in a data request, and ending
 * the sharings whose end date of access has passed. It knows nothing of farm groups, so that farm
 * groups can depend on it without a cycle. Internal: callers check permissions first.
 */
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm"
import type { FdmType } from "./fdm.types"
import { revokePrincipal } from "./authorization"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"

/** How a farm takes part in a data request, as far as sharing needs it. */
export type ParticipationTerms = {
  b_id_organization: string
  /** Whether the farm takes part now: it joined, did not leave since, and the request did not end. */
  active: boolean
  /** Whether the organization ended the request ("Beëindigen"). */
  ended: boolean
  /** What the request asks; it cannot change once farms can take part. */
  b_report_type: string
  b_request_years: number[]
  b_request_deadline: Date | null
  /** When the organization can no longer open the reports submitted for the request. */
  accessEnd: Date | null
}

/**
 * Reads the terms under which a farm takes part, or took part, in a data request, or `null` when
 * it never joined it. A farm only joins an approved request, whose terms are fixed.
 */
export async function getParticipationTerms(
  tx: FdmType,
  b_id_request: string,
  b_id_farm: string,
): Promise<ParticipationTerms | null> {
  const joined = await tx
    .select({
      b_id_organization: schema.dataRequests.b_id_organization,
      b_report_type: schema.dataRequests.b_report_type,
      b_request_years: schema.dataRequests.b_request_years,
      b_request_deadline: schema.dataRequests.b_request_deadline,
      b_request_access_end: schema.dataRequests.b_request_access_end,
      b_request_status: schema.dataRequests.b_request_status,
      b_request_joined: schema.dataRequestJoining.b_request_joined,
    })
    .from(schema.dataRequestJoining)
    .innerJoin(
      schema.dataRequests,
      eq(schema.dataRequestJoining.b_id_request, schema.dataRequests.b_id_request),
    )
    .where(
      and(
        eq(schema.dataRequestJoining.b_id_request, b_id_request),
        eq(schema.dataRequestJoining.b_id_farm, b_id_farm),
      ),
    )
    .orderBy(desc(schema.dataRequestJoining.b_request_joined))
    .limit(1)
  if (joined.length === 0) return null

  const left = await tx
    .select({ b_request_leaved: schema.dataRequestLeaving.b_request_leaved })
    .from(schema.dataRequestLeaving)
    .where(
      and(
        eq(schema.dataRequestLeaving.b_id_request, b_id_request),
        eq(schema.dataRequestLeaving.b_id_farm, b_id_farm),
      ),
    )
    .orderBy(desc(schema.dataRequestLeaving.b_request_leaved))
    .limit(1)

  const { b_request_joined, b_request_status, b_request_access_end, ...terms } = joined[0]
  const ended = b_request_status === "ended"
  return {
    ...terms,
    active: !ended && (left.length === 0 || left[0].b_request_leaved < b_request_joined),
    ended,
    accessEnd: b_request_access_end,
  }
}

/**
 * Lists the sharings that are current (not withdrawn, replaced or expired) and match the filter. A
 * sharing with an organization that no longer exists does not count.
 */
export async function getCurrentSharings(
  tx: FdmType,
  filter: {
    b_id_report?: string
    b_id_farm?: string
    b_id_organization?: string
    b_report_type?: string
    b_report_year?: number
    b_id_request?: string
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
        filter.b_id_request
          ? eq(schema.reportSharing.b_id_request, filter.b_id_request)
          : undefined,
      ),
    )
}

/**
 * Ends, with reason `expired`, the current sharings of a data request whose end date of access has
 * passed (see {@link ParticipationTerms}). Only the sharings that match the filter are checked.
 * Safe to run concurrently. Use `expireSharings` of report sharing, which also lets a farm that is
 * no longer linked to the organization leave its farm groups.
 *
 * @returns The organization–farm pairs that lost a sharing.
 */
export async function endExpiredSharings(
  tx: FdmType,
  filter: { b_id_report?: string; b_id_farm?: string; b_id_organization?: string },
): Promise<{ b_id_organization: string; b_id_farm: string }[]> {
  const linked = await tx
    .select({
      b_id_sharing: schema.reportSharing.b_id_sharing,
      b_id_report: schema.reportSharing.b_id_report,
      b_id_farm: schema.reportSharing.b_id_farm,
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

  const now = Date.now()
  const ended = new Map<string, { b_id_organization: string; b_id_farm: string }>()
  for (const sharing of linked) {
    if (!sharing.b_id_request) continue
    const terms = await getParticipationTerms(tx, sharing.b_id_request, sharing.b_id_farm)
    if (!terms?.accessEnd || terms.accessEnd.getTime() > now) continue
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
        b_unsharing_date: terms.accessEnd,
      })
      .onConflictDoNothing()
    ended.set(`${sharing.b_id_organization}|${sharing.b_id_farm}`, {
      b_id_organization: sharing.b_id_organization,
      b_id_farm: sharing.b_id_farm,
    })
  }
  return [...ended.values()]
}
