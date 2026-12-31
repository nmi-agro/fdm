import { describe, expect, it } from "vitest"
import type { CtgbFile } from "./catalogues/ctgb-file"
import type { CtgbItem, CtgbItemSubstance } from "./catalogues/ctgb-map"
import { unpackCatalogue } from "./catalogues/ctgb-file"
import { mapAuthorisation } from "./catalogues/ctgb-map"
import ctgb from "./catalogues/ctgb.json"
import { loadFixture } from "./catalogues/fixtures/load"
import labelCorrections from "./label-corrections.json"
import organicSubstances from "./organic-substances.json"
import prioritySubstances from "./priority-substances.json"
import { addReferenceData, findUnreadSubstanceMax } from "./reference-data"
import substanceCaps from "./substance-caps.json"

const loadItem = async (file: string) =>
  addReferenceData((await mapAuthorisation(loadFixture(file))).item)

/** A synthetic product with the given substances. */
function makeItem(
  substances: Partial<CtgbItemSubstance>[],
  rest: Partial<CtgbItem> = {},
): CtgbItem {
  return {
    g_id_catalogue: "ctgb_1",
    g_source: "ctgb",
    g_name: "Testmiddel",
    g_auth_number: "1",
    g_auth_type: "Regulier",
    g_outcome_types: ["Schimmelbestrijdingsmiddel"],
    g_auth_start: null,
    g_auth_expiry: null,
    g_auth_use_up_end: null,
    g_label_url: null,
    substances: substances.map((substance) => ({
      g_id_substance: "0",
      g_substance_name: "Teststof",
      g_substance_cas: null,
      g_substance_content: 1,
      g_substance_content_text: null,
      g_substance_content_unit: "G/L",
      ...substance,
    })),
    uses: [],
    ...rest,
  }
}

describe("organic status", () => {
  it.each([
    ["raptol", true], // both substances allowed
    ["dutchtrig", true], // micro-organism
    ["natuurazijn", true], // basic substance: the exclusion against weeds is checked per use
    ["vitorna", false], // one of two substances allowed
    ["dagonis", false], // no substance allowed
    ["beloukha", false], // pelargonic acid as herbicide
    ["decis-protech", false], // deltamethrin is only allowed in traps
    ["sankari", true], // pelargonic acid as insecticide
    ["regulex-10sg", null], // gibberellins
  ])("%s: %s", async (file, organic) => {
    expect((await loadItem(file)).g_organic).toBe(organic)
  })

  it("gives the status of each substance", async () => {
    const { substances } = await loadItem("vitorna")
    expect(
      Object.fromEntries(substances.map((s) => [s.g_substance_name, s.g_substance_organic])),
    ).toEqual({ zwavel: true, mefentrifluconazool: false })
  })

  it("does not allow a fatty acid as a herbicide or for desiccation", () => {
    const fattyAcid = [{ g_id_substance: "11585" }]
    const organic = (type: string) =>
      addReferenceData(makeItem(fattyAcid, { g_outcome_types: [type] })).g_organic
    expect(organic("Insectenbestrijdingsmiddel")).toBe(true)
    expect(organic("Onkruidbestrijdingsmiddel")).toBe(false)
    expect(organic("Doodspuitmiddel")).toBe(false)
  })

  it("allows a micro-organism with a content in weight", () => {
    // Coniothyrium minitans, in g/kg
    const { g_organic } = addReferenceData(
      makeItem([{ g_id_substance: "9837", g_substance_content_unit: "G/KG" }]),
    )
    expect(g_organic).toBe(true)
  })

  it("is not clear when one substance is allowed and one is not clear", () => {
    const { g_organic } = addReferenceData(
      makeItem([{ g_id_substance: "3743" }, { g_id_substance: "1929" }]),
    )
    expect(g_organic).toBeNull()
  })

  it("is not clear without active substances", () => {
    expect(addReferenceData(makeItem([])).g_organic).toBeNull()
  })
})

describe("priority hazardous substances", () => {
  it.each([
    ["124495-18-7", true], // quinoxyfen
    ["1-00-0 (A: 1582-09-8, B: 2-00-0)", true], // trifluralin in a mixture
    ["52918-63-5", false], // deltamethrin is a priority substance, but not a hazardous one
    [null, null], // cannot be compared
    ["onbekend", null],
  ])("%s: %s", (cas, hazardous) => {
    const { substances } = addReferenceData(makeItem([{ g_substance_cas: cas }]))
    expect(substances[0].g_substance_priority_hazardous).toBe(hazardous)
  })

  it("does not contain a micro-organism, which has no CAS number", () => {
    const { substances } = addReferenceData(makeItem([{ g_substance_content_unit: "CFU/G" }]))
    expect(substances[0].g_substance_priority_hazardous).toBe(false)
  })
})

