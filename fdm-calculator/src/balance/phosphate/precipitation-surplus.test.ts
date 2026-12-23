import { describe, expect, it } from "vitest"
import type { PrecipitationSurplusYear } from "./precipitation-surplus"
import { calculatePrecipitationSurplus } from "./precipitation-surplus"

// Expected values: `calc_psp` of the Open Bodem Index Calculator 4.4.2 with its default green-manure
// months (October–March), for one year each.
const year = (
  b_lu_catalogue: string,
  b_lu_croprotation: PrecipitationSurplusYear["b_lu_croprotation"],
  m_green = false,
): PrecipitationSurplusYear => ({ b_lu_catalogue, b_lu_croprotation, m_green })

describe("calculatePrecipitationSurplus", () => {
  it.each([
    ["grassland", "nl_265", "grass", 209.475],
    ["silage maize", "nl_259", "maize", 375.464],
    ["seed potatoes", "nl_2014", "potato", 430.452],
    ["winter wheat", "nl_233", "cereal", 417.695],
  ] as const)("%s (%s) gives the surplus of OBIC calc_psp", (_, code, rotation, expected) => {
    expect(calculatePrecipitationSurplus([year(code, rotation)]).toNumber()).toBeCloseTo(
      expected,
      3,
    )
  })

  it.each([
    ["silage maize", "nl_259", "maize", 336.577],
    ["winter wheat", "nl_233", "cereal", 400.749],
  ] as const)(
    "%s followed by a green manure gives the surplus of OBIC calc_psp",
    (_, code, rotation, expected) => {
      expect(calculatePrecipitationSurplus([year(code, rotation, true)]).toNumber()).toBeCloseTo(
        expected,
        3,
      )
    },
  )

  it("does not lower a crop factor above 0.6 in green-manure months", () => {
    // Grass has factors of 0.8 or more from October to March, so a green manure changes nothing
    expect(calculatePrecipitationSurplus([year("nl_265", "grass", true)]).toNumber()).toBeCloseTo(
      209.475,
      3,
    )
  })

  it("averages the surplus over the years of the rotation", () => {
    const rotation = [
      year("nl_265", "grass"),
      year("nl_265", "grass"),
      year("nl_265", "grass"),
      year("nl_259", "maize"),
      year("nl_259", "maize"),
    ]
    // (3 × 209.475 + 2 × 375.464) / 5
    expect(calculatePrecipitationSurplus(rotation).toNumber()).toBeCloseTo(275.8706, 4)
  })

  it("falls back to the crop rotation group for a code without a Makkink category", () => {
    expect(calculatePrecipitationSurplus([year("unknown", "maize")]).toNumber()).toBeCloseTo(
      375.464,
      3,
    )
  })

  it("falls back to the category for other crops without a crop rotation group", () => {
    // `overig`, as OBIC calc_psp gives for nl_172 (tuinbouwzaden)
    expect(calculatePrecipitationSurplus([year("unknown", null)]).toNumber()).toBeCloseTo(
      279.155,
      3,
    )
  })

  it("returns 0 for an empty rotation", () => {
    expect(calculatePrecipitationSurplus([]).toNumber()).toBe(0)
  })
})
