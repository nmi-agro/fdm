import { describe, expect, it } from "vitest"
import type { CtgbItem, CtgbItemSubstance } from "./catalogues/ctgb-map"
import { mapAuthorisation } from "./catalogues/ctgb-map"
import { loadFixture } from "./catalogues/fixtures/load"
import organicSubstances from "./organic-substances.json"
import prioritySubstances from "./priority-substances.json"
import { addReferenceData } from "./reference-data"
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
    [null, false],
  ])("%s: %s", (cas, hazardous) => {
    const { substances } = addReferenceData(makeItem([{ g_substance_cas: cas }]))
    expect(substances[0].g_substance_priority_hazardous).toBe(hazardous)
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

  it("gives null for a product whose label has no such maximum", async () => {
    const { uses } = (await mapAuthorisation(loadFixture("dagonis"))).item
    const substances = [{ g_id_substance: "10550" }]
    const max = (id: string) =>
      addReferenceData(makeItem(substances, { g_id_catalogue: id, uses })).uses[0]
        .g_use_substance_max
    expect(max("ctgb_1")).toBe(0.07)
    expect(max("ctgb_25143")).toBeNull() // Acelepryn, for lawns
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
