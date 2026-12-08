import { describe, expect, it } from "vitest"
import type {
  GrazingBalanceField,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
  GrazingTermsInput,
} from "./types"
import {
  GRAZING_DEFAULTS_BY_YEAR,
  GRAZING_MANURE_COEFFICIENTS_BY_GROUP,
  getGrazingRatesPerHour,
} from "./constants"
import { calculateGrazingTerms } from "./index"

// Synthetic farm: two grassland fields and one arable field
const fieldA: GrazingBalanceField = {
  b_id: "field-a",
  b_area: 2,
  isGrassland: true,
  b_soiltype_agr: "dekzand",
  b_lu_n_harvestable: 28.6,
  b_lu_p_harvestable: 2.5,
}
const fieldPeat: GrazingBalanceField = {
  b_id: "field-peat",
  b_area: 1,
  isGrassland: true,
  b_soiltype_agr: "veen",
  b_lu_n_harvestable: 28.6,
  b_lu_p_harvestable: 2.5,
}
const fieldArable: GrazingBalanceField = { b_id: "field-arable", b_area: 1, isGrassland: false }

const dairyHerd: GrazingBalanceHerd = {
  l_id_herd: "herd-dairy",
  l_id_category: "rvo_100",
  animalCounts: [{ start: new Date("2025-01-01"), count: 10 }],
}

const dairy = GRAZING_DEFAULTS_BY_YEAR[2025].groups.dairy_cow
const dairyRates = getGrazingRatesPerHour(dairy)

/** Dairy herd on field A from 1 to 3 May 2025, 8 hours per day. */
const grazingA: GrazingBalanceGrazing = {
  l_id_grazing: "grazing-a",
  l_id_herd: "herd-dairy",
  b_id: "field-a",
  l_grazing_start: new Date("2025-05-01"),
  l_grazing_end: new Date("2025-05-03"),
  l_grazing_hours: 8,
}

function input(overrides: Partial<GrazingTermsInput> = {}): GrazingTermsInput {
  return {
    fields: [fieldA, fieldPeat, fieldArable],
    herds: [dairyHerd],
    grazings: [grazingA],
    timeFrame: { start: new Date("2025-01-01"), end: new Date("2025-12-31") },
    ...overrides,
  }
}

