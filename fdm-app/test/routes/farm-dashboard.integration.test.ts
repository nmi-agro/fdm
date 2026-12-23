/**
 * The farm dashboard (`farm.$b_id_farm._index`) reads only the database, so the sidebar can
 * prefetch it: the BRP-based cultivation suggestions load afterwards from the
 * `cultivation-suggestions` resource route (tested on its own). Accepting the suggestions from
 * the dashboard adds them as before.
 *
 * The NMI API is replaced by a stub that answers per location. Every run uses new locations, so
 * the estimates are never cached yet and the requests can be counted. The API key is set in the
 * server config with `withNmiApiKey` and `setNmiApiKey`.
 */
import {
  acceptInvitation,
  addCultivation,
  addFarm,
  addField,
  addHerd,
  enableAnimalCategoryCatalogue,
  enableCultivationCatalogue,
  getCultivationsForFarm,
  getFields,
  grantRoleToFarm,
  listPendingInvitationsForPrincipal,
} from "@nmi-agro/fdm-core"
import { sql } from "drizzle-orm"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { fdm } from "~/lib/fdm.server"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import { action, loader } from "~/routes/farm.$b_id_farm._index"
import {
  loaderArgs,
  nmiEstimatesBody,
  randomSquare,
  runRoute,
  type SeededUser,
  seedUserWithFarm,
  setNmiApiKey,
  TEST_ORIGIN,
  withNmiApiKey,
} from "../helpers"
import { signInAs } from "../session"

// Each test starts with a key (see `beforeEach`); one test removes it
withNmiApiKey()

const NMI_ORIGIN = "https://api.nmi-agro.nl"
const realFetch = globalThis.fetch

/** The BRP crop code the stub answers per location (`lat,lon`), or `none` for no crop. */
const cropByLocation = new Map<string, number | "none">()
let estimatesRequests = 0
/** Holds the answers of the NMI API back until it resolves. */
let gate: Promise<void> = Promise.resolve()

const fetchStub: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  if (url.origin !== NMI_ORIGIN) return realFetch(input, init)
  if (url.pathname !== "/estimates") {
    return new Response("Not stubbed", { status: 404, statusText: "Not Found" })
  }
  estimatesRequests++
  await gate
  const crop = cropByLocation.get(
    `${url.searchParams.get("a_lat")},${url.searchParams.get("a_lon")}`,
  )
  if (crop === undefined) return new Response("Unknown location", { status: 400 })
  return Response.json(
    nmiEstimatesBody(crop === "none" ? [] : [{ year: owner.ids.year, b_lu_brp: crop }]),
  )
}

let owner: SeededUser
/** A field without a main cultivation for which the NMI API knows a BRP crop (grassland). */
let grassField: string
/** A field without a main cultivation for which the NMI API knows no crop in the year. */
let noCropField: string

beforeAll(async () => {
  vi.stubGlobal("fetch", fetchStub)
  owner = await seedUserWithFarm("dashboard")
  const start = new Date(Date.UTC(owner.ids.year - 1, 0, 1, 12))
  grassField = await addField(
    fdm,
    owner.user.id,
    owner.ids.farm,
    "Grasland zonder gewas",
    null,
    randomSquare(),
    start,
    "nl_01",
  )
  noCropField = await addField(
    fdm,
    owner.user.id,
    owner.ids.farm,
    "Perceel zonder BRP-gewas",
    null,
    randomSquare(),
    start,
    "nl_01",
  )

  for (const field of await getFields(fdm, owner.user.id, owner.ids.farm)) {
    const [a_lon, a_lat] = field.b_centroid
    if (field.b_id === grassField) cropByLocation.set(`${a_lat},${a_lon}`, 265)
    if (field.b_id === noCropField) cropByLocation.set(`${a_lat},${a_lon}`, "none")
  }
})

beforeEach(() => {
  setNmiApiKey("test-key")
  estimatesRequests = 0
  gate = Promise.resolve()
})

afterAll(() => {
  vi.unstubAllGlobals()
})

function dashboardArgs() {
  return loaderArgs(`/farm/${owner.ids.farm}?calendar=${owner.ids.year}`, {
    b_id_farm: owner.ids.farm,
  })
}

