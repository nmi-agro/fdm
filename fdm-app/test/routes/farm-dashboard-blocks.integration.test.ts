/**
 * The calculated blocks of the farm dashboard (`farm.$b_id_farm.$calendar.dashboard.$block`):
 * access checks, every block returns a result instead of throwing, and the blocks that need the
 * NMI API say so when no key is configured.
 *
 * Without a key no request leaves for the NMI API; a fetch stub fails the test if one does.
 */
import { type ClientLoaderFunctionArgs, isRouteErrorResponse, redirect } from "react-router"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { clientLoader, loader } from "~/routes/farm.$b_id_farm.$calendar.dashboard.$block"
import {
  loaderArgs,
  runRoute,
  type SeededUser,
  seedUserWithFarm,
  setNmiApiKey,
  withNmiApiKey,
} from "../helpers"
import { signInAs } from "../session"

// Restores the configured key after this file; the tests run without one
withNmiApiKey()

const NMI_ORIGIN = "https://api.nmi-agro.nl"
const realFetch = globalThis.fetch
const nmiRequests: string[] = []

const fetchStub: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  if (url.origin !== NMI_ORIGIN) return realFetch(input, init)
  nmiRequests.push(url.pathname)
  return new Response("Not stubbed", { status: 404, statusText: "Not Found" })
}

let owner: SeededUser
let stranger: SeededUser

beforeAll(async () => {
  vi.stubGlobal("fetch", fetchStub)
  setNmiApiKey(undefined)
  owner = await seedUserWithFarm("blocks")
  stranger = await seedUserWithFarm("stranger")
})

afterAll(() => {
  vi.unstubAllGlobals()
})

const loadBlock = (b_id_farm: string, calendar: string, block: string) =>
  runRoute(() =>
    loader(
      loaderArgs(`/farm/${b_id_farm}/${calendar}/dashboard/${block}`, {
        b_id_farm,
        calendar,
        block,
      }),
    ),
  )

describe("loader", () => {
  it("refuses another user's farm", async () => {
    signInAs(stranger.user)
    const { status } = await loadBlock(owner.ids.farm, String(owner.ids.year), "norms")
    expect(status).toBe(403)
  })

  it("sends a signed-out visitor to sign in", async () => {
    signInAs(null)
    const { status, location } = await loadBlock(owner.ids.farm, String(owner.ids.year), "norms")
    expect(status).toBe(302)
    expect(location).toMatch(/^\/signin/)
  })

  it("answers a calendar that is not one year the app offers with 400", async () => {
    signInAs(owner.user)
    for (const calendar of ["all", "1900"]) {
      const { status } = await loadBlock(owner.ids.farm, calendar, "balances")
      expect(status).toBe(400)
    }
  })

  it("answers an unknown block with 404", async () => {
    signInAs(owner.user)
    const { status } = await loadBlock(owner.ids.farm, String(owner.ids.year), "weather")
    expect(status).toBe(404)
  })

  it("marks the blocks that need the NMI API as unavailable without a key", async () => {
    signInAs(owner.user)
    nmiRequests.length = 0
    for (const block of ["soil", "mineralization"]) {
      const { status, data } = await loadBlock(owner.ids.farm, String(owner.ids.year), block)
      expect(status, block).toBe(200)
      expect(data, block).toMatchObject({ status: "unavailable" })
    }
    expect(nmiRequests).toEqual([])
  })

  it("returns a result for the blocks that read the database", async () => {
    signInAs(owner.user)
    const calendar = String(owner.ids.year)
    for (const block of ["norms", "fertilizers", "balances", "reports"]) {
      const { status, data } = await loadBlock(owner.ids.farm, calendar, block)
      expect(status, block).toBe(200)
      expect((data as { status: string }).status, block).not.toBe("error")
    }

    const { data: reports } = await loadBlock(owner.ids.farm, calendar, "reports")
    // No plan yet. Other test files share the database, so their data requests may show up here
    expect(reports).toMatchObject({ status: "ready", data: { latestPlan: null } })
    const { requests } = (reports as { data: { requests: { state: string }[] } }).data
    for (const request of requests) {
      expect(["participating", "open"]).toContain(request.state)
    }
  })

  it("has no usage norms for a year without norms", async () => {
    signInAs(owner.user)
    const { data } = await loadBlock(owner.ids.farm, "2020", "norms")
    expect(data).toMatchObject({ status: "unavailable" })
  })
})

describe("clientLoader", () => {
  /** Runs the client loader with a request to the server that ends in the given way. */
  const load = (serverLoader: () => Promise<unknown>) =>
    clientLoader({ serverLoader } as unknown as ClientLoaderFunctionArgs)

  /** The error React Router throws for a 4xx or 5xx response. */
  const errorResponse = (status: number) => ({ status, statusText: "", internal: false, data: "" })

  it("passes the result of the server on", async () => {
    const result = { status: "empty", message: "Niets te tonen" }
    await expect(load(() => Promise.resolve(result))).resolves.toBe(result)
  })

  it("turns a server that is down or a dropped connection into an error block", async () => {
    const failures = [errorResponse(503), errorResponse(500), new TypeError("Failed to fetch")]
    for (const failure of failures) {
      await expect(load(() => Promise.reject(failure))).resolves.toMatchObject({ status: "error" })
    }
  })

  it("keeps a redirect and a client error, such as no access", async () => {
    const signIn = redirect("/signin")
    await expect(load(() => Promise.reject(signIn))).rejects.toBe(signIn)

    const forbidden = errorResponse(403)
    expect(isRouteErrorResponse(forbidden)).toBe(true)
    await expect(load(() => Promise.reject(forbidden))).rejects.toBe(forbidden)
  })
})
