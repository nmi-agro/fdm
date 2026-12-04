import { describe, expect, it } from "vitest"
import {
  GRAZING_ANIMAL_GROUP_BY_CATEGORY,
  GRAZING_DEFAULTS_BY_YEAR,
  getGrazingDefaults,
  getGrazingRatesPerHour,
  NH3_NATIONAL_SOIL_WEIGHTING,
} from "./constants"

const defaults2025 = GRAZING_DEFAULTS_BY_YEAR[2025]

describe("GRAZING_DEFAULTS_BY_YEAR", () => {
  it("reproduces the CBS 2025 excretion on pasture per animal (table 3.3.1) from rate × hours", () => {
    const expected = {
      dairy_cow: { n: 14.8, p2o5: 4.3 },
      young_stock_lt1: { n: 3.5, p2o5: 0.8 },
      young_stock_ge1: { n: 14.3, p2o5: 4.0 },
      suckler_cow: { n: 48.1, p2o5: 14.7 },
      sheep: { n: 12.7, p2o5: 3.9 },
      horse: { n: 35.7, p2o5: 13.1 },
      pony: { n: 19.5, p2o5: 6.9 },
    }
    for (const [group, values] of Object.entries(expected)) {
      const factors = defaults2025.groups[group as keyof typeof expected]
      const rates = getGrazingRatesPerHour(factors)
      expect((rates.nExcretionG * factors.hoursOnPasture) / 1000).toBeCloseTo(values.n, 1)
      expect((rates.p2o5ExcretionG * factors.hoursOnPasture) / 1000).toBeCloseTo(values.p2o5, 1)
    }
  })

  it("gives the published grass intake per hour on pasture", () => {
    const intake = (group: keyof typeof defaults2025.groups) =>
      getGrazingRatesPerHour(defaults2025.groups[group]).grassIntakeKgDm
    expect(intake("dairy_cow")).toBeCloseTo(0.75, 2)
    expect(intake("young_stock_lt1")).toBeCloseTo(0.16, 2)
    expect(intake("young_stock_ge1")).toBeCloseTo(0.34, 2)
    expect(intake("suckler_cow")).toBeCloseTo(0.41, 2)
    expect(intake("sheep")).toBeCloseTo(0.069, 3)
    expect(intake("horse")).toBeCloseTo(0.25, 2)
    expect(intake("pony")).toBeCloseTo(0.105, 3)
  })

  it("matches the national grass intake of CBS 2025 within 10 % (tables 3.1.4 and 5.3.1)", () => {
    const groups = defaults2025.groups
    const perYear = (group: keyof typeof groups, hours: number) =>
      getGrazingRatesPerHour(groups[group]).grassIntakeKgDm * hours
    // Animal numbers (thousands) from CBS 2025 table 5.3.1; hours from the WUM assumptions
    const cattleAndSheep =
      1526 * perYear("dairy_cow", groups.dairy_cow.hoursOnPasture) +
      451 * perYear("young_stock_lt1", groups.young_stock_lt1.hoursOnPasture) +
      524 * perYear("young_stock_ge1", groups.young_stock_ge1.hoursOnPasture) +
      49 * perYear("suckler_cow", groups.suckler_cow.hoursOnPasture) +
      447 * perYear("sheep", groups.sheep.hoursOnPasture)
    const horsesAndPonies =
      65 * perYear("horse", groups.horse.hoursOnPasture) +
      38 * perYear("pony", groups.pony.hoursOnPasture)
    // CBS 2025 table 3.1.4: 1.721 and 91 million kg DM fresh grass
    expect(Math.abs(cattleAndSheep / 1000 / 1721 - 1)).toBeLessThan(0.1)
    expect(Math.abs(horsesAndPonies / 1000 / 91 - 1)).toBeLessThan(0.1)
  })

  it("has no defaults for meat lambs, rearing sheep, goats and bulls", () => {
    for (const category of ["rvo_551", "rvo_552", "rvo_600", "rvo_104", "rvo_122"]) {
      expect(GRAZING_ANIMAL_GROUP_BY_CATEGORY[category]).toBeUndefined()
    }
    expect(GRAZING_ANIMAL_GROUP_BY_CATEGORY.rvo_961).toBe("pony")
  })

  it("weights the national soil mix of NEMA to 1,51", () => {
    expect(NH3_NATIONAL_SOIL_WEIGHTING).toBeCloseTo(1.51, 2)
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