describe("maximum amount of active substance", () => {
  it("adds the maximum to every use", async () => {
    const { uses } = await loadItem("decis-protech")
    expect(uses.length).toBeGreaterThan(0)
    expect(uses.every((use) => use.g_use_substance_max === 0.0375)).toBe(true)
  })

  it("gives null for other substances", async () => {
    const { uses } = await loadItem("dagonis")
    expect(uses.every((use) => use.g_use_substance_max === null)).toBe(true)
  })

  it("only gives the maximum to products whose label was read, and reports the others", async () => {
    const { uses } = (await mapAuthorisation(loadFixture("dagonis"))).item
    const make = (id: string, number: string) =>
      makeItem([{ g_id_substance: "10550" }], { g_id_catalogue: id, g_auth_number: number, uses })
    const read = make("ctgb_1", "13555")
    const unread = make("ctgb_2", "0")
    const withoutMax = make("ctgb_25143", "0") // Acelepryn, for lawns
    const max = (item: CtgbItem) => addReferenceData(item).uses[0].g_use_substance_max
    expect([read, unread, withoutMax].map(max)).toEqual([0.07, null, null])
    expect(findUnreadSubstanceMax([read, unread, withoutMax])).toEqual([unread])
  })

  it("does not report a product with several substances", () => {
    const item = makeItem([{ g_id_substance: "10550" }, { g_id_substance: "5177" }])
    expect(findUnreadSubstanceMax([item])).toEqual([])
  })
})

describe("corrections from the label", () => {
  const products = unpackCatalogue(ctgb as unknown as CtgbFile)
  const uses = new Map(products.flatMap((item) => item.uses.map((use) => [use.g_use_key, use])))

  const rows: {
    g_use_key: string
    product: string
    ctgb: object
    label: object
    crops_not_on_label?: string[]
    crops?: string[]
    part?: string
  }[] = labelCorrections.uses
  const cropNames = (use?: { g_use_crops: { name: string }[] }) =>
    use?.g_use_crops.map(({ name }) => name) ?? []

  // When this fails, Ctgb changed the use: read the label again and remove or change the correction
  it.each(rows)("$product $g_use_key $part is still needed", (row) => {
    const use = uses.get(row.g_use_key)
    expect(use).toMatchObject(row.ctgb)
    expect(Object.keys(row.ctgb).sort()).toEqual(Object.keys(row.label).sort())
    for (const [key, value] of Object.entries(row.label)) {
      expect(use![key as keyof typeof use]).not.toEqual(value)
    }
    expect(cropNames(use)).toEqual(
      expect.arrayContaining([...(row.crops_not_on_label ?? []), ...(row.crops ?? [])]),
    )
  })

  it.each(rows)("$product $g_use_key $part gets the values of the label", (row) => {
    const use = uses.get(row.g_use_key)!
    const corrected = addReferenceData(makeItem([], { uses: [use] })).uses
    const key = row.crops ? `${row.g_use_key}_${row.part}` : row.g_use_key
    const found = corrected.find((item) => item.g_use_key === key)
    if (found) expect(found).toMatchObject(row.label)
    if (row.crops) expect(new Set(cropNames(found))).toEqual(new Set(row.crops))
    const kept = corrected.flatMap(cropNames)
    for (const crop of row.crops_not_on_label ?? []) expect(kept).not.toContain(crop)
    // No other crop gets lost
    const removed = new Set(row.crops ? [] : row.crops_not_on_label)
    if (!row.crops) {
      expect(new Set(kept)).toEqual(new Set(cropNames(use).filter((name) => !removed.has(name))))
    }
  })

  it("name every use and part once", () => {
    const keys = rows.map((row) => `${row.g_use_key} ${row.part ?? ""}`)
    expect(new Set(keys).size).toBe(keys.length)
    for (const row of rows) expect(row.part === undefined).toBe(row.crops === undefined)
  })

  it("are not used when Ctgb gives another value", () => {
    const use = { ...uses.get("ctgb_31045_WG02 en WG03")!, g_use_dose_max: 2.5 }
    expect(addReferenceData(makeItem([], { uses: [use] })).uses[0].g_use_dose_max).toBe(2.5)
  })
})

describe("reference files", () => {
  it("name every substance once", () => {
    const ids = organicSubstances.substances.flatMap((row) => row.g_id_substance)
    expect(new Set(ids).size).toBe(ids.length)
    const caps = substanceCaps.substances.map((row) => row.g_id_substance)
    expect(new Set(caps).size).toBe(caps.length)
  })

  it("have valid values", () => {
    for (const row of organicSubstances.substances) {
      expect(["allowed", "not_clear"]).toContain(row.status)
      expect(row.entry === null).toBe(row.status === "not_clear")
    }
    for (const cas of prioritySubstances.substances.flatMap((row) => row.cas)) {
      expect(cas).toMatch(/^\d+-\d{2}-\d$/)
    }
  })
})
