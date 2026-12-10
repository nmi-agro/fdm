import { getFertilizersCatalogue } from "@nmi-agro/fdm-data"
import { describe, expect, it } from "vitest"
import { NL_RVO_CATEGORIES } from "../../../livestock-units/nl-rvo/categories"
import {
  GRAZING_ANIMAL_GROUP_BY_CATEGORY,
  GRAZING_DEFAULTS_BY_YEAR,
  GRAZING_FIGURES_BY_YEAR,
  GRAZING_MANURE_COEFFICIENTS_BY_GROUP,
  getGrassIntakePerHour,
  getGrazingDefaults,
  getGrazingRatesPerHour,
  grassIntakePerDay,
  resolveGrazingDefaults,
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

  it("gives the grass intake per hour on pasture: 0.75 kg DM for cows, else the published intake", () => {
    const intake = (group: keyof typeof defaults2025.groups) =>
      getGrazingRatesPerHour(defaults2025.groups[group]).grassIntakeKgDm
    expect(intake("dairy_cow")).toBe(0.75)
    expect(intake("young_stock_lt1")).toBeCloseTo(0.16, 2)
    expect(intake("young_stock_ge1")).toBeCloseTo(0.34, 2)
    expect(intake("suckler_cow")).toBe(0.75)
    expect(intake("sheep")).toBeCloseTo(0.069, 3)
    expect(intake("horse")).toBeCloseTo(0.25, 2)
    expect(intake("pony")).toBeCloseTo(0.105, 3)
  })

  it("counts the grass intake of cows as the KringloopWijzer, of the others over a full day", () => {
    for (const [group, factors] of Object.entries(defaults2025.groups)) {
      if (group === "dairy_cow" || group === "suckler_cow") {
        // 2 + 0.75 × (hours − 2), for at most 20 hours
        expect(grassIntakePerDay(factors, 1)).toBe(1)
        expect(grassIntakePerDay(factors, 7)).toBe(5.75)
        expect(grassIntakePerDay(factors, 16)).toBe(12.5)
        expect(grassIntakePerDay(factors, 20)).toBe(15.5)
        expect(grassIntakePerDay(factors, 24)).toBe(15.5)
      } else {
        expect(grassIntakePerDay(factors, 10)).toBeCloseTo(factors.grassIntakeKgDmPerHour * 10, 9)
        expect(grassIntakePerDay(factors, 24)).toBeCloseTo(factors.grassIntakeMaxKgDmPerDay, 9)
      }
      expect(grassIntakePerDay(factors, -1)).toBe(0)
    }
  })

  it("matches the national grass intake of CBS 2025 within 10 % (tables 3.1.4 and 5.3.1)", () => {
    const groups = defaults2025.groups
    const perYear = (group: keyof typeof groups, days: number, hoursPerDay: number) =>
      days * grassIntakePerDay(groups[group], hoursPerDay)
    // Animal numbers (thousands) from CBS 2025 table 5.3.1; days and hours from the WUM assumptions:
    // dairy cows 155 days, 10 % day and night (16 h) and 57 % limited grazing (7 h)
    const cattleAndSheep =
      1526 * (0.1 * perYear("dairy_cow", 155, 16) + 0.57 * perYear("dairy_cow", 155, 7)) +
      451 * perYear("young_stock_lt1", 30, 24) +
      524 * perYear("young_stock_ge1", 70, 24) +
      49 * perYear("suckler_cow", 200, 24) +
      447 * perYear("sheep", 330, 24)
    const horsesAndPonies =
      65 * perYear("horse", 0.5 * 365, 24) + 38 * perYear("pony", 0.6 * 365, 24)
    // CBS 2025 table 3.1.4: 1.721 and 91 million kg DM fresh grass
    expect(Math.abs(cattleAndSheep / 1000 / 1721 - 1)).toBeLessThan(0.1)
    expect(Math.abs(horsesAndPonies / 1000 / 91 - 1)).toBeLessThan(0.1)
  })

  it("counts at most 16 hours a day for dairy cows and 24 hours for the other groups", () => {
    for (const [group, factors] of Object.entries(defaults2025.groups)) {
      expect(factors.maxHoursPerDay).toBe(group === "dairy_cow" ? 16 : 24)
    }
  })

  it("gives the hours on pasture of dairy cows from the grazing systems of CBS table 3.3.3", () => {
    // 155 days × (10 % × 16 h + 57 % × 7 h)
    expect(defaults2025.groups.dairy_cow.hoursOnPasture).toBeCloseTo(866.45, 2)
  })
})