type DashboardData = {
  canWrite: boolean
  farm: { roleLabel: string | null }
  fields: { count: number; missingMainCultivation: { b_id: string; b_name: string }[] }
  map: { geojson: { features: { properties: { b_id: string; hasMainCultivation: boolean } }[] } }
}

describe("farm dashboard", () => {
  it("reads only the database: no request to the NMI API", async () => {
    signInAs(owner.user)
    const { status, data } = await runRoute(() => loader(dashboardArgs()))
    expect(status).toBe(200)
    expect(estimatesRequests).toBe(0)

    const result = data as DashboardData
    expect(result.fields.missingMainCultivation).toEqual(
      expect.arrayContaining([
        { b_id: grassField, b_name: "Grasland zonder gewas" },
        { b_id: noCropField, b_name: "Perceel zonder BRP-gewas" },
      ]),
    )
    // The map marks the fields without a main cultivation
    const onMap = new Map(
      result.map.geojson.features.map((feature) => [
        feature.properties.b_id,
        feature.properties.hasMainCultivation,
      ]),
    )
    expect(onMap.get(grassField)).toBe(false)
    expect(onMap.get(noCropField)).toBe(false)
  })

  it("tells a farm under way from a new farm, also in a year without applications", async () => {
    signInAs(owner.user)
    type History = {
      farm: { hasHistory: boolean }
      fertilizer: { applicationCount: number }
      harvest: { harvestCount: number }
    }
    // The seed applies fertilizer in its year only, so the year before has none of its own
    const previousYear = String(owner.ids.year - 1)
    const before = await runRoute(() =>
      loader(
        loaderArgs(`/farm/${owner.ids.farm}?calendar=${previousYear}`, {
          b_id_farm: owner.ids.farm,
        }),
      ),
    )
    expect(before.status).toBe(200)
    expect(before.data).toMatchObject({
      farm: { hasHistory: true },
      fertilizer: { applicationCount: 0 },
      harvest: { harvestCount: 0 },
    } satisfies History)

    const emptyFarm = await addFarm(fdm, owner.user.id, "Nieuw bedrijf", null, null, null)
    const empty = await runRoute(() =>
      loader(loaderArgs(`/farm/${emptyFarm}?calendar=${owner.ids.year}`, { b_id_farm: emptyFarm })),
    )
    expect(empty.status).toBe(200)
    expect(empty.data).toMatchObject({ farm: { hasHistory: false } })
  })

  it("asks for the grazing intention only of a farm with grassland and livestock", async () => {
    signInAs(owner.user)
    const { year } = owner.ids
    const start = new Date(Date.UTC(year - 1, 0, 1, 12))
    const b_id_farm = await addFarm(fdm, owner.user.id, "Graslandbedrijf", null, null, null)
    await enableCultivationCatalogue(fdm, owner.user.id, b_id_farm, "brp")
    await enableAnimalCategoryCatalogue(fdm, owner.user.id, b_id_farm, "rvo")
    const b_id = await addField(
      fdm,
      owner.user.id,
      b_id_farm,
      "Weiland",
      null,
      randomSquare(),
      start,
      "nl_01",
    )
    const needsGrazingIntention = async () => {
      const { status, data } = await runRoute(() =>
        loader(loaderArgs(`/farm/${b_id_farm}?calendar=${year}`, { b_id_farm })),
      )
      expect(status).toBe(200)
      return (data as { farm: { needsGrazingIntention: boolean } }).farm.needsGrazingIntention
    }

    await addCultivation(fdm, owner.user.id, "nl_265", b_id, start)
    expect(await needsGrazingIntention()).toBe(false)

    await addHerd(fdm, owner.user.id, b_id_farm, { l_id_category: "rvo_100", l_start: start })
    expect(await needsGrazingIntention()).toBe(true)
  })

  it("counts buffer strips apart from the production fields", async () => {
    const farmer = await seedUserWithFarm("dashboardbuffer")
    const start = new Date(Date.UTC(farmer.ids.year - 1, 0, 1, 12))
    const before = (await getFields(fdm, farmer.user.id, farmer.ids.farm)).length
    const strip = await addField(
      fdm,
      farmer.user.id,
      farmer.ids.farm,
      "Bufferstrook langs de sloot",
      null,
      randomSquare(),
      start,
      "nl_01",
      undefined,
      true,
    )

    signInAs(farmer.user)
    const { status, data } = await runRoute(() =>
      loader(
        loaderArgs(`/farm/${farmer.ids.farm}?calendar=${farmer.ids.year}`, {
          b_id_farm: farmer.ids.farm,
        }),
      ),
    )
    expect(status).toBe(200)
    const result = data as {
      fields: {
        count: number
        production: { count: number }
        excluded: { bufferstrip: number; nature: number; landscape_element: number }
        missingMainCultivation: { b_id: string }[]
      }
    }
    expect(result.fields.count).toBe(before + 1)
    expect(result.fields.production.count).toBe(before)
    expect(result.fields.excluded).toEqual({ bufferstrip: 1, nature: 0, landscape_element: 0 })
    // A buffer strip without a main cultivation is no gap to fill in
    expect(result.fields.missingMainCultivation.map((field) => field.b_id)).not.toContain(strip)
  })

  it("returns the farm, its fields and the write permission of the owner", async () => {
    signInAs(owner.user)
    const { status, data } = await runRoute(() => loader(dashboardArgs()))
    expect(status).toBe(200)
    expect(data).toMatchObject({
      b_id_farm: owner.ids.farm,
      canWrite: true,
      farm: { roleLabel: "Eigenaar" },
      farmOptions: expect.arrayContaining([expect.objectContaining({ b_id_farm: owner.ids.farm })]),
    })
  })

  it("offers no changes to a user who may only read the farm", async () => {
    const researcher = await seedUserWithFarm("dashboardresearcher")
    // Only a verified address can accept an invitation
    await fdm.execute(
      sql`update "fdm-authn"."user" set email_verified = true where id = ${researcher.user.id}`,
    )
    await grantRoleToFarm(fdm, owner.user.id, researcher.user.email, owner.ids.farm, "researcher")
    const invitation = (await listPendingInvitationsForPrincipal(fdm, researcher.user.id)).find(
      (candidate) => candidate.resource_id === owner.ids.farm,
    )
    if (!invitation) throw new Error("The researcher has no invitation for the farm")
    await acceptInvitation(fdm, invitation.invitation_id, researcher.user.id)

    signInAs(researcher.user)
    const { status, data } = await runRoute(() => loader(dashboardArgs()))
    expect(status).toBe(200)
    expect(data).toMatchObject({ canWrite: false, farm: { roleLabel: "Onderzoeker" } })
  })

  it("refuses another user's farm", async () => {
    const stranger = await seedUserWithFarm("stranger")
    signInAs(stranger.user)
    const { status } = await runRoute(() => loader(dashboardArgs()))
    expect(status).toBe(403)
  })

  it("adds the suggested main cultivations of the selected fields", async () => {
    signInAs(owner.user)
    const path = `/farm/${owner.ids.farm}`
    const body = new URLSearchParams([
      ["intent", "accept_all_suggestions"],
      ["calendar", String(owner.ids.year)],
      ["selected_b_id", grassField],
      ["selected_b_id", noCropField],
    ])
    const url = new URL(path, TEST_ORIGIN)
    const { status, data } = await runRoute(() =>
      action({
        request: new Request(url, { method: "POST", body }),
        url,
        params: { b_id_farm: owner.ids.farm },
        context: {},
        unstable_pattern: "",
      } as unknown as Parameters<typeof action>[0]),
    )
    expect(status).toBe(200)
    const cultivations = await getCultivationsForFarm(fdm, owner.user.id, owner.ids.farm)
    const main = getMainCultivation(cultivations.get(grassField) ?? [], String(owner.ids.year))
    expect(main?.b_lu_catalogue).toBe("nl_265")
    expect(data).toEqual({
      acceptedCount: 1,
      failedCount: 0,
      acceptedBIds: [grassField],
    })
    expect(cultivations.get(noCropField) ?? []).toEqual([])
  })
})
