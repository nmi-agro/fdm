import { getAnimalCategoriesCatalogue } from "@nmi-agro/fdm-data"
import { describe, expect, it } from "vitest"
import { NL_RVO_CATEGORIES } from "./categories"
import { nlRvoMethod } from "./index"

const factor = (l_id_category: string, birthDay: string | null = null, day: string | null = null) =>
  nlRvoMethod.getFactor(l_id_category, birthDay, day).factor

describe("nlRvoMethod", () => {
  it("covers every category of the RVO catalogue, or counts it 0 on purpose", async () => {
    const catalogue = await getAnimalCategoriesCatalogue("rvo")
    const withoutFactor = catalogue
      .map((category) => category.l_id_category)
      .filter((id) => !NL_RVO_CATEGORIES[id])
    // Mink, meat rabbits and small rodents are in none of the sources
    expect(withoutFactor.sort()).toEqual(["rvo_15", "rvo_751", "rvo_901"])
    for (const id of Object.keys(NL_RVO_CATEGORIES)) {
      expect(catalogue.some((category) => category.l_id_category === id)).toBe(true)
    }
  })

  it("has the factors of RVO's table for categories with one class", () => {
    expect(factor("rvo_550")).toBe(0.15) // sheep
    expect(factor("rvo_600")).toBe(0.15) // goats
    expect(factor("rvo_943")).toBe(1) // horses
    expect(factor("rvo_941")).toBe(1) // ponies
    expect(factor("rvo_961")).toBe(1) // donkeys
    expect(factor("rvo_400")).toBe(0.5) // breeding sows
    expect(factor("rvo_404")).toBe(0.3) // gilts: not breeding sows yet
    expect(factor("rvo_407")).toBe(0.3) // weaned piglets
    expect(factor("rvo_301")).toBe(0.014) // laying hens
    expect(factor("rvo_300")).toBe(0.03) // pullets: not laying hens yet
    expect(factor("rvo_312")).toBe(0.03) // broilers
    expect(factor("rvo_25")).toBe(0.03) // ostriches
    expect(factor("rvo_900")).toBe(0.02) // rabbit does
  })

  it("takes deer from the Sem and counts categories without a source as 0", () => {
    expect(nlRvoMethod.getFactor("rvo_971", null, null)).toEqual({
      factor: 0.15,
      source: "sem",
      class: "deer",
    })
    expect(nlRvoMethod.getFactor("rvo_901", null, null)).toEqual({
      factor: 0,
      source: null,
      class: null,
    })
    expect(factor("unknown")).toBe(0)
  })

  it("classes cattle by age on the day", () => {
    const born = "2024-03-15"
    expect(factor("rvo_101", born, "2024-09-14")).toBe(0.4) // the day before 6 months
    expect(factor("rvo_101", born, "2024-09-15")).toBe(0.6) // 6 months
    expect(factor("rvo_102", born, "2026-03-14")).toBe(0.6) // the day before the 2nd birthday
    expect(factor("rvo_102", born, "2026-03-15")).toBe(1) // 2nd birthday
    // A young cow that calved before her 2nd birthday follows her age, not the category
    expect(factor("rvo_100", born, "2026-02-01")).toBe(0.6)
    // Water buffalo follow the cattle classes
    expect(factor("rvo_992", born, "2024-05-01")).toBe(0.4)
    expect(nlRvoMethod.getFactorChangeDays("rvo_101", born)).toEqual(["2024-09-15", "2026-03-15"])
    expect(nlRvoMethod.getFactorChangeDays("rvo_550", born)).toEqual([])
    expect(nlRvoMethod.getFactorChangeDays("rvo_101", null)).toEqual([])
  })

  it("uses the time-weighted category value for cattle of unknown age", () => {
    expect(nlRvoMethod.getFactor("rvo_101", null, "2025-06-01")).toEqual({
      factor: 0.5,
      source: "rvo",
      class: null,
    })
    expect(factor("rvo_100")).toBe(1)
    expect(factor("rvo_102")).toBe(0.6)
    expect(factor("rvo_104")).toBe(1)
    // Veal calves: weighted over their span, so the categories that stay under 6 months count less
    expect(factor("rvo_112")).toBe(0.45)
    expect(factor("rvo_115")).toBe(0.4)
    expect(factor("rvo_116")).toBe(0.48)
    expect(factor("rvo_117")).toBe(0.45)
    expect(factor("rvo_120")).toBe(1)
    expect(factor("rvo_122")).toBe(0.6)
    expect(factor("rvo_992")).toBe(0.55)
    // With a birth date but no day, the category value applies too
    expect(factor("rvo_101", "2024-03-15", null)).toBe(0.5)
  })
})
