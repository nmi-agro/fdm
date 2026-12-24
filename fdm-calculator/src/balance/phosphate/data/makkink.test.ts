import { getCultivationCatalogue } from "@nmi-agro/fdm-data"
import { describe, expect, it } from "vitest"
import { brpToMakkink, makkinkByCropRotation, makkinkFactors } from "./makkink"
import { nationalMonthlyWeather } from "./weather"

describe("Makkink crop factors", () => {
  it("has 12 monthly factors between 0 and 2 for every category", () => {
    for (const factors of Object.values(makkinkFactors)) {
      expect(factors).toHaveLength(12)
      for (const f of factors) {
        expect(f).toBeGreaterThan(0)
        expect(f).toBeLessThanOrEqual(2)
      }
    }
  })

  it("maps every BRP crop code to a known category", () => {
    for (const category of Object.values(brpToMakkink)) {
      expect(makkinkFactors).toHaveProperty([category])
    }
  })

  it("resolves every cultivation of the BRP catalogue", async () => {
    const catalogue = await getCultivationCatalogue("brp")
    for (const { b_lu_catalogue, b_lu_croprotation } of catalogue) {
      const category =
        brpToMakkink[b_lu_catalogue] ?? makkinkByCropRotation[b_lu_croprotation ?? "other"]
      expect(makkinkFactors, b_lu_catalogue).toHaveProperty([category])
    }
  })

  it("falls back per crop rotation group to the category of most BRP crops of that group", async () => {
    const catalogue = await getCultivationCatalogue("brp")
    const counts = new Map<string, Map<string, number>>()
    for (const { b_lu_catalogue, b_lu_croprotation } of catalogue) {
      const category = brpToMakkink[b_lu_catalogue]
      if (!category || !b_lu_croprotation) continue
      const perGroup = counts.get(b_lu_croprotation) ?? new Map<string, number>()
      perGroup.set(category, (perGroup.get(category) ?? 0) + 1)
      counts.set(b_lu_croprotation, perGroup)
    }
    for (const [group, perGroup] of counts) {
      const chosen = makkinkByCropRotation[group as keyof typeof makkinkByCropRotation]
      const most = Math.max(...perGroup.values())
      expect(perGroup.get(chosen), group).toBe(most)
    }
  })
})

describe("national monthly weather", () => {
  it("has 12 positive monthly values for precipitation and evapotranspiration", () => {
    expect(nationalMonthlyWeather.precipitation).toHaveLength(12)
    expect(nationalMonthlyWeather.evapotranspiration).toHaveLength(12)
    for (const v of [
      ...nationalMonthlyWeather.precipitation,
      ...nationalMonthlyWeather.evapotranspiration,
    ]) {
      expect(v).toBeGreaterThan(0)
    }
  })
})
