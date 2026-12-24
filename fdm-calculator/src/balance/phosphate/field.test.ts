import type { FdmType, Harvest } from "@nmi-agro/fdm-core"
import { describe, expect, it } from "vitest"
import type { PhosphateBalanceInput } from "./types"
import { calculateGrazingActivity } from "../shared/grazing/index"
import { calculatePhosphateBalanceField, calculatePhosphateBalancesFieldToFarm } from "./field"
import { calculatePhosphateBalance } from "./index"
import { kgP2O5PerPsdPoint } from "./projection"
import { determinePhosphateFrame } from "./target"

// Minimal FDM mock: every cache lookup misses and cache writes are ignored
const mockFdm = {
  select: () => mockFdm,
  from: () => mockFdm,
  where: () => mockFdm,
  limit: () => mockFdm,
  execute: async () => [],
  insert: () => mockFdm,
  values: () => mockFdm,
  onConflictDoNothing: async () => undefined,
} as unknown as FdmType

const harvest = (b_lu: string, b_lu_yield: number | null, b_lu_p_harvestable: number | null) =>
  ({
    b_id_harvesting: `h-${b_lu}`,
    b_lu,
    b_lu_harvest_date: new Date(2025, 7, 1),
    harvestable: {
      b_id_harvestable: "hb",
      harvestable_analyses: [{ b_lu_yield, b_lu_p_harvestable }],
    },
  }) as unknown as Harvest

const input: PhosphateBalanceInput = {
  timeFrame: { start: new Date(2025, 0, 1), end: new Date(2025, 11, 31, 23, 59, 59, 999) },
  fertilizerDetails: [
    { p_id_catalogue: "manure", p_p_rt: 1.4, p_type: "manure" },
    { p_id_catalogue: "tsp", p_p_rt: 450, p_type: "mineral" },
  ],
  cultivationDetails: [
    {
      b_lu_catalogue: "nl_2014",
      b_lu_croprotation: "potato",
      b_lu_yield: 12000,
      b_lu_hi: 0.8,
      b_lu_harvestable: "once",
      b_lu_p_harvestable: 4,
      b_lu_p_residue: 2,
    },
  ],
  fields: [
    {
      field: { b_id: "f1", b_area: 10, b_bufferstrip: false },
      cultivations: [
        {
          b_lu: "c1",
          b_lu_catalogue: "nl_2014",
          b_lu_name: "Aardappelen",
          b_lu_croprotation: "potato",
          m_cropresidue: false,
          b_lu_start: new Date(2025, 3, 1),
          b_lu_end: new Date(2025, 8, 1),
        },
      ],
      harvests: [harvest("c1", 10000, null)],
      soilAnalyses: [
        { a_p_ox: 12, a_fe_ox: 29, a_al_ox: 36, a_p_cc: 1.65, b_soiltype_agr: "dekzand" },
      ],
      groundwater: { b_gwl_ghg: 40, b_gwl_glg: 130, a_source: "nl-other-nmi" },
      fertilizerApplications: [
        { p_app_id: "a1", p_id_catalogue: "manure", p_app_amount: 30000 },
        { p_app_id: "a2", p_id_catalogue: "tsp", p_app_amount: 50 },
      ] as PhosphateBalanceInput["fields"][number]["fertilizerApplications"],
    },
    {
      field: { b_id: "strip", b_area: 1, b_bufferstrip: true },
      cultivations: [],
      harvests: [],
      soilAnalyses: [],
      fertilizerApplications: [],
    },
  ],
}

/**
 * PLEASE leaching of the test field (potatoes, kg P2O5 / ha / year; 430 mm precipitation surplus,
 * GHG 40, GLG 130 cm), part of the balance of every year
 */
const LEACHING = -1.59

