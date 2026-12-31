import { afterEach, describe, expect, it, vi } from "vitest"
import type { CtgbItem } from "./catalogues/ctgb-map"
import type { CatalogueCropProtectionName } from "./cropprotection.types"
import { getCropProtectionCatalogue, getCropProtectionCatalogueDate } from "."
import { packCatalogue } from "./catalogues/ctgb-file"
import { mapAuthorisation } from "./catalogues/ctgb-map"
import { loadFixture } from "./catalogues/fixtures/load"

const { item: dagonis } = await mapAuthorisation(loadFixture("dagonis"))

/** Reads the catalogue as if the stored file has only this product. */
async function readItem(item: CtgbItem) {
  const file = await packCatalogue([item], "2026-12-24")
  vi.resetModules()
  vi.doMock("./catalogues/ctgb.json", () => ({ default: file }))
  const module = await import(".")
  return (await module.getCropProtectionCatalogue("ctgb"))[0]
}

afterEach(() => {
  vi.doUnmock("./catalogues/ctgb.json")
  vi.resetModules()
})

describe("the stored Ctgb catalogue", () => {
  it("has unique products and uses, each with a hash", async () => {
    const products = await getCropProtectionCatalogue("ctgb")
    const uses = products.flatMap((product) => product.uses)
    expect(products.length).toBeGreaterThan(800)
    expect(new Set(products.map((product) => product.g_id_catalogue)).size).toBe(products.length)
    expect(new Set(uses.map((use) => use.g_use_key)).size).toBe(uses.length)
    for (const { hash } of [...products, ...uses]) expect(hash).toMatch(/^[0-9a-f]{8}$/)
  })

  it("has at least one substance, use and crop for every product", async () => {
    for (const { g_name, substances, uses } of await getCropProtectionCatalogue("ctgb")) {
      expect(substances.length, g_name).toBeGreaterThan(0)
      expect(uses.length, g_name).toBeGreaterThan(0)
      expect(uses.filter((use) => !use.g_use_crops.length)).toEqual([])
    }
  })

  it("gives the date of the download", async () => {
    expect(await getCropProtectionCatalogueDate("ctgb")).toMatch(/^20\d\d-\d\d-\d\d$/)
  })

  it("throws for an unknown catalogue", async () => {
    const name = "other" as CatalogueCropProtectionName
    await expect(getCropProtectionCatalogue(name)).rejects.toThrow("other is not recognized")
    await expect(getCropProtectionCatalogueDate(name)).rejects.toThrow("other is not recognized")
  })
})

describe("the hashes", () => {
  it("are the same for the same content", async () => {
    const first = await readItem(dagonis)
    const second = await readItem(structuredClone(dagonis))
    expect(first.g_organic).toBe(false)
    expect(second).toEqual(first)
  })

  it("change only for the use that changed", async () => {
    const before = await readItem(dagonis)
    const [firstUse, ...otherUses] = dagonis.uses
    const uses = [{ ...firstUse, g_use_dose_max: 99 }, ...otherUses]
    const after = await readItem({ ...dagonis, uses })
    expect(after.uses[0].hash).not.toBe(before.uses[0].hash)
    expect(after.uses.slice(1)).toEqual(before.uses.slice(1))
    expect(after.hash).toBe(before.hash)
  })

  it("change only for the product when its data or a substance changed", async () => {
    const before = await readItem(dagonis)
    const [substance, ...others] = dagonis.substances
    for (const change of [
      { g_auth_use_up_end: "2040-01-01" },
      { substances: [{ ...substance, g_substance_content: 99 }, ...others] },
    ]) {
      const after = await readItem({ ...dagonis, ...change })
      expect(after.hash).not.toBe(before.hash)
      expect(after.uses).toEqual(before.uses)
    }
  })

  it("do not change with a new label that has the same uses", async () => {
    const before = await readItem(dagonis)
    const uses = dagonis.uses.map((use) => ({ ...use, g_use_valid_from: "2040-01-01" }))
    const after = await readItem({ ...dagonis, uses })
    expect(after.uses.map(({ hash }) => hash)).toEqual(before.uses.map(({ hash }) => hash))
  })
})
