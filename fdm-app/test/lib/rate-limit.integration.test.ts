/**
 * `reserveRateLimit` and `releaseRateLimit` against the shared `rate_limit` table: refused requests
 * are not counted, and a release only changes the window its request was counted in.
 */
import { rateLimit } from "@nmi-agro/fdm-core"
import { eq } from "drizzle-orm"
import { afterEach, describe, expect, it } from "vitest"
import { fdm } from "~/lib/fdm.server"
import { releaseRateLimit, reserveRateLimit } from "~/lib/rate-limit.server"

const WINDOW_MS = 60_000
const usedKeys: string[] = []

function newKey(): string {
  const key = `test-reservation:${crypto.randomUUID()}`
  usedKeys.push(key)
  return key
}

async function countOf(key: string): Promise<number | undefined> {
  const [row] = await fdm
    .select({ count: rateLimit.count })
    .from(rateLimit)
    .where(eq(rateLimit.key, key))
  return row?.count
}

describe("reserveRateLimit", () => {
  afterEach(async () => {
    for (const key of usedKeys.splice(0)) {
      await fdm.delete(rateLimit).where(eq(rateLimit.key, key))
    }
  })

  it("allows `max` requests per window and does not count refused ones", async () => {
    const key = newKey()

    const results = []
    for (let i = 0; i < 5; i++) {
      results.push(await reserveRateLimit(key, WINDOW_MS, 2))
    }

    expect(results.map((result) => result.allowed)).toEqual([true, true, false, false, false])
    const refused = results[2]
    expect(!refused.allowed && refused.wait).toBeGreaterThan(0)
    expect(await countOf(key)).toBe(2)
  })

  it("allows a request again after one is released, despite refused requests in between", async () => {
    const key = newKey()
    const first = await reserveRateLimit(key, WINDOW_MS, 1)
    expect((await reserveRateLimit(key, WINDOW_MS, 1)).allowed).toBe(false)

    if (!first.allowed) throw new Error("The first request should be allowed")
    await releaseRateLimit(first.reservation)

    expect((await reserveRateLimit(key, WINDOW_MS, 1)).allowed).toBe(true)
  })

  it("ignores a release once a new window has started", async () => {
    const key = newKey()
    const old = await reserveRateLimit(key, WINDOW_MS, 1)
    if (!old.allowed) throw new Error("The first request should be allowed")

    // Move the window into the past, so the next request starts a new one
    await fdm
      .update(rateLimit)
      .set({ lastRequest: Date.now() - WINDOW_MS - 1000 })
      .where(eq(rateLimit.key, key))
    expect((await reserveRateLimit(key, WINDOW_MS, 1)).allowed).toBe(true)

    await releaseRateLimit(old.reservation)

    expect(await countOf(key)).toBe(1)
    expect((await reserveRateLimit(key, WINDOW_MS, 1)).allowed).toBe(false)
  })
})