describe("calculatePhosphateBalanceField", () => {
  it("should calculate supply, removal and balance in kg P2O5 / ha", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: input.fields[0],
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    // 30 t manure × 1.4 + 50 kg TSP × 450 / 1000 = 42 + 22.5
    expect(result.supply.fertilizers.manure.total).toBeCloseTo(42)
    expect(result.supply.fertilizers.mineral.total).toBeCloseTo(22.5)
    expect(result.supply.fertilizers.manure.applications.map((a) => a.id)).toEqual(["a1"])
    expect(result.supply.fertilizers.mineral.applications.map((a) => a.id)).toEqual(["a2"])
    // harvest: 10 000 kg DM × 4 g / kg (catalogue fallback) = 40
    expect(result.removal.harvests.total).toBeCloseTo(-40)
    // residues removed: 10 000 / 0.8 × 0.2 × 2 g / kg = 5
    expect(result.removal.residues.total).toBeCloseTo(-5)
    // No organic matter content: no mineralisation; deposition 0.7 for one year
    expect(result.supply.mineralization).toEqual({
      total: 0,
      track: "none",
      warnings: ["Geen organische-stofgehalte bekend: de mineralisatie is op 0 gezet."],
    })
    expect(result.supply.deposition.total).toBeCloseTo(0.7)
    expect(result.supply.total).toBeCloseTo(65.2)
    expect(result.balance).toBeCloseTo(65.2 - 45 + LEACHING, 2)
    expect(result.saturation.source).toBe("oxalate")
    expect(result.projection?.depth.source).toBe("default_arable")
    // PLEASE on potatoes (430 mm precipitation surplus, GHG 40, GLG 130): 0.69 kg P,
    // −1.59 kg P2O5 / ha / year, of which 0.16 kg P from the topsoil (with the wettest half month)
    // and 0.52 kg P below 50 cm
    expect(result.leaching.total).toBe(LEACHING)
    expect(result.leaching.total_p).toBe(0.69)
    expect(result.leaching.routes).toEqual({ layer_1: 0.16, layer_2: 0.01, deeper: 0.52 })
    expect(result.leaching.water_discharge).toBeCloseTo(430.45, 2)
    expect(result.leaching.inputs?.d_psp).toBeCloseTo(430.45, 2)
    expect(result.leaching.warnings).toEqual([])
    expect(result.long_term.leaching).toBeCloseTo(result.leaching.total, 2)
    // Leaching is not part of the balance, but it is in the projection (minus fixation 20)
    expect(result.projection?.balance_effective_per_year).toBeCloseTo(20.2 + LEACHING - 20, 2)
  })

  describe("land use for the sampling depth", () => {
    type Cultivation = PhosphateBalanceInput["fields"][number]["cultivations"][number]
    const grass = (
      b_lu: string,
      start: string,
      end: string | null,
      croprotation: Cultivation["b_lu_croprotation"] = "grass",
    ): Cultivation => ({
      b_lu,
      b_lu_catalogue: "nl_265",
      b_lu_name: "Grasland",
      b_lu_croprotation: croprotation,
      m_cropresidue: null,
      b_lu_start: new Date(start),
      b_lu_end: end ? new Date(end) : null,
    })
    const depthOf = (cultivations: PhosphateBalanceInput["fields"][number]["cultivations"]) =>
      calculatePhosphateBalanceField({
        fieldInput: { ...input.fields[0], harvests: [], cultivations },
        fertilizerDetails: input.fertilizerDetails,
        cultivationDetails: input.cultivationDetails,
        timeFrame: input.timeFrame,
      }).projection?.depth

    it("should use the arable depth when the main cultivation is arable and grass follows as catch crop", () => {
      const depth = depthOf([
        input.fields[0].cultivations[0],
        grass("g1", "2025-09-15", null, "catchcrop"),
      ])
      expect(depth).toEqual({ value: 0.25, source: "default_arable" })
    })

    it("should use the arable depth when last year's sward ends in spring before an arable crop", () => {
      const depth = depthOf([
        grass("g1", "2020-04-01", "2025-03-15"),
        {
          ...input.fields[0].cultivations[0],
          b_lu_catalogue: "nl_259",
          b_lu_croprotation: "maize",
        },
      ])
      expect(depth).toEqual({ value: 0.25, source: "default_arable" })
    })

    it("should use the grassland depth when grass is the main cultivation", () => {
      expect(depthOf([grass("g1", "2020-04-01", null)])).toEqual({
        value: 0.1,
        source: "default_grassland",
      })
    })

    it("should decide grassland as the phosphate standards: a crop of the grass rotation outside their grassland codes is arable", () => {
      const depth = depthOf([{ ...grass("g1", "2020-04-01", null), b_lu_catalogue: "nl_383" }])
      expect(depth).toEqual({ value: 0.25, source: "default_arable" })
    })

    it("should take the cultivation present longest between 15 May and 15 July as the main one", () => {
      // Grass until 1 June, then maize: the maize covers most of the window
      const depth = depthOf([
        grass("g1", "2020-04-01", "2025-06-01"),
        {
          ...input.fields[0].cultivations[0],
          b_lu: "m1",
          b_lu_catalogue: "nl_259",
          b_lu_croprotation: "maize",
          b_lu_start: new Date(2025, 5, 2),
          b_lu_end: null,
        },
      ])
      expect(depth).toEqual({ value: 0.25, source: "default_arable" })
    })
  })

  it("should average the balance over the years with data, with default yields for missing harvests", () => {
    const pastYear = (year: number, tspAmount: number | null, harvested = false) => ({
      timeFrame: { start: new Date(year, 0, 1), end: new Date(year, 11, 31, 23, 59, 59, 999) },
      fieldInput: {
        ...input.fields[0],
        cultivations: [
          {
            ...input.fields[0].cultivations[0],
            b_lu: `c${year}`,
            b_lu_start: new Date(year, 3, 1),
            b_lu_end: new Date(year, 8, 1),
          },
        ],
        harvests: harvested ? [harvest(`c${year}`, 12000, null)] : [],
        fertilizerApplications: (tspAmount
          ? [{ p_app_id: `p${year}`, p_id_catalogue: "tsp", p_app_amount: tspAmount }]
          : []) as PhosphateBalanceInput["fields"][number]["fertilizerApplications"],
      },
    })
    const noCrop = {
      timeFrame: { start: new Date(2022, 0, 1), end: new Date(2022, 11, 31, 23, 59, 59, 999) },
      fieldInput: {
        ...input.fields[0],
        cultivations: [],
        harvests: [],
        fertilizerApplications: [],
      },
    }
    const result = calculatePhosphateBalanceField({
      fieldInput: input.fields[0],
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
      history: [pastYear(2024, 100), pastYear(2023, null, true), pastYear(2021, null), noCrop],
    })
    // 2021 has a crop but no registered fertilisation or harvest: left out
    expect(result.long_term.years).toEqual([2023, 2024, 2025])
    expect(result.long_term.fertilizer_years).toEqual([2024, 2025])
    expect(result.long_term.estimated_removal_years).toEqual([2024])
    // Fertilizers: mean of 2025 (64.5) and 2024 (45, over 366 days)
    const fertilizers = (64.5 + (45 * 365) / 366) / 2
    // Rest: 2025 −45 + 0.7; 2024 default harvest −48, residues −6, deposition 0.7;
    // 2023 registered harvest 12 000 kg × 4 g/kg −48, residues −6, deposition 0.7
    const rest = (-44.3 + (-53.3 * 365) / 366 - 53.3) / 3 + LEACHING
    expect(result.long_term.balance).toBeCloseTo(fertilizers + rest, 1)
    // 2022 has no crop (the current crop is used) and 2021–2023 have no fertilisation: indicative
    expect(result.long_term.warnings[0]).toBe(
      "De balans op lange termijn is alleen indicatief: voor 2021, 2022 en 2023 zijn geen gewassen of geen bemesting bekend.",
    )
    expect(result.long_term.warnings[1]).toMatch(
      /Voor 2021 en 2022 zijn geen gegevens geregistreerd die meetellen in de balans \(bemesting, oogst of beweiding met berekende aanvoer\): deze jaren tellen niet mee/,
    )
    expect(result.long_term.warnings[2]).toMatch(/Voor 2023 is geen bemesting geregistreerd/)
    expect(result.balance).toBeCloseTo(20.2 + LEACHING, 2)
    // Every year has its own leaching; the average is part of the long-term balance
    expect(result.long_term.leaching).toBeCloseTo(LEACHING, 2)
    expect(result.projection?.balance_effective_per_year).toBeCloseTo(result.long_term.balance - 20)
  })

  it("should use only this year when no earlier year has registered data", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: {
        ...input.fields[0],
        cultivation_history: [
          { year: 2024, b_lu_catalogue: "nl_2014" },
          { year: 2023, b_lu_catalogue: "nl_2014" },
        ],
      },
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    // The BRP crops of 2023 and 2024 have no registered fertilisation or harvest
    expect(result.long_term.years).toEqual([2025])
    expect(result.long_term.estimated_removal_years).toEqual([])
    expect(result.long_term.balance).toBeCloseTo(result.balance)
    // 2021 and 2022 have no BRP crop: the current crop is used, but they have no data either
    expect(result.long_term.warnings).toEqual([
      "De balans op lange termijn is alleen indicatief: voor 2021, 2022, 2023 en 2024 zijn geen gewassen of geen bemesting bekend.",
      "Voor 2021, 2022, 2023 en 2024 zijn geen gegevens geregistreerd die meetellen in de balans (bemesting, oogst of beweiding met berekende aanvoer): de trend gebruikt alleen de balans van 2025. Voeg de bemesting en oogsten van eerdere jaren toe voor een gemiddelde balans over de vruchtwisseling.",
    ])
  })

  it("should use the current crop for an earlier year with fertilisation but no registered or BRP crop", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: input.fields[0],
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
      history: [
        {
          timeFrame: { start: new Date(2024, 0, 1), end: new Date(2024, 11, 31, 23, 59, 59, 999) },
          fieldInput: {
            ...input.fields[0],
            cultivations: [],
            harvests: [],
            fertilizerApplications: [
              { p_app_id: "p2024", p_id_catalogue: "tsp", p_app_amount: 100 },
            ] as PhosphateBalanceInput["fields"][number]["fertilizerApplications"],
          },
        },
      ],
    })
    // 2024: the current crop (potatoes) with the default harvest −48, deposition 0.7, TSP 45
    expect(result.long_term.years).toEqual([2024, 2025])
    expect(result.long_term.estimated_removal_years).toEqual([2024])
    const fertilizers = (64.5 + (45 * 365) / 366) / 2
    const rest = (-44.3 + (-47.3 * 365) / 366) / 2 + LEACHING
    expect(result.long_term.balance).toBeCloseTo(fertilizers + rest, 1)
    expect(result.long_term.warnings[0]).toBe(
      "De balans op lange termijn is alleen indicatief: voor 2021, 2022, 2023 en 2024 zijn geen gewassen of geen bemesting bekend.",
    )
  })

  it("should report an earlier crop without catalogue details instead of using no removal", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: {
        ...input.fields[0],
        cultivation_history: [{ year: 2024, b_lu_catalogue: "nl_9999" }],
      },
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
      history: [
        {
          timeFrame: { start: new Date(2024, 0, 1), end: new Date(2024, 11, 31, 23, 59, 59, 999) },
          fieldInput: {
            ...input.fields[0],
            cultivations: [],
            harvests: [],
            fertilizerApplications: [
              { p_app_id: "p2024", p_id_catalogue: "tsp", p_app_amount: 100 },
            ] as PhosphateBalanceInput["fields"][number]["fertilizerApplications"],
          },
        },
      ],
    })
    expect(result.long_term.warnings.join(" ")).toMatch(/nl_9999 \(2024\): voeg de oogst toe/)
  })

  it("should not fail the field on an earlier harvest of a crop without catalogue details", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: input.fields[0],
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
      history: [
        {
          timeFrame: { start: new Date(2024, 0, 1), end: new Date(2024, 11, 31, 23, 59, 59, 999) },
          fieldInput: {
            ...input.fields[0],
            cultivations: [
              {
                ...input.fields[0].cultivations[0],
                b_lu: "c2024",
                b_lu_catalogue: "nl_9999",
                b_lu_name: "Onbekend gewas",
                b_lu_start: new Date(2024, 3, 1),
                b_lu_end: new Date(2024, 8, 1),
              },
            ],
            harvests: [harvest("c2024", 8000, null)],
          },
        },
      ],
    })
    expect(result.long_term.years).toEqual([2024, 2025])
    expect(result.long_term.warnings.join(" ")).toMatch(/Onbekend gewas \(2024\)/)
  })

  it("should use the land use of each earlier year for its mineralisation", () => {
    const soil = [{ ...input.fields[0].soilAnalyses[0], a_som_loi: 3, a_density_sa: 1.3 }]
    const arable2024 = {
      timeFrame: { start: new Date(2024, 0, 1), end: new Date(2024, 11, 31, 23, 59, 59, 999) },
      fieldInput: {
        ...input.fields[0],
        soilAnalyses: soil,
        cultivations: [
          {
            ...input.fields[0].cultivations[0],
            b_lu: "c2024",
            b_lu_start: new Date(2024, 3, 1),
            b_lu_end: new Date(2024, 8, 1),
          },
        ],
        harvests: [harvest("c2024", 12000, null)],
      },
    }
    const run = (b_lu_croprotation: "grass" | "potato") =>
      calculatePhosphateBalanceField({
        fieldInput: {
          ...input.fields[0],
          soilAnalyses: soil,
          cultivations: [{ ...input.fields[0].cultivations[0], b_lu_croprotation }],
        },
        fertilizerDetails: input.fertilizerDetails,
        cultivationDetails: input.cultivationDetails,
        timeFrame: input.timeFrame,
        history: [arable2024],
      })
    const grass = run("grass")
    const arable = run("potato")
    // The arable year 2024 counts the same in both, so the long-term difference is only half the
    // difference of the selected year (the balance is rounded to 2 decimals)
    expect(grass.long_term.balance - arable.long_term.balance).toBeCloseTo(
      (grass.balance - arable.balance) / 2,
      2,
    )
  })

  it("should use the crop history (BRP) for an earlier year with fertilisation but no registered cultivation", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: {
        ...input.fields[0],
        cultivation_history: [{ year: 2024, b_lu_catalogue: "nl_2014" }],
      },
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
      history: [
        {
          timeFrame: { start: new Date(2024, 0, 1), end: new Date(2024, 11, 31, 23, 59, 59, 999) },
          fieldInput: {
            ...input.fields[0],
            cultivations: [],
            harvests: [],
            fertilizerApplications: [
              { p_app_id: "p2024", p_id_catalogue: "tsp", p_app_amount: 100 },
            ] as PhosphateBalanceInput["fields"][number]["fertilizerApplications"],
          },
        },
      ],
    })
    // 2024: BRP crop with the default harvest −48 (no residues), deposition 0.7, TSP 45
    expect(result.long_term.years).toEqual([2024, 2025])
    expect(result.long_term.estimated_removal_years).toEqual([2024])
    expect(result.long_term.fertilizer_years).toEqual([2024, 2025])
    const fertilizers = (64.5 + (45 * 365) / 366) / 2
    const rest = (-44.3 + (-47.3 * 365) / 366) / 2 + LEACHING
    expect(result.long_term.balance).toBeCloseTo(fertilizers + rest, 1)
  })

  it("should ask for the harvest when no default yield or phosphate content is known", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: input.fields[0],
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: [{ ...input.cultivationDetails[0], b_lu_p_harvestable: null }],
      timeFrame: input.timeFrame,
      history: [
        {
          timeFrame: { start: new Date(2024, 0, 1), end: new Date(2024, 11, 31, 23, 59, 59, 999) },
          fieldInput: {
            ...input.fields[0],
            cultivations: [
              {
                ...input.fields[0].cultivations[0],
                b_lu_start: new Date(2024, 3, 1),
                b_lu_end: new Date(2024, 8, 1),
              },
            ],
            harvests: [],
          },
        },
      ],
    })
    expect(result.long_term.warnings.join(" ")).toMatch(/Aardappelen \(2024\): voeg de oogst toe/)
  })

  it("should add mineralisation of soil organic matter on mineral soils", () => {
    const fieldInput = {
      ...input.fields[0],
      soilAnalyses: [{ ...input.fields[0].soilAnalyses[0], a_som_loi: 3, a_density_sa: 1.3 }],
    }
    const result = calculatePhosphateBalanceField({
      fieldInput,
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    expect(result.supply.mineralization.track).toBe("mineral")
    expect(result.supply.mineralization.total).toBeGreaterThan(0)
    expect(result.balance).toBeCloseTo(
      65.2 + result.supply.mineralization.total - 45 + result.leaching.total,
      1,
    )
  })

  it("should use the phosphate content of the harvest analysis when present", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: { ...input.fields[0], harvests: [harvest("c1", 10000, 6)] },
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    expect(result.removal.harvests.total).toBeCloseTo(-60)
  })

  it("should warn when a harvested cultivation has no phosphate content", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: input.fields[0],
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: [{ ...input.cultivationDetails[0], b_lu_p_harvestable: null }],
      timeFrame: input.timeFrame,
    })
    expect(result.removal.harvests.total).toBe(0)
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toBe(
      "Voor Aardappelen is geen fosfaatgehalte bekend in de gewascatalogus: de afvoer met de oogst is op 0 gezet.",
    )
    expect(result.warnings[0]).not.toMatch(/NMI API-sleutel/)
  })

  it("should warn when a cultivation that ended in the timeframe has no harvest", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: { ...input.fields[0], harvests: [] },
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    expect(result.removal.harvests.total).toBe(0)
    expect(result.warnings[0]).toMatch(/geen oogst geregistreerd/)
  })

  it("should not warn for a cultivation that is still growing at the end of the timeframe", () => {
    const fieldInput = {
      ...input.fields[0],
      harvests: [],
      cultivations: [{ ...input.fields[0].cultivations[0], b_lu_end: new Date(2026, 7, 1) }],
    }
    const result = calculatePhosphateBalanceField({
      fieldInput,
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    expect(result.warnings).toEqual([])
  })

  it("should count all phosphate at face value, without working coefficients", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: {
        ...input.fields[0],
        fertilizerApplications: [
          { p_app_id: "a1", p_id_catalogue: "manure", p_app_amount: 30000 },
          { p_app_id: "a3", p_id_catalogue: "compost", p_app_amount: 10000 },
          { p_app_id: "a4", p_id_catalogue: "lime", p_app_amount: 2000 },
        ] as PhosphateBalanceInput["fields"][number]["fertilizerApplications"],
      },
      fertilizerDetails: [
        ...input.fertilizerDetails,
        { p_id_catalogue: "compost", p_p_rt: 3, p_type: "compost" },
        { p_id_catalogue: "lime", p_p_rt: 1, p_type: null },
      ],
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    // Cattle slurry 1.4 g P2O5 / kg: 30 t gives 42 kg (not 60% of it)
    expect(result.supply.fertilizers.manure.total).toBeCloseTo(42)
    // Compost 3 g / kg × 10 t = 30 kg (not 60–80% of it)
    expect(result.supply.fertilizers.compost.total).toBeCloseTo(30)
    // A fertilizer without type counts as "other"
    expect(result.supply.fertilizers.other.total).toBeCloseTo(2)
    expect(result.supply.fertilizers.total).toBeCloseTo(74)
  })

  it("should warn when the yield of a harvest is unknown", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: { ...input.fields[0], harvests: [harvest("c1", null, 4)] },
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: [{ ...input.cultivationDetails[0], b_lu_yield: null }],
      timeFrame: input.timeFrame,
    })
    expect(result.removal.harvests.total).toBe(0)
    expect(result.warnings.join(" ")).toMatch(/Geen opbrengst bekend voor Aardappelen/)
  })

  it("should throw when a harvest has no cultivation details", () => {
    expect(() =>
      calculatePhosphateBalanceField({
        fieldInput: input.fields[0],
        fertilizerDetails: input.fertilizerDetails,
        cultivationDetails: [],
        timeFrame: input.timeFrame,
      }),
    ).toThrow()
  })

  it("should leach also at a deficit: the leaching follows the soil, not the balance", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: { ...input.fields[0], fertilizerApplications: [] },
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    expect(result.balance).toBeLessThan(0)
    expect(result.leaching.total).toBe(LEACHING)
  })

  it("should not calculate the leaching without the groundwater levels", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: { ...input.fields[0], groundwater: undefined },
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    expect(result.leaching.total).toBe(0)
    expect(result.leaching.inputs).toBeNull()
    expect(result.leaching.warnings).toEqual([
      "Uitspoeling niet berekend: de grondwaterstand (GHG en GLG) is niet beschikbaar.",
    ])
    expect(result.long_term.leaching).toBe(0)
  })

  it("should sum the leaching of each calendar year over a timeframe of several years", () => {
    // Maize in 2024 and potatoes in 2025: each year has its own precipitation surplus, and both
    // years are ploughed land, so the default 20–50 cm P status is the same
    const fieldInput = {
      ...input.fields[0],
      cultivations: [
        {
          b_lu: "c0",
          b_lu_catalogue: "nl_259",
          b_lu_name: "Mais, snij-",
          b_lu_croprotation: "maize" as const,
          m_cropresidue: false,
          b_lu_start: new Date(2024, 0, 1),
          b_lu_end: new Date(2024, 11, 31, 23, 59, 59, 999),
        },
        ...input.fields[0].cultivations,
      ],
    }
    const run = (start: Date, end: Date) =>
      calculatePhosphateBalanceField({
        fieldInput,
        fertilizerDetails: input.fertilizerDetails,
        cultivationDetails: input.cultivationDetails,
        timeFrame: { start, end },
      })
    const year2024 = run(new Date(2024, 0, 1), new Date(2024, 11, 31, 23, 59, 59, 999))
    const year2025 = run(new Date(2025, 0, 1), new Date(2025, 11, 31, 23, 59, 59, 999))
    const both = run(new Date(2024, 0, 1), new Date(2025, 11, 31, 23, 59, 59, 999))
    expect(year2024.leaching.total).not.toBeCloseTo(year2025.leaching.total, 1)
    // 2024 is a leap year: its leaching counts 366 / 365 times (leaching.total is rounded to 2
    // decimals, so compare to 1 decimal)
    expect(year2024.leaching_in_balance).toBeCloseTo((year2024.leaching.total * 366) / 365, 1)
    expect(both.leaching_in_balance).toBeCloseTo(
      year2024.leaching_in_balance + year2025.leaching_in_balance,
      1,
    )
    expect(both.balance).toBeCloseTo(
      both.supply.total + both.removal.total + both.leaching_in_balance,
      1,
    )
  })

  it("should not give a year without a main crop the crop of another year", () => {
    // Only the potatoes of 2025: 2026 has no main crop, so no surplus and no leaching
    const result = calculatePhosphateBalanceField({
      fieldInput: input.fields[0],
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: { start: new Date(2025, 0, 1), end: new Date(2026, 11, 31, 23, 59, 59, 999) },
    })
    const year2025 = calculatePhosphateBalanceField({
      fieldInput: input.fields[0],
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: { start: new Date(2025, 0, 1), end: new Date(2025, 11, 31, 23, 59, 59, 999) },
    })
    expect(result.leaching_in_balance).toBeCloseTo(year2025.leaching_in_balance, 2)
    // The year without leaching stays visible next to the leaching of the timeframe
    expect(result.leaching.warnings).toContain(
      "2026: Uitspoeling niet berekend: zonder hoofdteelt is het neerslagoverschot onbekend.",
    )
  })

  it("should lower the trend by the leaching, once, through the long-term balance", () => {
    const run = (groundwater: (typeof input.fields)[number]["groundwater"]) =>
      calculatePhosphateBalanceField({
        fieldInput: { ...input.fields[0], groundwater },
        fertilizerDetails: input.fertilizerDetails,
        cultivationDetails: input.cultivationDetails,
        timeFrame: input.timeFrame,
      })
    const withLeaching = run(input.fields[0].groundwater)
    const without = run(undefined)
    expect(withLeaching.long_term.leaching).toBeCloseTo(LEACHING, 2)
    expect(withLeaching.long_term.balance - without.long_term.balance).toBeCloseTo(LEACHING, 2)
    // effective balance = long-term balance − fixation, without a separate leaching term
    expect(withLeaching.projection?.balance_effective_per_year).toBeCloseTo(
      withLeaching.long_term.balance - 20,
      2,
    )
    // PSD: Δ = effective balance ÷ kg P2O5 per PSD point, so the leaching lowers it by that share
    const projection = withLeaching.projection
    if (!projection?.psd || !without.projection?.psd) throw new Error("no PSD track")
    const kgPerPoint = kgP2O5PerPsdPoint(
      withLeaching.saturation.psc ?? 0,
      projection.a_density_sa.value,
      projection.depth.value,
    )
    // LEACHING is rounded to 2 decimals, so compare to 3 decimals
    expect(projection.psd.delta_per_year - without.projection.psd.delta_per_year).toBeCloseTo(
      LEACHING / kgPerPoint,
      3,
    )
  })

  it("should return zeros for a buffer strip", () => {
    const result = calculatePhosphateBalanceField({
      fieldInput: input.fields[1],
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: input.cultivationDetails,
      timeFrame: input.timeFrame,
    })
    expect(result.balance).toBe(0)
    expect(result.supply.total).toBe(0)
    expect(result.supply.grazing.total).toBe(0)
    expect(result.removal.grazing.total).toBe(0)
    expect(result.leaching.total).toBe(0)
    expect(result.projection).toBeNull()
  })
})

