import { describe, expect, it } from "vitest"
import type { CtgbItem } from "./ctgb-map"
import { assertNoLargeDecrease, describeChanges } from "./ctgb-changes"
import { mapAuthorisation } from "./ctgb-map"
import { loadFixture } from "./fixtures/load"

const { item: dagonis } = await mapAuthorisation(loadFixture("dagonis"))
const name = `Dagonis (${dagonis.g_auth_number})`
const other: CtgbItem = { ...dagonis, g_id_catalogue: "ctgb_x", g_name: "X", g_auth_number: null }
const [firstUse, ...otherUses] = dagonis.uses

describe("describeChanges", () => {
  it("gives nothing when nothing changed", () => {
    expect(describeChanges([dagonis], [structuredClone(dagonis)])).toEqual([])
  })

  it("lists new and removed products", () => {
    expect(describeChanges([dagonis], [other])).toEqual([
      "New products (1): X",
      `Products that left the catalogue (1): ${name}`,
    ])
  })

  it("lists another end date, also when only the use-up period changed", () => {
    const expiry = { ...dagonis, g_auth_expiry: null }
    expect(describeChanges([dagonis], [expiry])).toEqual([
      `Other end date (1): ${name}: ${dagonis.g_auth_expiry} -> no end date`,
    ])
    const useUp = { ...dagonis, g_auth_use_up_end: "2040-01-01" }
    expect(describeChanges([dagonis], [useUp])[0]).toContain("-> 2040-01-01")
  })

  it("lists other product data", () => {
    const changed = { ...dagonis, g_label_url: "https://example.com/label.pdf" }
    expect(describeChanges([dagonis], [changed])).toEqual([`Other product data (1): ${name}`])
  })

  it("counts new, removed and changed uses", () => {
    const uses = [{ ...firstUse, g_use_dose_max: 99 }, ...otherUses.slice(1)]
    const changed = { ...dagonis, uses: [...uses, { ...firstUse, g_use_key: "new" }] }
    expect(describeChanges([dagonis], [changed])).toEqual([
      `Other uses (1): ${name}: 1 new, 1 removed, 1 changed`,
    ])
  })

  it("does not list a new label with the same uses", () => {
    const uses = dagonis.uses.map((use) => ({ ...use, g_use_valid_from: "2040-01-01" }))
    expect(describeChanges([dagonis], [{ ...dagonis, uses }])).toEqual([])
  })

  it("lists substances that are new in the catalogue", () => {
    const substance = { ...dagonis.substances[0], g_id_substance: "0", g_substance_name: "nieuw" }
    const added = { ...other, substances: [substance] }
    expect(describeChanges([dagonis], [dagonis, added])).toContain(
      "New substances, check organic-substances.json (1): nieuw (0)",
    )
  })
})

describe("assertNoLargeDecrease", () => {
  const list = (length: number) => Array.from({ length }, () => dagonis)

  it("allows 10% fewer products, but not more", () => {
    expect(() => assertNoLargeDecrease(list(100), list(90))).not.toThrow()
    expect(() => assertNoLargeDecrease(list(100), list(89))).toThrow("Only 89 products")
  })
})
