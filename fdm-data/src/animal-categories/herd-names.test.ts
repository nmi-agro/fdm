import { describe, expect, it } from "vitest"
import { getAnimalCategoriesCatalogue } from "."
import { getDefaultHerdName } from "./herd-names"

describe("getDefaultHerdName", () => {
  it("gives the short name of a category", () => {
    expect(getDefaultHerdName("rvo_100", "100 - Melk- en kalfkoeien")).toBe("Melkkoeien")
    expect(getDefaultHerdName("rvo_550")).toBe("Schapen")
  })

  it("drops the code of a category without a short name", () => {
    expect(getDefaultHerdName("rvo_411", "411 - Vleesvarkens")).toBe("Vleesvarkens")
  })

  it("falls back to Koppel without a label", () => {
    expect(getDefaultHerdName("unknown")).toBe("Koppel")
    expect(getDefaultHerdName("unknown", "")).toBe("Koppel")
  })

  it("gives every grazing category a short name", async () => {
    const catalogue = await getAnimalCategoriesCatalogue("rvo")
    const grazing = new Set(["cattle", "sheep", "goat", "horse", "pony"])
    for (const category of catalogue) {
      if (!grazing.has(category.l_specie)) continue
      const name = getDefaultHerdName(category.l_id_category, category.l_category)
      expect(name.length, category.l_id_category).toBeLessThanOrEqual(30)
      expect(name, category.l_id_category).not.toMatch(/^\d/)
    }
  })
})
