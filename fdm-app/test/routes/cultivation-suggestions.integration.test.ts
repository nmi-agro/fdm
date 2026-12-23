/**
 * The fields table (`farm.$b_id_farm.$calendar.field`) only reads the database, so the sidebar
 * can prefetch it. Its cultivation suggestions, which come from the NMI API, load from the
 * resource route `farm.$b_id_farm.$calendar.cultivation-suggestions`.
 *
 * The NMI API is replaced by a fetch stub that answers the estimates of one location and counts
 * the requests. The field without a crop gets a new location on every run, so its estimate is
 * never cached yet. The API key is set in the server config with `withNmiApiKey`.
 */
import { addField, getFields } from "@nmi-agro/fdm-core"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { fdm } from "~/lib/fdm.server"
import { loader as suggestionsLoader } from "~/routes/farm.$b_id_farm.$calendar.cultivation-suggestions"
import { loader as fieldsTableLoader } from "~/routes/farm.$b_id_farm.$calendar.field"
import {
  loaderArgs,
  nmiEstimatesBody,
  randomSquare,
  runRoute,
  type SeededUser,
  seedUserWithFarm,
  withNmiApiKey,
} from "../helpers"
import { signInAs } from "../session"

// The suggestions are only looked up when an NMI API key is configured
withNmiApiKey()

const NMI_ORIGIN = "https://api.nmi-agro.nl"
const realFetch = globalThis.fetch

/** The location (`lat,lon`) of the field without a crop, for which the stub knows grassland. */
let bareLocation = ""
/** The locations of the estimates requests since the last reset. */
const estimatesRequests: string[] = []

const fetchStub: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  if (url.origin !== NMI_ORIGIN) return realFetch(input, init)
  if (url.pathname !== "/estimates") {
    return new Response("Not stubbed", { status: 404, statusText: "Not Found" })
  }
  const location = `${url.searchParams.get("a_lat")},${url.searchParams.get("a_lon")}`
  estimatesRequests.push(location)
  if (location !== bareLocation) return new Response("Unknown location", { status: 400 })
  return Response.json(nmiEstimatesBody([{ year: owner.ids.year, b_lu_brp: 265 }]))
}

let owner: SeededUser
let stranger: SeededUser
let calendar: string
/** A field without any cultivation, so it has no main cultivation. */
let bareField: string

beforeAll(async () => {
  vi.stubGlobal("fetch", fetchStub)
  owner = await seedUserWithFarm("suggestions")
  stranger = await seedUserWithFarm("stranger")
  calendar = String(owner.ids.year)

  bareField = await addField(
    fdm,
    owner.user.id,
    owner.ids.farm,
    "Perceel zonder gewas",
    null,
    randomSquare(),
    new Date(Date.UTC(owner.ids.year - 1, 0, 1, 12)),
    "nl_01",
  )
  const field = (await getFields(fdm, owner.user.id, owner.ids.farm)).find(
    (candidate) => candidate.b_id === bareField,
  )
  if (!field) throw new Error("The field without a crop was not added")
  const [a_lon, a_lat] = field.b_centroid
  bareLocation = `${a_lat},${a_lon}`
})

beforeEach(() => {
  estimatesRequests.length = 0
})

afterAll(() => {
  vi.unstubAllGlobals()
})

function tableArgs() {
  return loaderArgs(`/farm/${owner.ids.farm}/${calendar}/field`, {
    b_id_farm: owner.ids.farm,
    calendar,
  })
}

function suggestionsArgs() {
  return loaderArgs(`/farm/${owner.ids.farm}/${calendar}/cultivation-suggestions`, {
    b_id_farm: owner.ids.farm,
    calendar,
  })
}

describe("fields table", () => {
  it("does not request suggestions, and asks the page to load them", async () => {
    signInAs(owner.user)
    const { status, data } = await runRoute(() => fieldsTableLoader(tableArgs()))
    expect(status).toBe(200)
    expect(estimatesRequests).toEqual([])

    const result = data as {
      loadCultivationSuggestions: boolean
      fieldsExtended: {
        b_id: string
        missingMainCultivation: boolean
        cultivationSuggestion?: unknown
      }[]
    }
    expect(result.loadCultivationSuggestions).toBe(true)
    expect(result.fieldsExtended.every((field) => !field.cultivationSuggestion)).toBe(true)
    // Only the field without a crop may show a suggestion
    expect(
      result.fieldsExtended.filter((field) => field.missingMainCultivation).map((f) => f.b_id),
    ).toEqual([bareField])
  })
})

describe("cultivation suggestions", () => {
  it("suggests a cultivation only for fields without a main cultivation", async () => {
    signInAs(owner.user)
    const { status, data } = await runRoute(() => suggestionsLoader(suggestionsArgs()))
    expect(status).toBe(200)

    const { suggestions } = data as { suggestions: Record<string, { b_lu_catalogue: string }> }
    expect(Object.keys(suggestions)).toEqual([bareField])
    expect(suggestions[bareField].b_lu_catalogue).toBe("nl_265")
    // Only the field without a main cultivation was looked up
    expect(estimatesRequests).toEqual([bareLocation])
  })

  it("gives a user without access to the farm no suggestions", async () => {
    // The suggestions are optional, so a refused read gives an empty list instead of an error
    // page over the fields table
    signInAs(stranger.user)
    const { status, data } = await runRoute(() => suggestionsLoader(suggestionsArgs()))
    expect(status).toBe(200)
    expect(data).toEqual({ suggestions: {} })
    expect(estimatesRequests).toEqual([])
  })
})
