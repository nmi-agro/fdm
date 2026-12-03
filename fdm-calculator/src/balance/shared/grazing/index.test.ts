import { describe, expect, it } from "vitest"
import type {
  GrazingBalanceField,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
  GrazingTermsInput,
} from "./types"
import { getGrazingAmmoniaEmissionFactor } from "./ammonia"
import { GRAZING_DEFAULTS_BY_YEAR, getGrazingRatesPerHour } from "./constants"
import { calculateGrazingTerms } from "./index"

// Synthetic farm: two grassland fields and one arable field
const fieldA: GrazingBalanceField = {
  b_id: "field-a",
  b_area: 2,
  isGrassland: true,
  b_soiltype_agr: "dekzand",
  a_cec_co: 280,
  b_lu_n_harvestable: 28.6,
  b_lu_p_harvestable: 2.5,
}
const fieldPeat: GrazingBalanceField = {
  b_id: "field-peat",
  b_area: 1,
  isGrassland: true,
  b_soiltype_agr: "veen",
  a_cec_co: 300,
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
    today: new Date("2025-12-31"),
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
    const ef = getGrazingAmmoniaEmissionFactor({ year: 2025, a_cec_co: 280 }).factor.toNumber()

    expect(terms.grassIntake.total.toNumber()).toBeCloseTo(intake / 2, 6)
    expect(terms.nSupply.total.toNumber()).toBeCloseTo(nExcreted / 2, 6)
    expect(terms.nSupply.total.toNumber()).toBeCloseTo(2.05, 2)
    expect(terms.p2o5Supply.total.toNumber()).toBeCloseTo(
      (animalHours * dairyRates.p2o5ExcretionG) / 1000 / 2,
      6,
    )
    expect(terms.tan.total.toNumber()).toBeCloseTo((nExcreted * 0.55) / 2, 6)
    expect(terms.ammoniaN.total.toNumber()).toBeCloseTo((nExcreted * 0.55 * ef) / 2, 6)
    expect(terms.nitrousOxideN.total.toNumber()).toBeCloseTo((nExcreted * 0.025) / 2, 6)
    // EOM = 10 cows × 4,75 kg VS × 8/24 × 0,45 × 3 days / 2 ha
    expect(terms.eom.total.toNumber()).toBeCloseTo(10.6875, 6)
    expect(terms.nRemoval.total.toNumber()).toBeCloseTo((intake * 28.6) / 1000 / 2, 6)
    expect(terms.p2o5Removal.total.toNumber()).toBeCloseTo((intake * 2.5) / 1000 / 2, 6)
    expect(terms.nSupply.grazings).toHaveLength(1)
    expect(terms.nSupply.grazings[0].l_id_grazing).toBe("grazing-a")
    expect(result.incompleteRecords).toEqual([])
    expect(result.defaultsUsed).toEqual({ years: [2025], herds: ["herd-dairy"] })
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
        // A harvest at 00:30 on 3 January in Amsterdam is after the grazing
        fields: [{ ...fieldA, harvestDates: [new Date("2025-01-02T23:30:00.000Z")] }],
      }),
    )
    // Only 1 and 2 January count, not 31 December 2024
    const expected = (10 * 8 * 2 * dairyRates.nExcretionG) / 1000 / 2
    expect(result.fields["field-a"].nSupply.total.toNumber()).toBeCloseTo(expected, 6)
    expect(result.fields["field-a"].nRemoval.total.toNumber()).toBeGreaterThan(0)
  })

  it("marks the days after today as planned", () => {
    const result = calculateGrazingTerms(input({ today: new Date("2025-05-02") }))
    const term = result.fields["field-a"].nSupply
    expect(term.planned.toNumber()).toBeCloseTo(term.total.toNumber() / 3, 6)
    expect(term.grazings[0].planned.toNumber()).toBeCloseTo(term.total.toNumber() / 3, 6)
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

  it("uses the farm data of a herd instead of the defaults", () => {
    const herd: GrazingBalanceHerd = {
      ...dairyHerd,
      overrides: {
        intake_kg_dm_h: 1,
        n_excretion_g_h: 20,
        p2o5_excretion_g_h: 6,
        n_ration_g_kg_dm: 30,
      },
    }
    const result = calculateGrazingTerms(input({ herds: [herd] }))
    const terms = result.fields["field-a"]
    expect(terms.grassIntake.total.toNumber()).toBeCloseTo(240 / 2, 6)
    expect(terms.nSupply.total.toNumber()).toBeCloseTo((240 * 20) / 1000 / 2, 6)
    expect(terms.p2o5Supply.total.toNumber()).toBeCloseTo((240 * 6) / 1000 / 2, 6)
    const ef = getGrazingAmmoniaEmissionFactor({
      year: 2025,
      a_cec_co: 280,
      n_ration_g_kg_dm: 30,
    }).factor.toNumber()
    expect(terms.ammoniaN.total.toNumber()).toBeCloseTo((240 * 0.02 * 0.55 * ef) / 2, 6)
    expect(result.defaultsUsed.herds).toEqual([])
    // The TAN share still comes from the 2025 defaults
    expect(result.defaultsUsed.years).toEqual([2025])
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

  it("skips the removal of the harvest day only, not the excreta", () => {
    const withoutCut = calculateGrazingTerms(input()).fields["field-a"]
    // The grazing runs from 1 to 3 May; the cut on 2 May leaves 2 of its 3 days of removal
    const field = { ...fieldA, harvestDates: [new Date("2025-05-02")] }
    const result = calculateGrazingTerms(input({ fields: [field] }))
    const terms = result.fields["field-a"]
    expect(terms.nRemoval.total.toNumber()).toBeCloseTo(
      (withoutCut.nRemoval.total.toNumber() * 2) / 3,
      6,
    )
    expect(terms.p2o5Removal.total.toNumber()).toBeCloseTo(
      (withoutCut.p2o5Removal.total.toNumber() * 2) / 3,
      6,
    )
    expect(terms.nSupply.total.toNumber()).toBeCloseTo(withoutCut.nSupply.total.toNumber(), 6)
    expect(result.flags).toContainEqual({
      l_id_grazing: "grazing-a",
      b_id: "field-a",
      code: "removal_skipped_harvest",
    })
  })

  it("uses the most recent grass analysis on or before the start of the grazing", () => {
    const field: GrazingBalanceField = {
      ...fieldA,
      grassAnalyses: [
        { date: new Date("2025-04-15"), b_lu_n_harvestable: 32 },
        { date: new Date("2025-03-01"), b_lu_n_harvestable: 25 },
        { date: new Date("2025-06-01"), b_lu_n_harvestable: 35 },
      ],
    }
    const result = calculateGrazingTerms(input({ fields: [field] }))
    const terms = result.fields["field-a"]
    const intake = terms.grassIntake.total.toNumber()
    expect(terms.nRemoval.total.toNumber()).toBeCloseTo((intake * 32) / 1000, 6)
    // No P in the analyses: the catalogue value
    expect(terms.p2o5Removal.total.toNumber()).toBeCloseTo((intake * 2.5) / 1000, 6)
  })

  it("uses the catalogue content of the grassland cultivation at the start of each grazing", () => {
    const field: GrazingBalanceField = {
      ...fieldA,
      grassCultivations: [
        { start: new Date("2025-01-01"), end: new Date("2025-06-30"), b_lu_n_harvestable: 30 },
        { start: new Date("2025-07-01"), end: null, b_lu_n_harvestable: 24 },
      ],
      // An analysis wins over the catalogue content
      grassAnalyses: [{ date: new Date("2025-09-01"), b_lu_n_harvestable: 35 }],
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
      (intakeOf("grazing-september") * 35) / 1000,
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

  it("uses the N₂O emission factor of peat and flags a missing CEC", () => {
    const peat = { ...fieldPeat, a_cec_co: null }
    const result = calculateGrazingTerms(
      input({ fields: [peat], grazings: [{ ...grazingA, b_id: "field-peat" }] }),
    )
    const terms = result.fields["field-peat"]
    expect(terms.nitrousOxideN.total.toNumber()).toBeCloseTo(
      terms.nSupply.total.toNumber() * 0.06,
      6,
    )
    expect(terms.ammoniaN.total.toNumber()).toBeCloseTo(terms.tan.total.toNumber() * 0.04, 6)
    expect(result.flags).toContainEqual({
      l_id_grazing: "grazing-a",
      b_id: "field-peat",
      code: "cec_missing",
    })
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
    expect(result.defaultsUsed).toEqual({ years: [], herds: [] })
  })
})
