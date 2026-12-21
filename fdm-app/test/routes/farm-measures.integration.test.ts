/**
 * The actions of the farm measures page (`farm.$b_id_farm.$calendar.measures._index`) save all
 * changes of one submit in one transaction: either every change is saved, or none is.
 *
 * The measure pages list only the measures available in the calendar year; a measure that was
 * recorded but is not available in the year is still shown, marked as not counting.
 */
import {
  addMeasure,
  enableMeasureCatalogue,
  getMeasures,
  syncMeasuresCatalogueArray,
} from "@nmi-agro/fdm-core"
import { beforeAll, describe, expect, it } from "vitest"
import { fdm } from "~/lib/fdm.server"
import { loader as fieldLoader } from "~/routes/farm.$b_id_farm.$calendar.measures.$b_id"
import { action } from "~/routes/farm.$b_id_farm.$calendar.measures._index"
import { loader as catalogueDetailLoader } from "~/routes/farm.$b_id_farm.$calendar.measures.catalogue.$m_id"
import { loader as catalogueLoader } from "~/routes/farm.$b_id_farm.$calendar.measures.catalogue._index"
import { loaderArgs, runRoute, type SeededUser, seedUserWithFarm, TEST_ORIGIN } from "../helpers"
import { signInAs } from "../session"

/** Synthetic measures, so the tests do not depend on the real catalogue. */
const MEASURE_A = "bln_TEST_FARM_MEASURES_A"
const MEASURE_B = "bln_TEST_FARM_MEASURES_B"
const MEASURE_C = "bln_TEST_FARM_MEASURES_C"
const MEASURE_D = "bln_TEST_FARM_MEASURES_D"

let owner: SeededUser
let calendar: string
let fieldIds: string[]

beforeAll(async () => {
  owner = await seedUserWithFarm("measures")
  calendar = String(owner.ids.year)
  fieldIds = Object.values(owner.ids.fields).filter((b_id): b_id is string => !!b_id)
  if (fieldIds.length < 2) throw new Error("The seed has fewer than two fields")

  await syncMeasuresCatalogueArray(
    fdm,
    [MEASURE_A, MEASURE_B, MEASURE_C, MEASURE_D].map((m_id) => ({
      m_id,
      m_source: "bln",
      m_name: `Testmaatregel ${m_id}`,
      m_description: null,
      m_summary: null,
      m_source_url: null,
      m_conflicts: null,
    })),
  )
  try {
    await enableMeasureCatalogue(fdm, owner.user.id, owner.ids.farm, "bln")
  } catch {
    // Already enabled by the seed
  }
})

/** Submits the measures form with the given fields; a key may repeat. */
function submit(fields: [string, string][]) {
  const url = new URL(`/farm/${owner.ids.farm}/${calendar}/measures?index`, TEST_ORIGIN)
  return runRoute(() =>
    action({
      request: new Request(url, { method: "POST", body: new URLSearchParams(fields) }),
      url,
      params: { b_id_farm: owner.ids.farm, calendar },
      context: {},
      unstable_pattern: "",
    } as unknown as Parameters<typeof action>[0]),
  )
}

/** The measures with the given catalogue id on a field. */
async function measuresOf(b_id: string, m_id: string) {
  return (await getMeasures(fdm, owner.user.id, b_id)).filter((measure) => measure.m_id === m_id)
}

describe("farm measures actions", () => {
  it("adds a measure to every selected field in one save", async () => {
    signInAs(owner.user)
    const { status } = await submit([
      ["intent", "add"],
      ["m_id", MEASURE_A],
      ["m_start", `${calendar}-03-01`],
      ...fieldIds.map((b_id): [string, string] => ["b_id", b_id]),
    ])
    expect(status).toBe(200)
    for (const b_id of fieldIds) {
      expect(await measuresOf(b_id, MEASURE_A)).toHaveLength(1)
    }
  })

  it("skips fields that already have the measure and adds it to the others", async () => {
    // Its own measure, so this test does not depend on the other tests
    const [first, second] = fieldIds
    await addMeasure(fdm, owner.user.id, first, MEASURE_D, new Date(`${calendar}-01-01`))

    signInAs(owner.user)
    const { status } = await submit([
      ["intent", "add"],
      ["m_id", MEASURE_D],
      ["m_start", `${calendar}-03-01`],
      ["b_id", first],
      ["b_id", second],
    ])
    expect(status).toBe(200)
    expect(await measuresOf(first, MEASURE_D)).toHaveLength(1)
    expect(await measuresOf(second, MEASURE_D)).toHaveLength(1)
  })

  it("keeps every measure unchanged when one of the updates fails", async () => {
    const [first, second] = fieldIds
    const early = await addMeasure(
      fdm,
      owner.user.id,
      first,
      MEASURE_B,
      new Date(`${Number(calendar) - 5}-01-01`),
    )
    const late = await addMeasure(
      fdm,
      owner.user.id,
      second,
      MEASURE_B,
      new Date(`${calendar}-06-01`),
    )

    signInAs(owner.user)
    // The end date is after the start of the early measure, but before that of the late one
    const { status } = await submit([
      ["intent", "update"],
      ["b_id_measure", early],
      ["b_id_measure", late],
      ["m_end", `${Number(calendar) - 1}-12-31`],
    ])
    expect(status).toBeGreaterThanOrEqual(400)

    const [earlyAfter] = await measuresOf(first, MEASURE_B)
    expect(earlyAfter.b_id_measure).toBe(early)
    expect(earlyAfter.m_end).toBeNull()

    // Without the failing update, the change is saved
    const updated = await submit([
      ["intent", "update"],
      ["b_id_measure", early],
      ["m_end", `${Number(calendar) - 1}-12-31`],
    ])
    expect(updated.status).toBe(200)
    expect((await measuresOf(first, MEASURE_B))[0].m_end).not.toBeNull()
  })

  it("keeps every measure when one of the removals fails", async () => {
    // Its own measure, so this test does not depend on the other tests
    const [first] = fieldIds
    const b_id_measure = await addMeasure(
      fdm,
      owner.user.id,
      first,
      MEASURE_C,
      new Date(`${calendar}-04-01`),
    )

    signInAs(owner.user)
    const { status } = await submit([
      ["intent", "delete"],
      ["b_id_measure", b_id_measure],
      ["b_id_measure", "does-not-exist"],
    ])
    expect(status).toBeGreaterThanOrEqual(400)
    expect(await measuresOf(first, MEASURE_C)).toHaveLength(1)

    // Without the failing removal, the measure is removed
    const removed = await submit([
      ["intent", "delete"],
      ["b_id_measure", b_id_measure],
    ])
    expect(removed.status).toBe(200)
    expect(await measuresOf(first, MEASURE_C)).toHaveLength(0)
  })
})

