import type { AnyPgColumn } from "drizzle-orm/pg-core"
/**
 * The state of data requests, for the modules that build on it (data requests, report sharing and
 * farm groups): the status of a request, derived from its actions, and how farms take part. It
 * depends on nothing but the schema, so each of those modules can use it without an import cycle.
 * Internal: callers check permissions first.
 */
import { and, eq, inArray, max } from "drizzle-orm"
import type { DataRequest, DataRequestStatus } from "./data-request.types"
import type { FdmType } from "./fdm.types"
import * as schema from "./db/schema"

/** The status of a data request, with the reason while it is rejected. */
export type DataRequestState = {
  b_request_status: DataRequestStatus
  b_request_rejecting_reason: string | null
}

/**
 * Derives the status of data requests from their actions: `ended` once ended, `approved` once
 * approved, `rejected` when the latest rejection came after the request was last placed, and
 * `pending` otherwise.
 *
 * @param b_id_requests - The requests; all requests when left out.
 * @returns The state per request ID. A request without actions is `pending`.
 */
export async function getRequestStates(
  tx: FdmType,
  b_id_requests?: string[],
): Promise<Map<string, DataRequestState>> {
  if (b_id_requests && b_id_requests.length === 0) return new Map()
  const of = (column: AnyPgColumn) => (b_id_requests ? inArray(column, b_id_requests) : undefined)

  const placings: { b_id_request: string; placed: Date | null }[] = await tx
    .select({
      b_id_request: schema.dataRequestPlacing.b_id_request,
      placed: max(schema.dataRequestPlacing.b_request_placed),
    })
    .from(schema.dataRequestPlacing)
    .where(of(schema.dataRequestPlacing.b_id_request))
    .groupBy(schema.dataRequestPlacing.b_id_request)
  const rejectings: { b_id_request: string; rejected: Date; reason: string }[] = await tx
    .select({
      b_id_request: schema.dataRequestRejecting.b_id_request,
      rejected: schema.dataRequestRejecting.b_request_rejected,
      reason: schema.dataRequestRejecting.b_request_rejecting_reason,
    })
    .from(schema.dataRequestRejecting)
    .where(of(schema.dataRequestRejecting.b_id_request))
  const approvings: { b_id_request: string }[] = await tx
    .select({ b_id_request: schema.dataRequestApproving.b_id_request })
    .from(schema.dataRequestApproving)
    .where(of(schema.dataRequestApproving.b_id_request))
  const endings: { b_id_request: string }[] = await tx
    .select({ b_id_request: schema.dataRequestEnding.b_id_request })
    .from(schema.dataRequestEnding)
    .where(of(schema.dataRequestEnding.b_id_request))

  const lastPlaced = new Map(placings.map((row) => [row.b_id_request, row.placed]))
  const lastRejecting = new Map<string, { rejected: Date; reason: string }>()
  for (const row of rejectings) {
    const known = lastRejecting.get(row.b_id_request)
    if (!known || row.rejected > known.rejected) lastRejecting.set(row.b_id_request, row)
  }
  const approved = new Set(approvings.map((row) => row.b_id_request))
  const ended = new Set(endings.map((row) => row.b_id_request))

  const ids = b_id_requests ?? [
    ...new Set([...lastPlaced.keys(), ...lastRejecting.keys(), ...approved, ...ended]),
  ]
  const states = new Map<string, DataRequestState>()
  for (const id of ids) {
    const rejecting = lastRejecting.get(id)
    const placed = lastPlaced.get(id)
    if (ended.has(id)) {
      states.set(id, { b_request_status: "ended", b_request_rejecting_reason: null })
    } else if (approved.has(id)) {
      states.set(id, { b_request_status: "approved", b_request_rejecting_reason: null })
    } else if (rejecting && (!placed || rejecting.rejected > placed)) {
      states.set(id, { b_request_status: "rejected", b_request_rejecting_reason: rejecting.reason })
    } else {
      states.set(id, { b_request_status: "pending", b_request_rejecting_reason: null })
    }
  }
  return states
}

/**
 * Whether farms can take part in a data request and submit reports: the platform operator approved
 * it, the organization did not end it, and its end date of access has not passed.
 *
 * @param request - The status and end date of access of the request.
 * @param now - The moment to check; now by default.
 * @returns `true` when the request is open.
 */
export function isDataRequestOpen(
  request: Pick<DataRequest, "b_request_status" | "b_request_access_end">,
  now = new Date(),
): boolean {
  return (
    request.b_request_status === "approved" &&
    (!request.b_request_access_end || request.b_request_access_end > now)
  )
}

/** The last time a farm joined a data request, and when it left since, if it did. */
export type Joining = {
  b_id_request: string
  b_id_farm: string
  b_request_joined: Date
  /** When the farm left after it last joined, or `null` while it has not left. */
  b_request_leaved: Date | null
}

/**
 * Reads, per farm and data request, the last time the farm joined and whether it left since. This
 * is the one place that defines "takes part": joined, and no leaving at or after the last joining.
 * Whether the request ended is up to the caller, see {@link getRequestStates}.
 */
export async function getJoinings(
  tx: FdmType,
  filter: { b_id_requests?: string[]; b_id_farm?: string },
): Promise<Joining[]> {
  if (filter.b_id_requests && filter.b_id_requests.length === 0) return []
  const where = (table: typeof schema.dataRequestJoining | typeof schema.dataRequestLeaving) =>
    and(
      filter.b_id_requests ? inArray(table.b_id_request, filter.b_id_requests) : undefined,
      filter.b_id_farm ? eq(table.b_id_farm, filter.b_id_farm) : undefined,
    )
  const joinings: { b_id_request: string; b_id_farm: string; joined: Date | null }[] = await tx
    .select({
      b_id_request: schema.dataRequestJoining.b_id_request,
      b_id_farm: schema.dataRequestJoining.b_id_farm,
      joined: max(schema.dataRequestJoining.b_request_joined),
    })
    .from(schema.dataRequestJoining)
    .where(where(schema.dataRequestJoining))
    .groupBy(schema.dataRequestJoining.b_id_request, schema.dataRequestJoining.b_id_farm)
  if (joinings.length === 0) return []
  const leavings: { b_id_request: string; b_id_farm: string; leaved: Date | null }[] = await tx
    .select({
      b_id_request: schema.dataRequestLeaving.b_id_request,
      b_id_farm: schema.dataRequestLeaving.b_id_farm,
      leaved: max(schema.dataRequestLeaving.b_request_leaved),
    })
    .from(schema.dataRequestLeaving)
    .where(where(schema.dataRequestLeaving))
    .groupBy(schema.dataRequestLeaving.b_id_request, schema.dataRequestLeaving.b_id_farm)

  const lastLeaved = new Map(
    leavings.map((row) => [`${row.b_id_request}|${row.b_id_farm}`, row.leaved]),
  )
  return joinings.flatMap((row) => {
    if (!row.joined) return []
    const leaved = lastLeaved.get(`${row.b_id_request}|${row.b_id_farm}`) ?? null
    return [
      {
        b_id_request: row.b_id_request,
        b_id_farm: row.b_id_farm,
        b_request_joined: row.joined,
        b_request_leaved: leaved && leaved >= row.joined ? leaved : null,
      },
    ]
  })
}