describe("GRAZING_ANIMAL_GROUP_BY_CATEGORY", () => {
  const grazingClasses = new Set(["sheep_and_goats", "equidae", "deer"])

  it("lists the same grazing animals as the RVO categories of the livestock units", () => {
    const rvoGrazing = Object.entries(NL_RVO_CATEGORIES)
      .filter(([, c]) => c.kind === "cattle" || grazingClasses.has(c.class))
      .map(([id]) => id)
      .sort()
    expect(Object.keys(GRAZING_ANIMAL_GROUP_BY_CATEGORY).sort()).toEqual(rvoGrazing)
  })

  it("has no defaults for meat lambs, rearing sheep, goats, bulls, veal calves and deer", () => {
    for (const category of ["rvo_551", "rvo_552", "rvo_600", "rvo_104", "rvo_122", "rvo_112"]) {
      expect(GRAZING_ANIMAL_GROUP_BY_CATEGORY[category]).toBeNull()
    }
    expect(GRAZING_ANIMAL_GROUP_BY_CATEGORY.rvo_971).toBeNull()
    expect(GRAZING_ANIMAL_GROUP_BY_CATEGORY.rvo_961).toBe("pony")
  })
})

describe("GRAZING_MANURE_COEFFICIENTS_BY_GROUP", () => {
  it("uses the N working coefficient of the BAAT product of each group, as for applied manure", async () => {
    const catalogue = await getFertilizersCatalogue("baat")
    for (const coefficients of Object.values(GRAZING_MANURE_COEFFICIENTS_BY_GROUP)) {
      const product = catalogue.find((p) => p.p_id_catalogue === coefficients.p_id_catalogue)
      expect(product?.p_n_wc).toBe(coefficients.nWorkingCoefficient)
    }
  })

  it("uses the humification coefficient of the catalogue for sheep and horses, of feces for cattle", async () => {
    const catalogue = await getFertilizersCatalogue("baat")
    const hc = (id: string) => catalogue.find((p) => p.p_id_catalogue === id)?.p_hc
    expect(GRAZING_MANURE_COEFFICIENTS_BY_GROUP.sheep.humificationCoefficient).toBe(hc("BAAT053"))
    expect(GRAZING_MANURE_COEFFICIENTS_BY_GROUP.horse.humificationCoefficient).toBe(hc("BAAT045"))
    expect(GRAZING_MANURE_COEFFICIENTS_BY_GROUP.pony.humificationCoefficient).toBe(hc("BAAT045"))
    // Cattle: fresh feces (WPR-OT 1044 table 22), not the slurry value of the catalogue
    expect(GRAZING_MANURE_COEFFICIENTS_BY_GROUP.dairy_cow.humificationCoefficient).toBe(0.45)
  })
})

describe("resolveGrazingDefaults", () => {
  it("keeps the values of the year before that a new year does not list", () => {
    const resolved = resolveGrazingDefaults({
      ...GRAZING_FIGURES_BY_YEAR,
      2026: { groups: { dairy_cow: { nOnPastureKg: 15 } }, efNh3National: 0.035 },
    })
    expect(resolved[2026].groups.dairy_cow.nOnPastureKg).toBe(15)
    expect(resolved[2026].groups.dairy_cow.grassIntakeKgDmPerHour).toBe(0.75)
    expect(resolved[2026].groups.sheep).toEqual(resolved[2025].groups.sheep)
    expect(resolved[2026].efNh3National).toBe(0.035)
    expect(resolved[2025].groups.dairy_cow.nOnPastureKg).toBe(14.8)
  })

  it("throws when the first year misses a value", () => {
    expect(() => resolveGrazingDefaults({ 2025: { efNh3National: 0.04 } })).toThrow(
      /miss factors of dairy_cow/,
    )
  })
})

describe("getGrassIntakePerHour", () => {
  it("gives the grass intake per hour of the defaults of the year", () => {
    expect(getGrassIntakePerHour(2025)).toBe(0.75)
    expect(getGrassIntakePerHour(2025, "sheep")).toBeCloseTo(550 / (330 * 24), 6)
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