describe("measure availability", () => {
  /** Always available, set to inactive, and recorded before it was set to inactive. */
  const AVAILABLE = "bln_TEST_FARM_MEASURES_AVAILABLE"
  const INACTIVE = "bln_TEST_FARM_MEASURES_INACTIVE"
  const RETIRED = "bln_TEST_FARM_MEASURES_RETIRED"

  /** A synthetic catalogue item with an availability period. */
  function item(m_id: string, m_available_end: string | null) {
    return {
      m_id,
      m_source: "bln",
      m_name: `Testmaatregel ${m_id}`,
      m_description: null,
      m_summary: null,
      m_source_url: null,
      m_conflicts: null,
      m_available_start: "1970-01-01",
      m_available_end,
    }
  }

  beforeAll(async () => {
    await syncMeasuresCatalogueArray(fdm, [
      item(AVAILABLE, null),
      item(INACTIVE, "1970-01-02"),
      item(RETIRED, null),
    ])
    // Recorded while it was available, then set to inactive
    await addMeasure(fdm, owner.user.id, fieldIds[0], RETIRED, new Date(`${calendar}-02-01`))
    await syncMeasuresCatalogueArray(fdm, [item(RETIRED, "1970-01-02")])
  })

  it("refuses to add a measure that is not available on the start date", async () => {
    signInAs(owner.user)
    const { status } = await submit([
      ["intent", "add"],
      ["m_id", INACTIVE],
      ["m_start", `${calendar}-03-01`],
      ...fieldIds.map((b_id): [string, string] => ["b_id", b_id]),
    ])
    expect(status).toBe(400)
    for (const b_id of fieldIds) {
      expect(await measuresOf(b_id, INACTIVE)).toHaveLength(0)
    }
  })

  it("lists only the available measures, plus the recorded ones with a note", async () => {
    signInAs(owner.user)
    const path = `/farm/${owner.ids.farm}/${calendar}/measures/catalogue`
    const { status, data } = await runRoute(() =>
      catalogueLoader(loaderArgs(path, { b_id_farm: owner.ids.farm, calendar })),
    )
    expect(status).toBe(200)
    const { catalogue } = data as Awaited<ReturnType<typeof catalogueLoader>>
    const byId = new Map(catalogue.map((entry) => [entry.m_id, entry]))
    expect(byId.get(AVAILABLE)?.notCountedInYear).toBeUndefined()
    expect(byId.has(INACTIVE)).toBe(false)
    expect(byId.get(RETIRED)?.notCountedInYear).toBe(Number(calendar))
  })

  it("offers only available measures to add and marks a recorded one that does not count", async () => {
    signInAs(owner.user)
    const path = `/farm/${owner.ids.farm}/${calendar}/measures/${fieldIds[0]}`
    const { status, data } = await runRoute(() =>
      fieldLoader(loaderArgs(path, { b_id_farm: owner.ids.farm, calendar, b_id: fieldIds[0] })),
    )
    expect(status).toBe(200)
    const result = data as Awaited<ReturnType<typeof fieldLoader>>
    if (!result.catalogue || !result.measures) {
      throw new Error("The field is not managed in this year")
    }
    const offered = result.catalogue.map((entry) => entry.m_id)
    expect(offered).toContain(AVAILABLE)
    expect(offered).not.toContain(INACTIVE)
    expect(offered).not.toContain(RETIRED)
    expect(result.measures.map((m) => m.m_id)).toContain(RETIRED)
    expect(result.notCountedIds).toEqual([RETIRED])
  })

  it("shows the page of a measure that is not available, without adding it", async () => {
    signInAs(owner.user)
    const path = `/farm/${owner.ids.farm}/${calendar}/measures/catalogue/${INACTIVE}`
    const { status, data } = await runRoute(() =>
      catalogueDetailLoader(
        loaderArgs(path, { b_id_farm: owner.ids.farm, calendar, m_id: INACTIVE }),
      ),
    )
    expect(status).toBe(200)
    const result = data as Awaited<ReturnType<typeof catalogueDetailLoader>>
    expect(result.availableInYear).toBe(false)
    expect(result.recordedInYear).toBe(false)
  })
})