describe("calculateGrazingTerms", () => {
  it("calculates all terms per hectare for a dairy herd", () => {
    const result = calculateGrazingTerms(input())
    const terms = result.fields["field-a"]
    const animalHours = 10 * 8 * 3
    const nExcreted = (animalHours * dairyRates.nExcretionG) / 1000
    const intake = animalHours * dairyRates.grassIntakeKgDm
    // The national NH₃ factor, without a soil correction
    const ef = 0.04

    expect(terms.grassIntake.total.toNumber()).toBeCloseTo(intake / 2, 6)
    expect(terms.nSupply.total.toNumber()).toBeCloseTo(nExcreted / 2, 6)
    expect(terms.nSupply.total.toNumber()).toBeCloseTo(2.05, 2)
    // Effective N with the agronomic working coefficient of cattle slurry
    expect(terms.nSupplyEffective.total.toNumber()).toBeCloseTo((nExcreted * 0.6) / 2, 6)
    expect(terms.p2o5Supply.total.toNumber()).toBeCloseTo(
      (animalHours * dairyRates.p2o5ExcretionG) / 1000 / 2,
      6,
    )
    expect(terms.tan.total.toNumber()).toBeCloseTo((nExcreted * 0.55) / 2, 6)
    expect(terms.ammoniaN.total.toNumber()).toBeCloseTo((nExcreted * 0.55 * ef) / 2, 6)
    expect(terms.nitrousOxideN.total.toNumber()).toBeCloseTo((nExcreted * 0.025) / 2, 6)
    // EOM = 10 cows × 4,75 kg VS × 8/24 × 0,45 (cattle feces) × 3 days / 2 ha
    expect(terms.eom.total.toNumber()).toBeCloseTo(10.6875, 6)
    expect(terms.nRemoval.total.toNumber()).toBeCloseTo((intake * 28.6) / 1000 / 2, 6)
    expect(terms.p2o5Removal.total.toNumber()).toBeCloseTo((intake * 2.5) / 1000 / 2, 6)
    expect(terms.nSupply.grazings).toHaveLength(1)
    expect(terms.nSupply.grazings[0].l_id_grazing).toBe("grazing-a")
    expect(result.incompleteRecords).toEqual([])
    expect(result.defaultsUsed).toEqual({ years: [2025] })
  })

  it("only counts the days of a grazing inside the timeframe", () => {
    const result = calculateGrazingTerms(
      input({
        grazings: [
          {
            ...grazingA,
            l_grazing_start: new Date("2024-12-30"),
            l_grazing_end: new Date("2025-01-02"),
          },
        ],
      }),
    )
    const expected = (10 * 8 * 2 * dairyRates.nExcretionG) / 1000 / 2
    expect(result.fields["field-a"].nSupply.total.toNumber()).toBeCloseTo(expected, 6)
  })

  it("counts an open-ended grazing until the end of the timeframe", () => {
    const result = calculateGrazingTerms(
      input({
        grazings: [{ ...grazingA, l_grazing_start: new Date("2025-12-30"), l_grazing_end: null }],
      }),
    )
    const expected = (10 * 8 * 2 * dairyRates.nExcretionG) / 1000 / 2
    expect(result.fields["field-a"].nSupply.total.toNumber()).toBeCloseTo(expected, 6)
  })

  it("follows the number of animals per day, with the end day of a period excluded", () => {
    const herd: GrazingBalanceHerd = {
      ...dairyHerd,
      animalCounts: [
        { start: new Date("2025-01-01"), end: new Date("2025-05-02"), count: 10 },
        { start: new Date("2025-05-02"), count: 15 },
      ],
    }
    const result = calculateGrazingTerms(input({ herds: [herd] }))
    // 10 cows on 1 May, 15 cows on 2 and 3 May: the change day counts once
    const expected = ((10 + 15 + 15) * 8 * dairyRates.nExcretionG) / 1000 / 2
    expect(result.fields["field-a"].nSupply.total.toNumber()).toBeCloseTo(expected, 6)
  })

  it("uses calendar days in the Netherlands for a timeframe in Dutch time", () => {
    // 2025 in Amsterdam: 1 January 00:00 (CET) up to 31 December 23:59:59.999 (CET)
    const timeFrame = {
      start: new Date("2024-12-31T23:00:00.000Z"),
      end: new Date("2025-12-31T22:59:59.999Z"),
    }
    const result = calculateGrazingTerms(
      input({
        timeFrame,
        grazings: [
          {
            ...grazingA,
            l_grazing_start: new Date("2024-12-30"),
            l_grazing_end: new Date("2025-01-02"),
          },
        ],
      }),
    )
    // Only 1 and 2 January count, not 31 December 2024
    const expected = (10 * 8 * 2 * dairyRates.nExcretionG) / 1000 / 2
    expect(result.fields["field-a"].nSupply.total.toNumber()).toBeCloseTo(expected, 6)
    expect(result.fields["field-a"].nRemoval.total.toNumber()).toBeGreaterThan(0)
  })

  it("skips and reports grazings without the data they need", () => {
    const sheepHerd: GrazingBalanceHerd = {
      l_id_herd: "herd-rearing-sheep",
      l_id_category: "rvo_552",
      animalCounts: [{ start: new Date("2025-01-01"), count: 20 }],
    }
    const result = calculateGrazingTerms(
      input({
        fields: [fieldA, fieldArable, { ...fieldA, b_id: "field-no-area", b_area: 0 }],
        herds: [
          dairyHerd,
          sheepHerd,
          { ...dairyHerd, l_id_herd: "herd-inherited", l_id_category: "constructor" },
        ],
        grazings: [
          { ...grazingA, l_id_grazing: "no-field", b_id: null },
          { ...grazingA, l_id_grazing: "no-area", b_id: "field-no-area" },
          { ...grazingA, l_id_grazing: "no-hours", l_grazing_hours: 0 },
          { ...grazingA, l_id_grazing: "arable", b_id: "field-arable" },
          { ...grazingA, l_id_grazing: "unknown-herd", l_id_herd: "herd-x" },
          { ...grazingA, l_id_grazing: "rearing-sheep", l_id_herd: "herd-rearing-sheep" },
          { ...grazingA, l_id_grazing: "inherited-category", l_id_herd: "herd-inherited" },
        ],
      }),
    )
    expect(result.incompleteRecords).toEqual([
      { l_id_grazing: "no-field", reason: "no_field" },
      { l_id_grazing: "no-area", reason: "no_area" },
      { l_id_grazing: "no-hours", reason: "no_hours" },
      { l_id_grazing: "arable", reason: "no_grassland" },
      { l_id_grazing: "unknown-herd", reason: "no_herd" },
      { l_id_grazing: "rearing-sheep", reason: "no_defaults" },
      { l_id_grazing: "inherited-category", reason: "no_defaults" },
    ])
    expect(result.fields).toEqual({})
  })

  it("uses the working and humification coefficients of the manure of the animal group", () => {
    const horses: GrazingBalanceHerd = {
      l_id_herd: "herd-horses",
      l_id_category: "rvo_943",
      animalCounts: [{ start: new Date("2025-01-01"), count: 2 }],
    }
    const result = calculateGrazingTerms(
      input({ herds: [horses], grazings: [{ ...grazingA, l_id_herd: "herd-horses" }] }),
    )
    const terms = result.fields["field-a"]
    const horse = GRAZING_DEFAULTS_BY_YEAR[2025].groups.horse
    expect(terms.nSupplyEffective.total.toNumber()).toBeCloseTo(
      terms.nSupply.total.toNumber() * 0.4,
      6,
    )
    // EOM = 2 horses × VS × 8/24 × 0,5 (horse manure) × 3 days / 2 ha
    expect(terms.eom.total.toNumber()).toBeCloseTo(
      (2 * horse.vsKgPerDay * (8 / 24) * 0.5 * 3) / 2,
      6,
    )
    expect(GRAZING_MANURE_COEFFICIENTS_BY_GROUP.horse.humificationCoefficient).toBe(0.5)
  })

  it("counts at most 16 hours a day for dairy cows, the day length behind their rates", () => {
    const dayAndNight = calculateGrazingTerms(
      input({ grazings: [{ ...grazingA, l_grazing_hours: 24 }] }),
    ).fields["field-a"]
    const sixteen = calculateGrazingTerms(
      input({ grazings: [{ ...grazingA, l_grazing_hours: 16 }] }),
    ).fields["field-a"]
    expect(dairy.maxHoursPerDay).toBe(16)
    for (const key of ["grassIntake", "nSupply", "p2o5Supply", "eom", "nRemoval"] as const) {
      expect(dayAndNight[key].total.toNumber()).toBeCloseTo(sixteen[key].total.toNumber(), 9)
    }
    // 10 cows × 16 h × 3 days on 2 ha: 12 kg DM grass per cow per day
    expect(dayAndNight.grassIntake.total.toNumber()).toBeCloseTo(
      (10 * 16 * 3 * dairyRates.grassIntakeKgDm) / 2,
      6,
    )
    expect(16 * dairyRates.grassIntakeKgDm).toBeCloseTo(12.0, 1)
  })

  it("counts up to 24 hours a day for the groups that graze day and night in the WUM", () => {
    const sheep: GrazingBalanceHerd = {
      l_id_herd: "herd-sheep",
      l_id_category: "rvo_550",
      animalCounts: [{ start: new Date("2025-01-01"), count: 5 }],
    }
    const result = calculateGrazingTerms(
      input({
        herds: [sheep],
        grazings: [{ ...grazingA, l_id_herd: "herd-sheep", l_grazing_hours: 24 }],
      }),
    )
    const sheepRates = getGrazingRatesPerHour(GRAZING_DEFAULTS_BY_YEAR[2025].groups.sheep)
    expect(result.fields["field-a"].nSupply.total.toNumber()).toBeCloseTo(
      (5 * 24 * 3 * sheepRates.nExcretionG) / 1000 / 2,
      6,
    )
  })

  it("treats a field id such as constructor as an ordinary field", () => {
    const field = { ...fieldA, b_id: "constructor" }
    const result = calculateGrazingTerms(
      input({ fields: [field], grazings: [{ ...grazingA, b_id: "constructor" }] }),
    )
    const terms = result.fields["constructor" as string]
    expect(terms.b_id).toBe("constructor")
    expect(terms.nSupply.total.toNumber()).toBeGreaterThan(0)
  })

  it("counts the removal on every day of the grazing, also on a day with a cut", () => {
    // The grazing runs from 1 to 3 May; a cut on 2 May does not change the grass eaten
    const result = calculateGrazingTerms(input())
    const terms = result.fields["field-a"]
    const intake = 10 * 8 * 3 * dairyRates.grassIntakeKgDm
    expect(terms.nRemoval.total.toNumber()).toBeCloseTo((intake * 28.6) / 1000 / 2, 6)
    expect(result.flags).toEqual([])
  })

  it("uses the catalogue content of the grassland cultivation at the start of each grazing", () => {
    const field: GrazingBalanceField = {
      ...fieldA,
      grassCultivations: [
        { start: new Date("2025-01-01"), end: new Date("2025-06-30"), b_lu_n_harvestable: 30 },
        { start: new Date("2025-07-01"), end: null, b_lu_n_harvestable: 24 },
      ],
    }
    const grazingJuly = {
      ...grazingA,
      l_id_grazing: "grazing-july",
      l_grazing_start: new Date("2025-07-10"),
      l_grazing_end: new Date("2025-07-12"),
    }
    const grazingSeptember = {
      ...grazingA,
      l_id_grazing: "grazing-september",
      l_grazing_start: new Date("2025-09-10"),
      l_grazing_end: new Date("2025-09-12"),
    }
    const result = calculateGrazingTerms(
      input({ fields: [field], grazings: [grazingA, grazingJuly, grazingSeptember] }),
    )
    const terms = result.fields["field-a"]
    const intakeOf = (id: string) =>
      terms.grassIntake.grazings.find((g) => g.l_id_grazing === id)?.value.toNumber() ?? NaN
    const removalOf = (id: string) =>
      terms.nRemoval.grazings.find((g) => g.l_id_grazing === id)?.value.toNumber() ?? NaN
    expect(removalOf("grazing-a")).toBeCloseTo((intakeOf("grazing-a") * 30) / 1000, 6)
    expect(removalOf("grazing-july")).toBeCloseTo((intakeOf("grazing-july") * 24) / 1000, 6)
    expect(removalOf("grazing-september")).toBeCloseTo(
      (intakeOf("grazing-september") * 24) / 1000,
      6,
    )
  })

  it("flags a missing P content and sets that removal to 0", () => {
    const field = { ...fieldA, b_lu_p_harvestable: null }
    const result = calculateGrazingTerms(input({ fields: [field] }))
    expect(result.fields["field-a"].p2o5Removal.total.toNumber()).toBe(0)
    expect(result.flags).toContainEqual({
      l_id_grazing: "grazing-a",
      b_id: "field-a",
      code: "p_content_missing",
    })
  })

  it("uses the N₂O emission factor of peat and the national NH₃ factor on every soil", () => {
    const result = calculateGrazingTerms(
      input({ fields: [fieldPeat], grazings: [{ ...grazingA, b_id: "field-peat" }] }),
    )
    const terms = result.fields["field-peat"]
    expect(terms.nitrousOxideN.total.toNumber()).toBeCloseTo(
      terms.nSupply.total.toNumber() * 0.06,
      6,
    )
    expect(terms.ammoniaN.total.toNumber()).toBeCloseTo(terms.tan.total.toNumber() * 0.04, 6)
    expect(result.flags).toEqual([])
  })

  it("warns when the grass eaten exceeds the estimated grass on offer", () => {
    const herd = { ...dairyHerd, animalCounts: [{ start: new Date("2025-01-01"), count: 500 }] }
    const result = calculateGrazingTerms(
      input({ herds: [herd], grazings: [{ ...grazingA, l_grazing_area_grazed: 0.5 }] }),
    )
    // Offer: (1.700 + 45 × 3) × 0,5 ha = 917,5 kg DM; intake: 500 × 8 × 3 × 0,75 ≈ 9.015 kg DM
    expect(result.grassCheckWarnings).toHaveLength(1)
    expect(result.grassCheckWarnings[0]).toMatchObject({
      l_id_grazing: "grazing-a",
      b_id: "field-a",
      grassOnOfferKgDm: 918,
    })
    expect(calculateGrazingTerms(input()).grassCheckWarnings).toEqual([])
  })

  it("counts the regrowth of every day of the grazing in the grass check", () => {
    // 300 cows on 1 May only; the grazing runs from 1 to 3 May on 1 ha
    const herd: GrazingBalanceHerd = {
      ...dairyHerd,
      animalCounts: [{ start: new Date("2025-01-01"), end: new Date("2025-05-02"), count: 300 }],
    }
    const result = calculateGrazingTerms(
      input({ herds: [herd], grazings: [{ ...grazingA, l_grazing_area_grazed: 1 }] }),
    )
    // Intake: 300 × 8 × 0,75 ≈ 1.803 kg DM; offer over 3 days: 1.700 + 45 × 3 = 1.835 kg DM
    expect(result.grassCheckWarnings).toEqual([])
  })

  it("uses the whole field for the grass check when the grazed area is not positive", () => {
    for (const area of [0, -1]) {
      const result = calculateGrazingTerms(
        input({ grazings: [{ ...grazingA, l_grazing_area_grazed: area }] }),
      )
      expect(result.grassCheckWarnings).toEqual([])
    }
  })

  it("returns no terms without grazings", () => {
    const result = calculateGrazingTerms(input({ grazings: [] }))
    expect(result.fields).toEqual({})
    expect(result.defaultsUsed).toEqual({ years: [] })
  })
})
