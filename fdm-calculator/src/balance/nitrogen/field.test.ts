import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { NitrogenBalanceFieldInput } from "./types"
import { GRAZING_DEFAULTS_BY_YEAR, getGrazingRatesPerHour } from "../shared/grazing/constants"
import { currentSoilDataFixture } from "../shared/soil.test-helpers"
import { calculateNitrogenBalanceField, calculateNitrogenBalancesFieldToFarm } from "./field"

describe("calculateNitrogenBalanceField with nitrous oxide", () => {
  const input: NitrogenBalanceFieldInput = {
    fieldInput: {
      field: {
        b_id: "field1",
        b_centroid: [5.0, 52.0],
        b_area: 10,
        b_start: new Date("2025-01-01"),
        b_end: null,
        b_bufferstrip: false,
      },
      cultivations: [
        {
          b_lu: "cultivation1",
          b_lu_catalogue: "catalogue1",
          m_cropresidue: true,
          b_lu_start: new Date("2025-01-01"),
          b_lu_end: new Date("2025-08-15"),
          b_lu_name: "Wintertarwe",
          b_lu_croprotation: "cereal",
        },
      ],
      harvests: [],
      currentSoilData: currentSoilDataFixture({
        b_soiltype_agr: "dekzand",
        b_gwl_class: "V",
        a_c_of: 20,
        a_cn_fr: 10,
        a_density_sa: 1.2,
        a_n_rt: 2000,
        a_som_loi: 4,
      }),
      fertilizerApplications: [
        {
          p_app_id: "app1",
          p_id_catalogue: "slurry",
          p_app_amount: 30000,
          p_app_date: new Date("2025-03-15"),
          p_app_method: "injection",
          p_name_nl: "Rundveedrijfmest",
          p_id: "fertilizer1",
        },
      ],
      depositionSupply: { total: new Decimal(20) },
    },
    fertilizerDetails: [
      {
        p_id_catalogue: "slurry",
        p_type: "manure",
        p_n_rt: 4.1,
        p_no3_rt: 0,
        p_nh4_rt: 1.9,
        p_s_rt: 0,
        p_ef_nh3: null,
      },
    ],
    cultivationDetails: [
      {
        b_lu_catalogue: "catalogue1",
        b_lu_croprotation: "cereal",
        b_lu_yield: 7000,
        b_lu_hi: 0.5,
        b_lu_n_harvestable: 20,
        b_lu_n_residue: 5,
        b_n_fixation: 0,
      },
    ],
    timeFrame: { start: new Date("2025-01-01"), end: new Date("2025-12-31") },
  }

  it("includes the N2O emission in the total emission and in the balance", () => {
    const result = calculateNitrogenBalanceField(input)
    const { emission } = result

    // Direct emission only: 123 kg N injected slurry on cereals × 0.013 and 35 kg N in the crop
    // residues × 0.01
    expect(emission.nitrous_oxide.total).toBeCloseTo(-1.949, 3)
    expect(emission.nitrous_oxide).not.toHaveProperty("indirect")
    // The total emission is the sum of its parts as they are shown: ammonia and nitrate as whole
    // numbers, N2O with one decimal
    const nitrousOxideShown = new Decimal(emission.nitrous_oxide.total)
      .toDecimalPlaces(1)
      .toNumber()
    const sum = emission.ammonia.total + emission.nitrate.total + nitrousOxideShown
    expect(emission.total).toBeCloseTo(sum, 10)
    // The balance is supply + removal + ammonia + N2O, without nitrate (rounding of 1 allowed)
    const balance =
      result.supply.total +
      result.removal.total +
      emission.ammonia.total +
      emission.nitrous_oxide.total
    expect(Math.abs(result.balance - balance)).toBeLessThanOrEqual(1)
  })

  it("calculates the nitrate leaching from the surplus after the N2O emission", () => {
    const result = calculateNitrogenBalanceField(input)
    const withoutResidues = calculateNitrogenBalanceField({
      ...input,
      fieldInput: {
        ...input.fieldInput,
        cultivations: [{ ...input.fieldInput.cultivations[0], m_cropresidue: false }],
      },
    })
    // Dekzand with groundwater class V on cropland: 44% of the surplus leaches as nitrate
    for (const { balance, emission } of [result, withoutResidues]) {
      expect(Math.abs(emission.nitrate.total + 0.44 * balance)).toBeLessThanOrEqual(1)
    }
  })
})

