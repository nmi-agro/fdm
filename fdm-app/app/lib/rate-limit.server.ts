import { rateLimit } from "@nmi-agro/fdm-core"
import { and, eq, sql } from "drizzle-orm"
import { nanoid } from "nanoid"
import { fdm } from "~/lib/fdm.server"

export interface RateLimitResult {
  /** Whether the request should be allowed to proceed. */
  allowed: boolean
  /** Number of requests counted in the current window (including this one). */
  count: number
  /** Requests remaining in the current window, floored at 0. */
  remaining: number
  /** Time in seconds until the rate limit resets. */
  resetIn: number
}

/**
 * Fixed-window rate limiter backed by the shared `rate_limit` table in the
 * `fdm-authn` schema (the same table better-auth uses for its own rate limiting).
 *
 * Callers must namespace their `key` (e.g. `inbound-email-ticket:<email>`) so
 * different consumers of this table never collide with each other or with
 * better-auth's own keys.
 *
 * The check-and-increment is a single atomic `INSERT ... ON CONFLICT DO UPDATE`
 * statement, so concurrent requests for the same key can't race past each other.
 */
export async function checkRateLimit(
  key: string,
  windowMs: number,
  max: number,
): Promise<RateLimitResult> {
  const now = Date.now()
  const windowStart = now - windowMs

  const [row] = await fdm
    .insert(rateLimit)
    .values({ id: nanoid(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`CASE WHEN ${rateLimit.lastRequest} < ${windowStart} THEN 1 ELSE ${rateLimit.count} + 1 END`,
        lastRequest: sql`CASE WHEN ${rateLimit.lastRequest} < ${windowStart} THEN ${now} ELSE ${rateLimit.lastRequest} END`,
      },
    })
    .returning({
      count: rateLimit.count,
      lastRequest: rateLimit.lastRequest,
    })

  const count = row.count

  const resetIn = Math.ceil((row.lastRequest + windowMs - now) / 1000)
  return {
    allowed: count <= max,
    count,
    remaining: Math.max(0, max - count),
    resetIn: resetIn,
  }
}

/**
 * Reads how long requests under `key` stay refused by {@link checkRateLimit}, without counting a
 * request.
 *
 * @param key - The namespaced key, as passed to `checkRateLimit`.
 * @param windowMs - The window, as passed to `checkRateLimit`.
 * @param max - The number of requests allowed per window, as passed to `checkRateLimit`.
 * @returns The seconds until a request is allowed again, or 0 when one is allowed now.
 */
export async function getRateLimitWait(
  key: string,
  windowMs: number,
  max: number,
): Promise<number> {
  const [row] = await fdm
    .select({ count: rateLimit.count, lastRequest: rateLimit.lastRequest })
    .from(rateLimit)
    .where(eq(rateLimit.key, key))
    .limit(1)
  const now = Date.now()
  if (!row || row.lastRequest < now - windowMs || row.count < max) {
    return 0
  }
  // At least 1: at the last millisecond of the window `checkRateLimit` still refuses
  return Math.max(1, Math.ceil((row.lastRequest + windowMs - now) / 1000))
}

/** A request reserved by {@link reserveRateLimit}. */
export interface RateLimitReservation {
  key: string
  /** The start of the window the request was counted in, so a release only affects that window. */
  windowStart: number
}

/**
 * Counts a request under `key` if the limit allows it, in one atomic statement. Unlike
 * {@link checkRateLimit}, a refused request is not counted, so it can't keep the limit reached
 * after earlier requests are released.
 *
 * Use it with {@link releaseRateLimit} to count only some outcomes: reserve before the work, and
 * release when the outcome should not count. Reserving first keeps the limit atomic: concurrent
 * requests can't all pass a check that runs before any of them is counted.
 *
 * @param key - The namespaced key, as for `checkRateLimit`.
 * @param windowMs - The length of the fixed window in milliseconds.
 * @param max - The number of requests allowed per window.
 * @returns The reservation, or the seconds to wait when the limit is reached.
 */
export async function reserveRateLimit(
  key: string,
  windowMs: number,
  max: number,
): Promise<
  { allowed: true; reservation: RateLimitReservation } | { allowed: false; wait: number }
> {
  const now = Date.now()
  const windowStart = now - windowMs

  const [row] = await fdm
    .insert(rateLimit)
    .values({ id: nanoid(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`CASE WHEN ${rateLimit.lastRequest} < ${windowStart} THEN 1 ELSE ${rateLimit.count} + 1 END`,
        lastRequest: sql`CASE WHEN ${rateLimit.lastRequest} < ${windowStart} THEN ${now} ELSE ${rateLimit.lastRequest} END`,
      },
      // Leaves a refused request uncounted: no row is updated or returned
      setWhere: sql`${rateLimit.lastRequest} < ${windowStart} OR ${rateLimit.count} < ${max}`,
    })
    .returning({ lastRequest: rateLimit.lastRequest })

  if (!row) {
    return { allowed: false, wait: Math.max(1, await getRateLimitWait(key, windowMs, max)) }
  }
  return { allowed: true, reservation: { key, windowStart: row.lastRequest } }
}

/**
 * Takes back a request reserved by {@link reserveRateLimit}, for a request that turned out not to
 * count, such as a successful sign-in when only failures are limited.
 *
 * Only the window the request was counted in is changed: once a new window has started, the
 * release is ignored. The count never drops below 0.
 *
 * @param reservation - The reservation returned by `reserveRateLimit`.
 */
export async function releaseRateLimit(reservation: RateLimitReservation): Promise<void> {
  await fdm
    .update(rateLimit)
    .set({ count: sql`GREATEST(${rateLimit.count} - 1, 0)` })
    .where(
      and(eq(rateLimit.key, reservation.key), eq(rateLimit.lastRequest, reservation.windowStart)),
    )
}