describe("calculatePhosphateBalanceField with grazing", () => {
  const grazingInput = (l_id_grazing: string, start: string, end: string) => ({
    grazings: [
      {
        l_id_grazing,
        l_id_herd: "herd1",
        b_id: "g1",
        l_grazing_start: new Date(start),
        l_grazing_end: new Date(end),
        l_grazing_hours: 8,
        l_grazing_area_grazed: null,
      },
    ],
    herds: [
      {
        l_id_herd: "herd1",
        l_id_category: "rvo_100",
        animalCounts: [{ start: new Date(2020, 0, 1), end: null, count: 50 }],
      },
    ],
  })
  const grassDetails = [
    {
      b_lu_catalogue: "nl_265",
      b_lu_croprotation: "grass",
      b_lu_yield: 11000,
      b_lu_hi: 1,
      b_lu_harvestable: "multiple",
      b_lu_p_harvestable: 6,
      b_lu_p_residue: 0,
    },
  ] as PhosphateBalanceInput["cultivationDetails"]
  const grassField = (
    year: number,
    grazing?: PhosphateBalanceInput["fields"][number]["grazing"],
  ): PhosphateBalanceInput["fields"][number] => ({
    field: { b_id: "g1", b_area: 2, b_bufferstrip: false },
    cultivations: [
      {
        b_lu: `grass${year}`,
        b_lu_catalogue: "nl_265",
        b_lu_name: "Grasland, blijvend",
        b_lu_croprotation: "grass",
        m_cropresidue: false,
        b_lu_start: new Date(2020, 0, 1),
        b_lu_end: null,
      },
    ],
    harvests: [],
    soilAnalyses: [{ a_p_ox: 12, a_fe_ox: 29, a_al_ox: 36, b_soiltype_agr: "dekzand" }],
    fertilizerApplications: [
      { p_app_id: `a${year}`, p_id_catalogue: "manure", p_app_amount: 30000 },
    ] as PhosphateBalanceInput["fields"][number]["fertilizerApplications"],
    ...(grazing ? { grazing } : {}),
  })
  const timeFrame = { start: new Date(2025, 0, 1), end: new Date(2025, 11, 31, 23, 59, 59, 999) }
  // The P₂O₅ excreted and grass eaten of a grazing, from the shared grazing activity
  const activityTotals = (year: number) => {
    const { activity } = calculateGrazingActivity({
      field: { b_id: "g1", b_area: 2 },
      ...grazingInput(`grazing${year}`, `${year}-05-01`, `${year}-05-10`),
      timeFrame: { start: new Date(year, 0, 1), end: new Date(year, 11, 31, 23, 59, 59, 999) },
    })
    return {
      p2o5Excreted: activity.reduce((sum, a) => sum + a.p2o5Excreted.toNumber(), 0),
      grassIntake: activity.reduce((sum, a) => sum + a.grassIntake.toNumber(), 0),
    }
  }
  const shared = activityTotals(2025)
  const calculate = (
    fieldInput: PhosphateBalanceInput["fields"][number],
    history?: { timeFrame: { start: Date; end: Date }; fieldInput: typeof fieldInput }[],
  ) =>
    calculatePhosphateBalanceField({
      fieldInput,
      fertilizerDetails: input.fertilizerDetails,
      cultivationDetails: grassDetails,
      timeFrame,
      ...(history ? { history } : {}),
    })

  it("should add the excreta to the supply and the grass eaten to the removal", () => {
    const without = calculate(grassField(2025))
    const result = calculate(
      grassField(2025, grazingInput("grazing2025", "2025-05-01", "2025-05-10")),
    )
    const supply = shared.p2o5Excreted
    const intake = shared.grassIntake
    expect(supply).toBeGreaterThan(0)
    expect(result.supply.grazing.total).toBeCloseTo(supply, 2)
    expect(result.supply.grazing.grazings.map((g) => g.id)).toEqual(["grazing2025"])
    // Grass eaten × P2O5 content of fresh grass of the KringloopWijzer (4.4 g P × 2.291 per kg DM)
    expect(result.removal.grazing.total).toBeCloseTo((-intake * 4.4 * 2.291) / 1000, 2)
    expect(result.supply.total).toBeCloseTo(without.supply.total + supply, 1)
    expect(result.removal.total).toBeCloseTo(
      without.removal.total - (intake * 4.4 * 2.291) / 1000,
      1,
    )
    expect(result.balance).toBeCloseTo(without.balance + supply - (intake * 4.4 * 2.291) / 1000, 1)
    expect(result.grazing?.incompleteRecords).toEqual([])
    // The long-term balance of this year only includes grazing
    expect(result.long_term.balance).toBeCloseTo(result.balance, 1)
  })

  it("should count grazing only on the days the field exists", () => {
    const closed = grazingInput("grazing2025", "2025-05-01", "2025-05-10")
    const open = { ...closed, grazings: [{ ...closed.grazings[0], l_grazing_end: null }] }
    const endedField = grassField(2025, open)
    // An open grazing on a field that ends on the last day of the grazing above
    const result = calculate({
      ...endedField,
      field: { ...endedField.field, b_end: new Date(2025, 4, 10) },
    })
    const supply = shared.p2o5Excreted
    const intake = shared.grassIntake
    expect(result.supply.grazing.total).toBeCloseTo(supply, 2)
    expect(result.removal.grazing.total).toBeCloseTo((-intake * 4.4 * 2.291) / 1000, 2)
  })

  it("should give zero grazing terms and no grazing information without grazing input", () => {
    const result = calculate(grassField(2025))
    expect(result.supply.grazing).toEqual({ total: 0, grazings: [] })
    expect(result.removal.grazing).toEqual({ total: 0, grazings: [] })
    expect(result).not.toHaveProperty("grazing")
  })

  it("should not count the grass eaten when the default removal of grassland is used in an earlier year", () => {
    const past = (year: number, grazed: boolean) => ({
      timeFrame: { start: new Date(year, 0, 1), end: new Date(year, 11, 31, 23, 59, 59, 999) },
      fieldInput: grassField(
        year,
        grazed ? grazingInput(`grazing${year}`, `${year}-05-01`, `${year}-05-10`) : undefined,
      ),
    })
    const withoutGrazing = calculate(grassField(2025), [past(2023, false)])
    const withGrazing = calculate(grassField(2025), [past(2023, true)])
    // 2023 has no registered harvest: its default grassland removal includes the grass eaten, so
    // only the excreta of the grazing are added, averaged over the 2 years
    const pastSupply = activityTotals(2023).p2o5Excreted
    expect(withGrazing.long_term.years).toEqual([2023, 2025])
    expect(withGrazing.long_term.balance).toBeCloseTo(
      withoutGrazing.long_term.balance + pastSupply / 2,
      1,
    )
  })

  it("should count an earlier year with only registered grazing in the long-term average", () => {
    const pastTimeFrame = {
      start: new Date(2023, 0, 1),
      end: new Date(2023, 11, 31, 23, 59, 59, 999),
    }
    const onlyCrop = { ...grassField(2023), fertilizerApplications: [] }
    const onlyGrazing = {
      ...grassField(2023, grazingInput("grazing2023", "2023-05-01", "2023-05-10")),
      fertilizerApplications: [],
    }
    expect(
      calculate(grassField(2025), [{ timeFrame: pastTimeFrame, fieldInput: onlyCrop }]).long_term
        .years,
    ).toEqual([2025])
    expect(
      calculate(grassField(2025), [{ timeFrame: pastTimeFrame, fieldInput: onlyGrazing }]).long_term
        .years,
    ).toEqual([2023, 2025])
  })

  it("should not count an earlier year whose only grazing gets no terms", () => {
    const pastTimeFrame = {
      start: new Date(2023, 0, 1),
      end: new Date(2023, 11, 31, 23, 59, 59, 999),
    }
    // A goat herd: no grazing defaults, so the grazing is skipped and adds no data
    const goats = grazingInput("goats2023", "2023-05-01", "2023-05-10")
    const onlyGoats = {
      ...grassField(2023, {
        ...goats,
        herds: goats.herds.map((herd) => ({ ...herd, l_id_category: "rvo_975" })),
      }),
      fertilizerApplications: [],
    }
    const result = calculate(grassField(2025), [
      { timeFrame: pastTimeFrame, fieldInput: onlyGoats },
    ])
    expect(result.long_term.years).toEqual([2025])
    // 2023 is among the years without data (the other earlier years have no input at all)
    expect(result.long_term.warnings).toContain(
      "Voor 2021, 2022, 2023 en 2024 zijn geen gegevens geregistreerd die meetellen in de balans (bemesting, oogst of beweiding met berekende aanvoer): de trend gebruikt alleen de balans van 2025. Voeg de bemesting en oogsten van eerdere jaren toe voor een gemiddelde balans over de vruchtwisseling.",
    )
  })

  it("should average the grazing terms of the fields per ha for the farm", async () => {
    const result = await calculatePhosphateBalance(mockFdm, {
      ...input,
      cultivationDetails: [...input.cultivationDetails, ...grassDetails],
      fields: [
        input.fields[0],
        grassField(2025, grazingInput("grazing2025", "2025-05-01", "2025-05-10")),
      ],
    })
    // f1 (10 ha) without grazing, g1 (2 ha) with grazing
    const grazed = result.fields[1].balance
    expect(result.terms.supply.grazing).toBeCloseTo(
      ((grazed?.supply.grazing.total ?? 0) * 2) / 12,
      2,
    )
    expect(result.terms.removal.grazing).toBeCloseTo(
      ((grazed?.removal.grazing.total ?? 0) * 2) / 12,
      2,
    )
  })
})

