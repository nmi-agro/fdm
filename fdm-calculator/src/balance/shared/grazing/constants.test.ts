import { describe, expect, it } from "vitest"
import { NL_RVO_CATEGORIES } from "../../../livestock-units/nl-rvo/categories"
import {
  GRAZING_DEFAULTS_BY_YEAR,
  GRAZING_FIGURES_BY_YEAR,
  getGrazingDefaults,
  getGrazingRatesPerHour,
  grassIntakePerDay,
  hasGrazingDefaults,
  KLW_FRESH_GRASS_VEM2022_PER_KG_DM,
  PASTURE_MANURE_COEFFICIENTS,
  resolveGrazingDefaults,
} from "./constants"

const defaults2025 = GRAZING_DEFAULTS_BY_YEAR[2025]
const categories = defaults2025.categories

/** Excretion per year (kg) of a category from its rate per hour, over a whole year. */
const perYear = (category: string) => {
  const rates = getGrazingRatesPerHour(categories[category])
  return { n: (rates.nExcretionG * 8760) / 1000, p2o5: (rates.p2o5ExcretionG * 8760) / 1000 }
}

describe("GRAZING_DEFAULTS_BY_YEAR", () => {
  it("reproduces the CBS 2025 excretion on pasture of dairy cattle (table 3.3.1) from rate × hours", () => {
    const expected = {
      rvo_100: { n: 14.8, p2o5: 4.3 },
      rvo_101: { n: 3.5, p2o5: 0.8 },
      rvo_102: { n: 14.3, p2o5: 4.0 },
    }
    for (const [category, values] of Object.entries(expected)) {
      const factors = categories[category]
      const rates = getGrazingRatesPerHour(factors)
      expect((rates.nExcretionG * factors.l_excreting_hours) / 1000).toBeCloseTo(values.n, 1)
      expect((rates.p2o5ExcretionG * factors.l_excreting_hours) / 1000).toBeCloseTo(values.p2o5, 1)
    }
  })

  it("reproduces the yearly excretion of the KringloopWijzer 2026 for the other grazing animals", () => {
    // WPR-1591, table 3.1 (gross N) and table 2.6 (P₂O₅)
    expect(perYear("rvo_120")).toEqual({
      n: expect.closeTo(79.4, 6),
      p2o5: expect.closeTo(26.9, 6),
    })
    expect(perYear("rvo_550")).toEqual({ n: expect.closeTo(13.4, 6), p2o5: expect.closeTo(3.3, 6) })
    expect(perYear("rvo_600")).toEqual({ n: expect.closeTo(16, 6), p2o5: expect.closeTo(4.7, 6) })
    expect(perYear("rvo_943")).toEqual({
      n: expect.closeTo(76.4, 6),
      p2o5: expect.closeTo(28.6, 6),
    })
    expect(perYear("rvo_961")).toEqual({ n: expect.closeTo(20.9, 6), p2o5: expect.closeTo(7.3, 6) })
    expect(categories.rvo_550.l_excreting_tan_fr).toBe(0.75)
    expect(categories.rvo_122.l_excreting_tan_fr).toBe(0.56)
  })

  it("gives the grass of a full grazing day from the feed intake of the KringloopWijzer 2026", () => {
    // WPR-1591 table 2.3: kVEM2022 per year / 365 days / 943 VEM2022 per kg DM of fresh grass
    const fullDay = (category: string) => grassIntakePerDay(categories[category], 24)
    expect(KLW_FRESH_GRASS_VEM2022_PER_KG_DM).toBe(943)
    expect(fullDay("rvo_550")).toBeCloseTo(439_000 / 365 / 943, 9)
    expect(fullDay("rvo_550")).toBeCloseTo(1.275, 3)
    expect(fullDay("rvo_120")).toBeCloseTo(9.02, 2)
    expect(fullDay("rvo_943")).toBeCloseTo(8.81, 2)
    expect(fullDay("rvo_941")).toBeCloseTo(4.07, 2)
  })

  it("counts the grass intake of dairy cows as the KringloopWijzer, of the others over a full day", () => {
    for (const [category, factors] of Object.entries(categories)) {
      if (category === "rvo_100") {
        // 2 + 0.75 × (hours − 2), for at most 20 hours
        expect(grassIntakePerDay(factors, 1)).toBe(1)
        expect(grassIntakePerDay(factors, 7)).toBe(5.75)
        expect(grassIntakePerDay(factors, 16)).toBe(12.5)
        expect(grassIntakePerDay(factors, 20)).toBe(15.5)
        expect(grassIntakePerDay(factors, 24)).toBe(15.5)
      } else {
        expect(grassIntakePerDay(factors, 10)).toBeCloseTo(
          factors.l_grazing_intake_dm_max * (10 / 24),
          9,
        )
        expect(grassIntakePerDay(factors, 24)).toBeCloseTo(factors.l_grazing_intake_dm_max, 9)
      }
      expect(grassIntakePerDay(factors, -1)).toBe(0)
    }
  })

  it("keeps the CBS grass intake of young stock per grazing day", () => {
    expect(grassIntakePerDay(categories.rvo_101, 24)).toBeCloseTo(114 / 30, 9)
    expect(grassIntakePerDay(categories.rvo_102, 24)).toBeCloseTo(700 / 85, 9)
  })

  it("counts at most 20 hours a day for dairy cows and 24 hours for the other categories", () => {
    for (const [category, factors] of Object.entries(categories)) {
      expect(factors.l_grazing_hours_max).toBe(category === "rvo_100" ? 20 : 24)
    }
  })

  it("gives the hours on pasture of dairy cows from the grazing systems of CBS table 3.3.3", () => {
    // 155 days × (10 % × 16 h + 57 % × 7 h)
    expect(categories.rvo_100.l_excreting_hours).toBeCloseTo(866.45, 2)
  })

  it("gives the N and P₂O₅ content of fresh grass of the KringloopWijzer 2026", () => {
    expect(defaults2025.b_lu_n_grazed).toBeCloseTo(34.08, 2)
    expect(defaults2025.b_lu_p_grazed).toBeCloseTo(10.08, 2)
  })
})