describe("calculateNitrogenBalanceField with grazing", () => {
  const grazingInput = {
    grazings: [
      {
        l_id_grazing: "grazing1",
        l_id_herd: "herd1",
        b_id: "field1",
        l_grazing_start: new Date("2025-05-01"),
        l_grazing_end: new Date("2025-05-10"),
        l_grazing_hours: 8,
      },
    ],
    herds: [
      {
        l_id_herd: "herd1",
        l_id_category: "rvo_100",
        animalCounts: [{ start: new Date("2025-01-01"), count: 50 }],
      },
    ],
  }
  const input: NitrogenBalanceFieldInput = {
    fieldInput: {
      field: {
        b_id: "field1",
        b_centroid: [5.0, 52.0],
        b_area: 1,
        b_start: new Date("2025-01-01"),
        b_end: null,
        b_bufferstrip: false,
      },
      cultivations: [
        {
          b_lu: "grass1",
          b_lu_catalogue: "nl_265",
          m_cropresidue: false,
          b_lu_start: new Date("2020-01-01"),
          b_lu_end: null,
          b_lu_name: "Grasland, blijvend",
          b_lu_croprotation: "grass",
        },
      ],
      harvests: [],
      currentSoilData: currentSoilDataFixture({
        b_soiltype_agr: "dekzand",
        b_gwl_class: "V",
        a_c_of: 20,
        a_cn_fr: 10,
        a_density_sa: 1.2,
        a_n_rt: 2000,
        a_som_loi: 4,
      }),
      fertilizerApplications: [],
      depositionSupply: { total: new Decimal(20) },
    },
    fertilizerDetails: [],
    cultivationDetails: [
      {
        b_lu_catalogue: "nl_265",
        b_lu_croprotation: "grass",
        b_lu_yield: 1838,
        b_lu_hi: 1,
        b_lu_n_harvestable: 28.6,
        b_lu_n_residue: 22.9,
        b_n_fixation: 0,
      },
    ],
    timeFrame: { start: new Date("2025-01-01"), end: new Date("2025-12-31") },
  }
  const withGrazing: NitrogenBalanceFieldInput = {
    ...input,
    fieldInput: { ...input.fieldInput, grazing: grazingInput },
  }

  // 50 dairy cows × 8 hours × 10 days on 1 ha
  const animalHours = 50 * 8 * 10
  const dairyCow = GRAZING_DEFAULTS_BY_YEAR[2025].groups.dairy_cow
  const rates = getGrazingRatesPerHour(dairyCow)
  const nExcreted = (animalHours * rates.nExcretionG) / 1000
  // 1 kg DM in each of the first 2 hours and 0.75 kg DM in each further hour
  const grassEaten = 50 * 10 * (2 + 6 * dairyCow.grassIntakeKgDmPerHour)

  it("adds the supply, removal and emissions of grazing to the balance", () => {
    const without = calculateNitrogenBalanceField(input)
    const result = calculateNitrogenBalanceField(withGrazing)

    expect(result.supply.grazing.total).toBe(Math.round(nExcreted))
    expect(result.removal.grazing.total).toBe(Math.round((-grassEaten * 28.6) / 1000))
    // The national NH₃ factor of 4.0 % of the TAN (55 % of the N), as for applied manure
    expect(result.emission.ammonia.grazing.total).toBe(Math.round(-nExcreted * 0.55 * 0.04))
    expect(result.emission.nitrous_oxide.grazing.total).toBeCloseTo(-nExcreted * 0.025, 3)
    expect(result.supply.grazing.grazings[0]).toMatchObject({ id: "grazing1" })
    expect(result.grazing?.incompleteRecords).toEqual([])
    expect(result.grazing?.flags).toEqual([])

    // The totals and the balance include the grazing terms (rounding of 1 allowed)
    expect(Math.abs(result.supply.total - without.supply.total - nExcreted)).toBeLessThanOrEqual(1)
    const expectedChange =
      nExcreted - (grassEaten * 28.6) / 1000 - nExcreted * 0.55 * 0.04 - nExcreted * 0.025
    expect(Math.abs(result.balance - without.balance - expectedChange)).toBeLessThanOrEqual(1)
    expect(result.emission.nitrous_oxide.co2eq).toBeGreaterThan(
      without.emission.nitrous_oxide.co2eq,
    )
  })

  it("keeps a decimal in the contribution per grazing, so short grazings do not show as 0", () => {
    // Three grazings of one day with 5 cows for 4 hours: each well below 1 kg N per ha
    const days = ["2025-05-01", "2025-05-03", "2025-05-05"]
    const result = calculateNitrogenBalanceField({
      ...input,
      fieldInput: {
        ...input.fieldInput,
        grazing: {
          grazings: days.map((day, i) => ({
            ...grazingInput.grazings[0],
            l_id_grazing: `grazing${i}`,
            l_grazing_start: new Date(day),
            l_grazing_end: new Date(day),
            l_grazing_hours: 4,
          })),
          herds: [
            {
              ...grazingInput.herds[0],
              animalCounts: [{ start: new Date("2025-01-01"), count: 5 }],
            },
          ],
        },
      },
    })
    const perGrazing = (5 * 4 * rates.nExcretionG) / 1000
    expect(perGrazing).toBeLessThan(0.5)
    expect(result.supply.grazing.grazings).toEqual(
      days.map((_, i) => ({ id: `grazing${i}`, value: Math.round(perGrazing * 10) / 10 })),
    )
    expect(result.supply.grazing.grazings.every((item) => item.value > 0)).toBe(true)
    expect(result.removal.grazing.grazings.every((item) => item.value < 0)).toBe(true)
    // The total stays a whole number, like the other terms
    expect(result.supply.grazing.total).toBe(Math.round(perGrazing * 3))
  })

  it("applies the agronomic working coefficient of pasture manure to the supply with effective nitrogen", () => {
    const result = calculateNitrogenBalanceField({ ...withGrazing, useEffectiveNitrogen: true })
    expect(result.supply.grazing.total).toBe(Math.round(nExcreted * 0.15))
    // The nitrate leaching still uses the total nitrogen of the excreta
    const totalNitrogen = calculateNitrogenBalanceField(withGrazing)
    expect(result.emission.nitrate.total).toBe(totalNitrogen.emission.nitrate.total)
  })

  it("gives zero grazing terms and no grazing info without grazing input", () => {
    const result = calculateNitrogenBalanceField(input)
    expect(result.supply.grazing).toEqual({ total: 0, grazings: [] })
    expect(result.removal.grazing.total).toBe(0)
    expect(result.emission.ammonia.grazing.total).toBe(0)
    expect(result.emission.nitrous_oxide.grazing.total).toBe(0)
    expect(result).not.toHaveProperty("grazing")
  })

  it("gives zero grazing terms on a field that ended before the timeframe", () => {
    const result = calculateNitrogenBalanceField({
      ...withGrazing,
      fieldInput: {
        ...withGrazing.fieldInput,
        field: {
          ...withGrazing.fieldInput.field,
          b_start: new Date("2024-01-01"),
          b_end: new Date("2024-12-30"),
        },
        grazing: {
          ...grazingInput,
          // An open-ended grazing that started while the field still existed
          grazings: [
            {
              ...grazingInput.grazings[0],
              l_grazing_start: new Date("2024-05-01"),
              l_grazing_end: null,
            },
          ],
        },
      },
    })
    expect(result.supply.grazing.total).toBe(0)
    expect(result.removal.grazing.total).toBe(0)
    expect(result.emission.ammonia.grazing.total).toBe(0)
    expect(result.emission.nitrous_oxide.grazing.total).toBe(0)
    expect(result).not.toHaveProperty("grazing")
  })

  it("counts the grazing on a field that starts later on the last Dutch day of the timeframe", () => {
    // The timeframe ends at midnight UTC on 31 December; the field starts at 10:00 that day
    const result = calculateNitrogenBalanceField({
      ...withGrazing,
      fieldInput: {
        ...withGrazing.fieldInput,
        field: { ...withGrazing.fieldInput.field, b_start: new Date("2025-12-31T10:00:00Z") },
        grazing: {
          ...grazingInput,
          grazings: [
            {
              ...grazingInput.grazings[0],
              l_grazing_start: new Date("2025-12-31"),
              l_grazing_end: null,
            },
          ],
        },
      },
    })
    // One grazing day of 50 cows × 8 hours
    expect(result.supply.grazing.total).toBe(Math.round((50 * 8 * rates.nExcretionG) / 1000))
    expect(result.supply.grazing.total).toBeGreaterThan(0)
  })

  it("gives zero grazing terms on a buffer strip", () => {
    const result = calculateNitrogenBalanceField({
      ...withGrazing,
      fieldInput: {
        ...withGrazing.fieldInput,
        field: { ...withGrazing.fieldInput.field, b_bufferstrip: true },
      },
    })
    expect(result.supply.grazing.total).toBe(0)
    expect(result.emission.ammonia.grazing.total).toBe(0)
  })

  it("averages the grazing terms over the area of the farm", () => {
    const grazed = calculateNitrogenBalanceField(withGrazing)
    const notGrazed = calculateNitrogenBalanceField({
      ...input,
      fieldInput: { ...input.fieldInput, field: { ...input.fieldInput.field, b_id: "field2" } },
    })
    const farm = calculateNitrogenBalancesFieldToFarm(
      [
        { b_id: "field1", b_area: 1, b_bufferstrip: false, balance: grazed },
        { b_id: "field2", b_area: 3, b_bufferstrip: false, balance: notGrazed },
      ],
      false,
      [],
    )
    // Area-weighted: 1 ha grazed of 4 ha (farm values are rounded to whole numbers)
    expect(Math.abs(farm.supply.grazing - grazed.supply.grazing.total / 4)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(farm.removal.grazing - grazed.removal.grazing.total / 4)).toBeLessThanOrEqual(
      0.5,
    )
    expect(
      Math.abs(farm.emission.ammonia.grazing - grazed.emission.ammonia.grazing.total / 4),
    ).toBeLessThanOrEqual(0.5)
    expect(farm.emission.nitrous_oxide.grazing).toBeCloseTo(
      grazed.emission.nitrous_oxide.grazing.total / 4,
      1,
    )
  })
})