describe("determinePhosphateFrame", () => {
  it("should follow the P-AL bands of class Goed (35–45)", () => {
    expect(determinePhosphateFrame(20, 20)).toEqual({
      name: "opbouwen",
      a_p_al: 20,
      target_balance_min: 20,
    })
    expect(determinePhosphateFrame(40, 20).name).toBe("onderhouden")
    expect(determinePhosphateFrame(30, 20).name).toBe("opbouwen")
    expect(determinePhosphateFrame(50, 20)).toEqual({
      name: "afbouwen",
      a_p_al: 50,
      target_balance_min: null,
    })
    expect(determinePhosphateFrame(null, 20).name).toBeNull()
  })
})

describe("calculatePhosphateBalance", () => {
  it("should average the fields per ha and exclude buffer strips", async () => {
    const result = await calculatePhosphateBalance(mockFdm, input)
    expect(result.fields).toHaveLength(2)
    expect(result.balance).toBeCloseTo(20.2 + LEACHING, 2)
    // Only the field of 10 ha counts; the buffer strip is left out
    expect(result.leaching).toBe(LEACHING)
    expect(result.terms.supply.manure).toBeCloseTo(42)
    expect(result.terms.supply.deposition).toBeCloseTo(0.7)
    expect(result.terms.removal.harvests).toBeCloseTo(-40)
    expect(result.hasErrors).toBe(false)
    expect(result.fieldErrorMessages).toEqual([])
  })

  it("should report a failing field without failing the farm", async () => {
    const result = await calculatePhosphateBalance(mockFdm, {
      ...input,
      fields: [
        input.fields[0],
        {
          ...input.fields[0],
          field: { b_id: "f2", b_area: 5, b_bufferstrip: false },
          fertilizerApplications: [
            { p_app_id: "a3", p_id_catalogue: "unknown", p_app_amount: 10 },
          ] as PhosphateBalanceInput["fields"][number]["fertilizerApplications"],
        },
      ],
    })
    expect(result.hasErrors).toBe(true)
    expect(result.fields[1].errorMessage).toMatch(/no fertilizerDetails/)
    // Only f1 counts in the farm average
    expect(result.balance).toBeCloseTo(20.2 + LEACHING, 2)
  })

  it("should return an error when there are no fields", async () => {
    const result = await calculatePhosphateBalance(mockFdm, { ...input, fields: [] })
    expect(result.errorMessage).toBe("No fields in input")
    expect(result.balance).toBe(0)
  })

  it("should not calculate excluded fields and keep the order of the fields", async () => {
    const result = await calculatePhosphateBalance(mockFdm, {
      ...input,
      fields: [input.fields[1], input.fields[0]],
    })
    expect(result.fields.map((f) => f.b_id)).toEqual(["strip", "f1"])
    expect(result.fields[0]).toEqual({
      b_id: "strip",
      b_area: 1,
      b_bufferstrip: true,
      exclusion: expect.any(String),
    })
    expect(result.fields[1].balance?.balance).toBeCloseTo(20.2 + LEACHING, 2)
  })
})

describe("calculatePhosphateBalancesFieldToFarm", () => {
  it("should return zeros when no field has an area", () => {
    const result = calculatePhosphateBalancesFieldToFarm(
      [{ b_id: "f", b_area: 0, b_bufferstrip: false }],
      false,
      [],
    )
    expect(result.balance).toBe(0)
    expect(result.supply).toBe(0)
    expect(result.removal).toBe(0)
    expect(result.leaching).toBe(0)
  })
})