describe("hasGrazingDefaults", () => {
  const grazingClasses = new Set(["sheep_and_goats", "equidae", "deer"])
  const rvoGrazing = Object.entries(NL_RVO_CATEGORIES)
    .filter(([, c]) => c.kind === "cattle" || grazingClasses.has(c.class))
    .map(([id]) => id)

  it("has defaults for every grazing animal of RVO except white veal calves and deer", () => {
    const without = rvoGrazing.filter((category) => !hasGrazingDefaults(category)).sort()
    expect(without).toEqual(["rvo_112", "rvo_971", "rvo_973", "rvo_974", "rvo_981", "rvo_982"])
    // Only RVO grazing animals have defaults
    expect(Object.keys(categories).every((category) => rvoGrazing.includes(category))).toBe(true)
  })

  it("has no defaults without a category or for an inherited key", () => {
    expect(hasGrazingDefaults(undefined)).toBe(false)
    expect(hasGrazingDefaults(null)).toBe(false)
    expect(hasGrazingDefaults("constructor")).toBe(false)
    expect(hasGrazingDefaults("rvo_961")).toBe(true)
  })
})

describe("PASTURE_MANURE_COEFFICIENTS", () => {
  it("uses the N working coefficient of pasture manure on the N yield (PPO 337)", () => {
    expect(PASTURE_MANURE_COEFFICIENTS.nWorkingCoefficient).toBe(0.15)
  })

  it("gives about 12 kg effective organic matter per kg N, as the KringloopWijzer (WPR-1591 table 6.22)", () => {
    expect(PASTURE_MANURE_COEFFICIENTS.organicMatterPerN).toBe(17.8)
    expect(PASTURE_MANURE_COEFFICIENTS.humificationCoefficient).toBe(0.7)
    expect(
      PASTURE_MANURE_COEFFICIENTS.organicMatterPerN *
        PASTURE_MANURE_COEFFICIENTS.humificationCoefficient,
    ).toBeCloseTo(12, 0)
  })
})

describe("resolveGrazingDefaults", () => {
  it("keeps the values of the year before that a new year does not list", () => {
    const resolved = resolveGrazingDefaults({
      ...GRAZING_FIGURES_BY_YEAR,
      2026: { categories: { rvo_100: { l_excreting_n: 15 } }, l_grazing_ef_nh3: 0.035 },
    })
    expect(resolved[2026].categories.rvo_100.l_excreting_n).toBe(15)
    expect(resolved[2026].categories.rvo_100.l_grazing_intake_dm).toBe(0.75)
    expect(resolved[2026].categories.rvo_550).toEqual(resolved[2025].categories.rvo_550)
    expect(resolved[2026].b_lu_n_grazed).toBe(resolved[2025].b_lu_n_grazed)
    expect(resolved[2026].l_grazing_ef_nh3).toBe(0.035)
    expect(resolved[2025].categories.rvo_100.l_excreting_n).toBe(14.8)
  })

  it("throws when the first year misses a value", () => {
    const first = GRAZING_FIGURES_BY_YEAR[2025]
    expect(() => resolveGrazingDefaults({ 2025: { l_grazing_ef_nh3: 0.04 } })).toThrow(
      /list no categories/,
    )
    expect(() =>
      resolveGrazingDefaults({
        2025: {
          ...first,
          categories: { ...first.categories, rvo_550: { l_excreting_tan_fr: 0.75 } },
        },
      }),
    ).toThrow(/miss factors of rvo_550/)
    expect(() => resolveGrazingDefaults({ 2025: { ...first, b_lu_n_grazed: undefined } })).toThrow(
      /content of fresh grass/,
    )
  })

  it("throws when a later year adds a category", () => {
    expect(() =>
      resolveGrazingDefaults({
        ...GRAZING_FIGURES_BY_YEAR,
        2026: { categories: { rvo_112: { l_excreting_n: 1 } } },
      }),
    ).toThrow(/add the category rvo_112/)
  })
})

describe("getGrazingDefaults", () => {
  it("uses the most recent year that is not after the year of the balance", () => {
    expect(getGrazingDefaults(2025).year).toBe(2025)
    expect(getGrazingDefaults(2027).year).toBe(2025)
  })

  it("uses the oldest defaults for earlier years", () => {
    expect(getGrazingDefaults(2010).year).toBe(2025)
  })
})
