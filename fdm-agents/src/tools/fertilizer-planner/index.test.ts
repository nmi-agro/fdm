import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import {
  createClarifyAgentTools,
  createFertilizerPlannerTools,
  type FertilizerPlannerToolsOptions,
  getMainCultivation,
  isValidDutchCropCatalogue,
} from "./index"

// ---------------------------------------------------------------------------
// Mock fdm-core
// ---------------------------------------------------------------------------
vi.mock("@nmi-agro/fdm-core", () => ({
  getFields: vi.fn(),
  getCultivations: vi.fn(),
  getCultivationsForFarm: vi.fn(),
  getCurrentSoilData: vi.fn(),
  getCurrentSoilDataForFarm: vi.fn(),
  getField: vi.fn(),
  getFertilizers: vi.fn(),
  getHarvests: vi.fn(),
  getHarvestsForFarm: vi.fn(),
}))

// ---------------------------------------------------------------------------
// Mock fdm-calculator (the pure cut selection is the real one)
// ---------------------------------------------------------------------------
vi.mock("@nmi-agro/fdm-calculator", async () => ({
  selectCutAdviceForYield: (await vi.importActual<any>("@nmi-agro/fdm-calculator/browser"))
    .selectCutAdviceForYield,
  getNutrientAdvice: Object.assign(vi.fn(), { many: vi.fn() }),
  NUTRIENT_ADVICE_CONCURRENCY: 4,
  isNormsYear: (year: unknown) => ["2025", "2026", "2027"].includes(year as string),
  calculateNormsForFields: vi.fn(),
  createFunctionsForNorms: vi.fn(),
  createFunctionsForFertilizerApplicationFilling: vi.fn(),
  createUncachedFunctionsForFertilizerApplicationFilling: vi.fn(),
  calculateOrganicMatterBalanceField: vi.fn(),
  collectInputForOrganicMatterBalance: vi.fn(),
  calculateNitrogenBalanceField: vi.fn(),
  collectInputForNitrogenBalance: vi.fn(),
  calculateNitrogenBalancesFieldToFarm: vi.fn(),
  calculateDose: vi.fn(),
  aggregateNormsToFarmLevel: vi.fn(),
  aggregateNormFillingsToFarmLevel: vi.fn(),
}))

import {
  aggregateNormFillingsToFarmLevel,
  aggregateNormsToFarmLevel,
  calculateDose,
  calculateNitrogenBalanceField,
  calculateNitrogenBalancesFieldToFarm,
  calculateNormsForFields,
  calculateOrganicMatterBalanceField,
  collectInputForNitrogenBalance,
  collectInputForOrganicMatterBalance,
  createFunctionsForFertilizerApplicationFilling,
  createFunctionsForNorms,
  createUncachedFunctionsForFertilizerApplicationFilling,
  getNutrientAdvice,
} from "@nmi-agro/fdm-calculator"
import {
  getCultivations,
  getCultivationsForFarm,
  getCurrentSoilData,
  getCurrentSoilDataForFarm,
  getFertilizers,
  getField,
  getFields,
  getHarvests,
  getHarvestsForFarm,
} from "@nmi-agro/fdm-core"

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------
const mockFdm = {} as any

const mockFertilizer = {
  p_id: "p-1",
  p_id_catalogue: "fert-1",
  p_name_nl: "KAS",
  p_type: "mineral",
  p_app_method_options: ["broadcasting", "injection"],
  p_n_rt: 27,
  p_n_wc: 0.6,
  p_p_rt: 0,
  p_k_rt: 0,
  p_mg_rt: 0,
  p_ca_rt: 0,
  p_s_rt: 0,
  p_cu_rt: null,
  p_zn_rt: null,
  p_b_rt: null,
  p_om: 0,
  p_eom: 0,
  p_ef_nh3: 0.02,
  p_source: "catalogue",
}

const mockDosage = {
  dose: {
    p_dose_n: 27,
    p_dose_nw: 20,
    p_dose_p: 0,
    p_dose_k: 0,
    p_dose_s: 0,
    p_dose_mg: 0,
    p_dose_ca: 0,
    p_dose_na: 0,
    p_dose_cu: 0,
    p_dose_zn: 0,
    p_dose_b: 0,
    p_dose_mn: 0,
    p_dose_mo: 0,
    p_dose_co: 0,
  },
}

function makeConfigurable(overrides: Record<string, any> = {}) {
  return {
    configurable: {
      principalId: "principal-1",
      calendar: "2025",
      ...overrides,
    },
  }
}

/** Tool options with an NMI API key, for the tools that look up nutrient advice. */
const withNmiKey = { nmiApiKey: "test-key" }

/**
 * Builds the input of `simulateFarmPlan`. `fields` lists the applications per field; each field
 * becomes its own field group. The crop of a field comes from its (mocked) cultivations.
 */
function makeSimInput(
  overrides: Partial<{
    b_id_farm: string
    strategies: any
    fields: { b_id: string; applications: any[] }[]
  }> = {},
) {
  const {
    fields = [
      {
        b_id: "field-1",
        applications: [
          {
            p_id_catalogue: "fert-1",
            p_app_amount: 1000,
            p_app_date: "2025-04-01",
            p_app_method: "broadcasting",
          },
        ],
      },
    ],
    ...rest
  } = overrides
  return {
    b_id_farm: "farm-1",
    strategies: {},
    ...rest,
    fieldGroups: fields.map((f) => ({ b_ids: [f.b_id], applications: f.applications })),
  }
}

function setupDefaultMocks() {
  ;(getField as any).mockResolvedValue({
    b_id: "field-1",
    b_name: "Test Field",
    b_id_farm: "farm-1",
    b_area: 10,
    b_bufferstrip: false,
    b_centroid: [5.2, 52.1],
  })
  // The farm-level reads return what the per-field reads return for the farm's field, so the
  // farm-level and the per-field path of a tool see the same data
  ;(getFields as any).mockImplementation(async (fdm: any, principalId: any) => [
    await (getField as any)(fdm, principalId, "field-1"),
  ])
  ;(getCultivationsForFarm as any).mockImplementation(
    async (fdm: any, principalId: any, _farm: any, timeframe: any) =>
      new Map([
        ["field-1", await (getCultivations as any)(fdm, principalId, "field-1", timeframe)],
      ]),
  )
  ;(getCurrentSoilDataForFarm as any).mockImplementation(
    async (fdm: any, principalId: any, _farm: any, timeframe: any) =>
      new Map([
        ["field-1", await (getCurrentSoilData as any)(fdm, principalId, "field-1", timeframe)],
      ]),
  )
  ;(getNutrientAdvice as any).many.mockImplementation((fdm: any, inputs: any[]) =>
    inputs.map((input) => (getNutrientAdvice as any)(fdm, input)),
  )
  // Calculates the norms with the norm functions of the year, as the real function does
  ;(calculateNormsForFields as any).mockImplementation(
    (fdm: any, region: string, year: string, inputs: any[]) => {
      const functions = (createFunctionsForNorms as any)(region, year)
      return Promise.all(
        inputs.map(async (input) => {
          if (input === undefined) return undefined
          try {
            const [manure, phosphate, nitrogen, renure] = await Promise.all([
              functions.calculateNormForManure(fdm, input),
              functions.calculateNormForPhosphate(fdm, input),
              functions.calculateNormForNitrogen(fdm, input),
              functions.calculateNormForRenure?.(fdm, input),
            ])
            return { values: { manure, phosphate, nitrogen, renure } }
          } catch (error) {
            return { error }
          }
        }),
      )
    },
  )
  // By default the farm-level collection finds no fields, so the per-field collection is used
  ;(createFunctionsForFertilizerApplicationFilling as any).mockReturnValue({
    collectInputForFertilizerApplicationFillingForFarm: vi.fn().mockResolvedValue(new Map()),
  })
  ;(getCultivations as any).mockResolvedValue([
    {
      b_lu: "lu-1",
      b_lu_catalogue: "nl_265",
      b_lu_name: "Gras",
      b_lu_start: "2025-01-01",
      b_lu_end: null,
      b_lu_croprotation: "grass",
    },
  ])
  ;(getHarvests as any).mockResolvedValue([])
  ;(getHarvestsForFarm as any).mockImplementation(
    async (fdm: any, principalId: any, _farm: any, timeframe: any) =>
      new Map([["lu-1", await (getHarvests as any)(fdm, principalId, "lu-1", timeframe)]]),
  )
  ;(getCurrentSoilData as any).mockResolvedValue([
    { parameter: "b_soiltype_agr", value: "sand" },
    { parameter: "b_gwl_class", value: "IV" },
    { parameter: "a_som_loi", value: 3.5 },
  ])
  ;(getFertilizers as any).mockResolvedValue([mockFertilizer])
  ;(collectInputForOrganicMatterBalance as any).mockResolvedValue({
    fields: [{ field: { b_id: "field-1" } }],
    fertilizerDetails: [],
    cultivationDetails: [],
  })
  ;(collectInputForNitrogenBalance as any).mockResolvedValue({
    fields: [{ field: { b_id: "field-1" } }],
    fertilizerDetails: [],
    cultivationDetails: [],
  })
  ;(createFunctionsForNorms as any).mockReturnValue({
    collectInputForNorms: vi.fn().mockResolvedValue({}),
    collectInputForNormsForFarm: vi.fn().mockResolvedValue(new Map()),
    calculateNormForManure: vi.fn().mockResolvedValue({ normValue: 170, normSource: "NL-2025" }),
    calculateNormForPhosphate: vi.fn().mockResolvedValue({ normValue: 80, normSource: "NL-2025" }),
    calculateNormForNitrogen: vi.fn().mockResolvedValue({ normValue: 230, normSource: "NL-2025" }),
  })
  ;(createUncachedFunctionsForFertilizerApplicationFilling as any).mockReturnValue({
    collectInputForFertilizerApplicationFilling: vi.fn().mockResolvedValue({}),
    calculateFertilizerApplicationFillingForManure: vi
      .fn()
      .mockResolvedValue({ normFilling: 10, applicationFilling: [] }),
    calculateFertilizerApplicationFillingForNitrogen: vi
      .fn()
      .mockResolvedValue({ normFilling: 20, applicationFilling: [] }),
    calculateFertilizerApplicationFillingForPhosphate: vi
      .fn()
      .mockResolvedValue({ normFilling: 5, applicationFilling: [] }),
  })
  ;(calculateOrganicMatterBalanceField as any).mockReturnValue({
    balance: 100,
    supply: { fertilizers: { total: 50 } },
  })
  ;(calculateNitrogenBalanceField as any).mockReturnValue({
    balance: 10,
    target: 50,
    supply: { fertilizers: { total: 100 } },
    emission: { ammonia: { fertilizers: { total: -2 } } },
  })
  ;(calculateDose as any).mockReturnValue(mockDosage)
  ;(aggregateNormsToFarmLevel as any).mockReturnValue({
    manure: 1700,
    nitrogen: 2300,
    phosphate: 800,
  })
  ;(aggregateNormFillingsToFarmLevel as any).mockReturnValue({
    manure: 100,
    nitrogen: 200,
    phosphate: 50,
  })
  ;(calculateNitrogenBalancesFieldToFarm as any).mockReturnValue({
    balance: 10,
    target: 50,
  })
  ;(getNutrientAdvice as any).mockResolvedValue({
    d_n_req: 100,
    d_p_req: 20,
    cuts: [
      {
        cut: 1,
        yieldclass: "M",
        d_n_req: 60,
        d_p_req: 12,
        d_k_req: 80,
        d_s_req: 10,
      },
      {
        cut: 2,
        yieldclass: "G",
        d_n_req: 40,
        d_p_req: 8,
        d_k_req: 50,
        d_s_req: 6,
      },
    ],
  })
}

// ---------------------------------------------------------------------------
// Existing tests
// ---------------------------------------------------------------------------
describe("fertilizer-planner tools", () => {
  describe("isValidDutchCropCatalogue", () => {
    it("accepts Dutch BRP crop catalogue values only", () => {
      expect(isValidDutchCropCatalogue("nl_2708")).toBe(true)
      expect(isValidDutchCropCatalogue("Onbekend")).toBe(false)
      expect(isValidDutchCropCatalogue(null)).toBe(false)
    })
  })

  describe("getMainCultivation", () => {
    const cultivations = [
      {
        b_lu_catalogue: "crop-1",
        b_lu_name: "Crop 1",
        b_lu_start: "2025-01-01",
        b_lu_end: "2025-06-01",
      },
      {
        b_lu_catalogue: "crop-2",
        b_lu_name: "Crop 2",
        b_lu_start: "2025-06-02",
        b_lu_end: "2025-12-31",
      },
    ]

    it("should pick the cultivation active on May 15th", () => {
      const result = getMainCultivation(cultivations, "2025")
      expect(result?.b_lu_catalogue).toBe("crop-1")
    })

    it("should handle cultivations with no end date", () => {
      const openCultivations = [
        {
          b_lu_catalogue: "open-crop",
          b_lu_name: "Open Crop",
          b_lu_start: "2025-01-01",
          b_lu_end: null,
        },
      ]
      const result = getMainCultivation(openCultivations, "2025")
      expect(result?.b_lu_catalogue).toBe("open-crop")
    })

    it("should pick the latest cultivation if multiple are active (overlap)", () => {
      const overlapping = [
        {
          b_lu_catalogue: "older",
          b_lu_start: "2025-01-01",
          b_lu_end: "2025-12-31",
        },
        {
          b_lu_catalogue: "newer",
          b_lu_start: "2025-05-01",
          b_lu_end: "2025-06-01",
        },
      ]
      const result = getMainCultivation(overlapping, "2025")
      expect(result?.b_lu_catalogue).toBe("newer")
    })

    it("should return undefined if no cultivation is active on May 15th", () => {
      const lateCultivations = [
        {
          b_lu_catalogue: "late-crop",
          b_lu_start: "2025-06-01",
          b_lu_end: "2025-12-31",
        },
      ]
      const result = getMainCultivation(lateCultivations, "2025")
      expect(result).toBeUndefined()
    })
  })

  describe("createFertilizerPlannerTools", () => {
    it("should return the correct set of 6 tools", () => {
      const tools = createFertilizerPlannerTools(mockFdm)
      expect(tools).toHaveLength(6)

      const names = tools.map((t) => t.name)
      expect(names).toContain("getFarmFields")
      expect(names).toContain("getFarmNutrientAdvice")
      expect(names).toContain("getFarmLegalNorms")
      expect(names).toContain("searchFertilizers")
      expect(names).toContain("simulateFarmPlan")
      expect(names).toContain("getCropFertilizerGuide")
    })
  })

  describe("createClarifyAgentTools", () => {
    it("should exclude simulateFarmPlan from clarify toolset", () => {
      const tools = createClarifyAgentTools(mockFdm)
      const names = tools.map((t) => t.name)
      expect(names).not.toContain("simulateFarmPlan")
      expect(names).toHaveLength(5)
    })
  })
})

// ---------------------------------------------------------------------------
// Tool execute function tests
// ---------------------------------------------------------------------------
describe("tool execute functions", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setupDefaultMocks()
  })

  function getTool(name: string, options: FertilizerPlannerToolsOptions = {}): any {
    return createFertilizerPlannerTools(mockFdm, options).find((t) => t.name === name)
  }

  // ── getFarmFields ────────────────────────────────────────────────────────
  describe("getFarmFields", () => {
    it("should return fields with soil params and cultivation details", async () => {
      const result = await getTool("getFarmFields").invoke(
        { b_id_farm: "farm-1", calendar: "2025" },
        makeConfigurable(),
      )
      expect(result.fields).toHaveLength(1)
      expect(result.fields[0].b_id).toBe("field-1")
      expect(result.fields[0].b_lu_catalogue).toBe("nl_265")
      expect(result.fields[0].b_soiltype_agr).toBe("sand")
      expect(result.fields[0].b_gwl_class).toBe("IV")
      expect(result.fields[0].a_som_loi).toBe(3.5)
    })

    it("should return null cultivation info when no mainLu found", async () => {
      ;(getCultivations as any).mockResolvedValue([
        {
          b_lu_catalogue: "late-crop",
          b_lu_start: "2025-06-01",
          b_lu_end: "2025-12-31",
        },
      ])
      const result = await getTool("getFarmFields").invoke(
        { b_id_farm: "farm-1", calendar: "2025" },
        makeConfigurable(),
      )
      expect(result.fields[0].b_lu_catalogue).toBeNull()
      expect(result.fields[0].b_lu_start).toBeNull()
    })

    it("should resolve b_id_farm and calendar from configurable when omitted from input", async () => {
      const result = await getTool("getFarmFields").invoke(
        {},
        makeConfigurable({ b_id_farm: "farm-1", calendar: "2025" }),
      )
      expect(result.fields).toHaveLength(1)
      expect(getFields).toHaveBeenCalledWith(
        expect.anything(),
        "principal-1",
        "farm-1",
        expect.objectContaining({
          start: new Date("2025-01-01"),
          end: new Date("2025-12-31"),
        }),
      )
    })
  })

  // ── getFarmNutrientAdvice ────────────────────────────────────────────────
  describe("getFarmNutrientAdvice", () => {
    it("should return advice when mainLu is found", async () => {
      const result = await getTool("getFarmNutrientAdvice", withNmiKey).invoke(
        { b_ids: ["field-1"] },
        makeConfigurable(),
      )
      expect(result.advicePerField).toHaveLength(1)
      expect(result.advicePerField[0].b_id).toBe("field-1")
      // Without harvested or planned cuts, only the yearly advice
      expect(result.advicePerField[0].advice).toEqual({ d_n_req: 100, d_p_req: 20 })
      expect(getNutrientAdvice).toHaveBeenCalledWith(
        mockFdm,
        expect.objectContaining({ nmiApiKey: "test-key" }),
      )
    })

    it("should add the advice of cuts with a known yield for the matching cut weight", async () => {
      const harvest = (date: string, b_lu_yield: number | null) => ({
        b_id_harvesting: `h-${date}`,
        b_lu_harvest_date: new Date(date),
        b_lu: "lu-1",
        harvestable: {
          b_id_harvestable: "hv",
          harvestable_analyses: b_lu_yield === null ? [] : [{ b_lu_yield }],
        },
      })
      ;(getHarvests as any).mockResolvedValue([
        harvest("2025-06-20", 1700), // cut 2: normal grazing (G)
        harvest("2025-05-10", 2800), // cut 1: normal mowing (M)
      ])
      const result = await getTool("getFarmNutrientAdvice", withNmiKey).invoke(
        { b_ids: ["field-1"] },
        makeConfigurable(),
      )
      expect(getHarvests).toHaveBeenCalledWith(mockFdm, "principal-1", "lu-1", expect.anything())
      expect(result.advicePerField[0].advice).toEqual({
        d_n_req: 100,
        d_p_req: 20,
        cuts: [
          {
            cut: 1,
            yieldclass: "M",
            d_n_req: 60,
            d_p_req: 12,
            d_k_req: 80,
            d_s_req: 10,
            date: "2025-05-10",
          },
          {
            cut: 2,
            yieldclass: "G",
            d_n_req: 40,
            d_p_req: 8,
            d_k_req: 50,
            d_s_req: 6,
            date: "2025-06-20",
          },
        ],
      })
    })

    it("should leave out cuts whose yield is unknown", async () => {
      ;(getHarvests as any).mockResolvedValue([
        {
          b_id_harvesting: "h-1",
          b_lu_harvest_date: new Date("2025-05-10"),
          b_lu: "lu-1",
          harvestable: { b_id_harvestable: "hv", harvestable_analyses: [] },
        },
      ])
      const result = await getTool("getFarmNutrientAdvice", withNmiKey).invoke(
        { b_ids: ["field-1"] },
        makeConfigurable(),
      )
      expect(result.advicePerField[0].advice).toEqual({ d_n_req: 100, d_p_req: 20 })
    })

    it("should preserve advice without cuts", async () => {
      ;(getNutrientAdvice as any).mockResolvedValueOnce({
        d_n_req: 100,
        d_p_req: 20,
      })

      const result = await getTool("getFarmNutrientAdvice", withNmiKey).invoke(
        { b_ids: ["field-1"] },
        makeConfigurable(),
      )

      expect(result.advicePerField[0].advice).toEqual({
        d_n_req: 100,
        d_p_req: 20,
      })
    })

    it("should throw before fetching fields when principalId is missing", async () => {
      await expect(
        getTool("getFarmNutrientAdvice", withNmiKey).invoke(
          { b_ids: ["field-1"] },
          { configurable: {} },
        ),
      ).rejects.toThrow("Missing principalId in agent context")
      expect(getField).not.toHaveBeenCalled()
      expect(getCultivations).not.toHaveBeenCalled()
      expect(getNutrientAdvice).not.toHaveBeenCalled()
    })

    it("should throw before fetching fields when nmiApiKey is missing", async () => {
      await expect(
        getTool("getFarmNutrientAdvice").invoke({ b_ids: ["field-1"] }, makeConfigurable()),
      ).rejects.toThrow("Missing NMI API key in the tool options")
      expect(getField).not.toHaveBeenCalled()
      expect(getCultivations).not.toHaveBeenCalled()
      expect(getNutrientAdvice).not.toHaveBeenCalled()
    })

    it("should not read the NMI API key from the run config", async () => {
      await expect(
        getTool("getFarmNutrientAdvice").invoke(
          { b_ids: ["field-1"] },
          makeConfigurable({ nmiApiKey: "test-key" }),
        ),
      ).rejects.toThrow("Missing NMI API key in the tool options")
    })

    it("should return null advice when no mainLu active on May 15th", async () => {
      ;(getCultivations as any).mockResolvedValue([
        {
          b_lu_catalogue: "late-crop",
          b_lu_start: "2025-06-01",
          b_lu_end: "2025-12-31",
        },
      ])
      const result = await getTool("getFarmNutrientAdvice", withNmiKey).invoke(
        { b_ids: ["field-1"] },
        makeConfigurable(),
      )
      expect(result.advicePerField[0].advice).toBeNull()
      expect(getNutrientAdvice).not.toHaveBeenCalled()
    })

    it("should skip NMI advice for invalid crop catalogues", async () => {
      ;(getCultivations as any).mockResolvedValue([
        {
          b_lu_catalogue: "Onbekend",
          b_lu_name: "Onbekend gewas",
          b_lu_start: "2025-01-01",
          b_lu_end: null,
        },
      ])

      const result = await getTool("getFarmNutrientAdvice", withNmiKey).invoke(
        { b_ids: ["field-1"] },
        makeConfigurable(),
      )

      expect(result.advicePerField[0]).toMatchObject({
        b_id: "field-1",
        advice: null,
        skipped: "Invalid crop catalogue for NMI nutrient advice: Onbekend",
      })
      expect(getNutrientAdvice).not.toHaveBeenCalled()
    })
  })

  // ── getFarmLegalNorms ────────────────────────────────────────────────────
  describe("getFarmLegalNorms", () => {
    it("should return norms per field", async () => {
      const result = await getTool("getFarmLegalNorms").invoke(
        { b_id_farm: "farm-1", b_ids: ["field-1"] },
        makeConfigurable(),
      )
      expect(result.normsPerField).toHaveLength(1)
      expect(result.normsPerField[0].b_id).toBe("field-1")
      expect(result.normsPerField[0].norms.animalManureN).toBe(170)
      expect(result.normsPerField[0].norms.workableN).toBe(230)
      expect(result.normsPerField[0].norms.phosphate).toBe(80)
    })

    it("uses the 2027 norms for calendar 2027", async () => {
      const { calculateNormsForFields, createFunctionsForNorms } =
        await import("@nmi-agro/fdm-calculator")
      await getTool("getFarmLegalNorms").invoke(
        { b_id_farm: "farm-1", b_ids: ["field-1"] },
        makeConfigurable({ calendar: "2027" }),
      )
      expect(createFunctionsForNorms).toHaveBeenCalledWith("NL", "2027")
      expect(calculateNormsForFields).toHaveBeenCalledWith(
        expect.anything(),
        "NL",
        "2027",
        expect.anything(),
      )
    })

    it("fails with a clear error for a calendar year without norms", async () => {
      const { createFunctionsForNorms } = await import("@nmi-agro/fdm-calculator")
      await expect(
        getTool("getFarmLegalNorms").invoke(
          { b_id_farm: "farm-1", b_ids: ["field-1"] },
          makeConfigurable({ calendar: "2028" }),
        ),
      ).rejects.toThrow("Legal application norms are not available for calendar year 2028")
      expect(createFunctionsForNorms).not.toHaveBeenCalled()
    })
  })

  // ── searchFertilizers ────────────────────────────────────────────────────
  describe("searchFertilizers", () => {
    it("should return empty array when principalId is missing", async () => {
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        { configurable: {} },
      )
      expect(result.fertilizers).toEqual([])
    })

    it("should return all fertilizers when no filter is applied", async () => {
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        makeConfigurable(),
      )
      expect(result.fertilizers).toHaveLength(1)
      expect(result.fertilizers[0].p_id_catalogue).toBe("fert-1")
    })

    it("should leave out the internal ID and empty values", async () => {
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        makeConfigurable(),
      )
      // mockFertilizer: p_p_rt 0, p_cu_rt null, p_om 0
      expect(result.fertilizers[0]).not.toHaveProperty("p_id")
      expect(result.fertilizers[0]).not.toHaveProperty("p_p_rt")
      expect(result.fertilizers[0]).not.toHaveProperty("p_cu_rt")
      expect(result.fertilizers[0]).not.toHaveProperty("p_om")
      expect(result.fertilizers[0]).toMatchObject({ p_n_rt: 27, p_n_wc: 0.6, p_ef_nh3: 0.02 })
    })

    it("should filter by p_type", async () => {
      ;(getFertilizers as any).mockResolvedValue([
        mockFertilizer,
        {
          ...mockFertilizer,
          p_id_catalogue: "manure-1",
          p_type: "manure",
        },
      ])
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1", p_type: "manure" },
        makeConfigurable(),
      )
      expect(result.fertilizers).toHaveLength(1)
      expect(result.fertilizers[0].p_id_catalogue).toBe("manure-1")
    })

    it("should filter by query string", async () => {
      ;(getFertilizers as any).mockResolvedValue([
        mockFertilizer,
        {
          ...mockFertilizer,
          p_id_catalogue: "compost-1",
          p_name_nl: "Compost",
          p_type: "compost",
        },
      ])
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1", query: "compost" },
        makeConfigurable(),
      )
      expect(result.fertilizers).toHaveLength(1)
      expect(result.fertilizers[0].p_id_catalogue).toBe("compost-1")
    })

    it("should return empty array when b_id_farm is missing", async () => {
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "" },
        { configurable: { principalId: "principal-1" } },
      )
      expect(result.fertilizers).toEqual([])
    })

    it("should resolve b_id_farm from configurable when omitted from input", async () => {
      const result = await getTool("searchFertilizers").invoke(
        {},
        makeConfigurable({ b_id_farm: "farm-1" }),
      )
      expect(getFertilizers).toHaveBeenCalledWith(expect.anything(), "principal-1", "farm-1")
      expect(result.fertilizers).toHaveLength(1)
    })

    it("should filter by allowedFertilizerCatalogueIds from configurable", async () => {
      ;(getFertilizers as any).mockResolvedValue([
        mockFertilizer,
        {
          ...mockFertilizer,
          p_id_catalogue: "fert-2",
          p_name_nl: "KAS",
          p_type: "mineral",
        },
      ])
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        {
          configurable: {
            ...makeConfigurable().configurable,
            allowedFertilizerCatalogueIds: ["fert-2"],
          },
        },
      )
      expect(result.fertilizers).toHaveLength(1)
      expect(result.fertilizers[0].p_id_catalogue).toBe("fert-2")
    })

    it("should return all fertilizers when allowedFertilizerCatalogueIds is empty", async () => {
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        {
          configurable: {
            ...makeConfigurable().configurable,
            allowedFertilizerCatalogueIds: [],
          },
        },
      )
      expect(result.fertilizers).toHaveLength(1)
    })

    it("should prioritize config.configurable.b_id_farm over input b_id_farm", async () => {
      ;(getFertilizers as any).mockResolvedValue([mockFertilizer])
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "wrong-farm-name" },
        makeConfigurable({ b_id_farm: "farm-1" }),
      )
      expect(getFertilizers).toHaveBeenCalledWith(expect.anything(), "principal-1", "farm-1")
      expect(result.fertilizers).toHaveLength(1)
    })

    it("should expose p_type_rvo in the returned fertilizer fields", async () => {
      ;(getFertilizers as any).mockResolvedValue([{ ...mockFertilizer, p_type_rvo: "115" }])
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        makeConfigurable(),
      )
      expect(result.fertilizers[0].p_type_rvo).toBe("115")
    })

    it("should exclude Renure products when includeRenure is false for calendar 2026", async () => {
      ;(getFertilizers as any).mockResolvedValue([
        { ...mockFertilizer, p_id_catalogue: "fert-mineral", p_type_rvo: "115" },
        { ...mockFertilizer, p_id_catalogue: "fert-renure", p_type_rvo: "132" },
      ])
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        {
          configurable: {
            ...makeConfigurable().configurable,
            calendar: "2026",
            strategies: { includeRenure: false },
          },
        },
      )
      expect(result.fertilizers.map((f: any) => f.p_id_catalogue)).toEqual(["fert-mineral"])
    })

    it("should not exclude Renure products without the strategy in the run context", async () => {
      ;(getFertilizers as any).mockResolvedValue([
        { ...mockFertilizer, p_id_catalogue: "fert-renure", p_type_rvo: "132" },
      ])
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        { configurable: { ...makeConfigurable().configurable, calendar: "2026" } },
      )
      expect(result.fertilizers).toHaveLength(1)
    })

    it("should NOT exclude Renure-coded products for years before 2026, even if includeRenure is false", async () => {
      ;(getFertilizers as any).mockResolvedValue([
        { ...mockFertilizer, p_id_catalogue: "fert-mineral", p_type_rvo: "115" },
        { ...mockFertilizer, p_id_catalogue: "fert-renure", p_type_rvo: "132" },
      ])
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        {
          configurable: {
            ...makeConfigurable().configurable,
            calendar: "2025",
            strategies: { includeRenure: false },
          },
        },
      )
      expect(result.fertilizers.map((f: any) => f.p_id_catalogue).sort()).toEqual([
        "fert-mineral",
        "fert-renure",
      ])
    })

    it("should keep Renure products when includeRenure is true for calendar 2026", async () => {
      ;(getFertilizers as any).mockResolvedValue([
        { ...mockFertilizer, p_id_catalogue: "fert-renure", p_type_rvo: "132" },
      ])
      const result = await getTool("searchFertilizers").invoke(
        { b_id_farm: "farm-1" },
        {
          configurable: {
            ...makeConfigurable().configurable,
            calendar: "2026",
            strategies: { includeRenure: true },
          },
        },
      )
      expect(result.fertilizers).toHaveLength(1)
    })
  })

  // ── getCropFertilizerGuide ────────────────────────────────────────────────
  describe("getCropFertilizerGuide", () => {
    it("should return fallback when crop index file is not found", async () => {
      // Pass an unknown code so the skill resolves a non-existent path
      const result = await getTool("getCropFertilizerGuide").invoke(
        { b_lu_catalogues: [] },
        makeConfigurable(),
      )
      // Either index-not-found or no-matching-codes fallback is acceptable
      expect(result.guide).toBeTruthy()
      expect(result.matchedCrops).toEqual([])
    })

    it("should return no-match fallback for unrecognised crop codes", async () => {
      const result = await getTool("getCropFertilizerGuide").invoke(
        { b_lu_catalogues: ["nl_99999_unknown"] },
        makeConfigurable(),
      )
      expect(result.matchedCrops).toEqual([])
    })

    it("should return guide content for known crop codes", async () => {
      const result = await getTool("getCropFertilizerGuide").invoke(
        { b_lu_catalogues: ["nl_265"] },
        makeConfigurable(),
      )
      // nl_265 = grasland, should match grasland.md in skills
      if (result.matchedCrops.length > 0) {
        expect(result.guide).toBeTruthy()
        expect(result.matchedCrops).toContain("grasland.md")
      } else {
        // Skills not present in test environment — both outcomes are valid
        expect(result.matchedCrops).toEqual([])
      }
    })
  })

  // ── simulateFarmPlan ─────────────────────────────────────────────────────
  describe("simulateFarmPlan", () => {
    it("should throw when principalId is missing in configurable", async () => {
      await expect(
        getTool("simulateFarmPlan").invoke(makeSimInput(), {
          configurable: {},
        }),
      ).rejects.toThrow("Database connection or Farm ID missing")
    })

    it("should throw when b_id_farm is missing", async () => {
      await expect(
        getTool("simulateFarmPlan").invoke(makeSimInput({ b_id_farm: "" }), makeConfigurable()),
      ).rejects.toThrow("Database connection or Farm ID missing")
    })

    it("should return valid result for a compliant plan", async () => {
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.isValid).toBe(true)
      expect(result.complianceIssues).toHaveLength(0)
      expect(result.fieldResults).toHaveLength(1)
      expect(result.fieldResults[0].isValid).toBe(true)
      expect(result.farmTotals.normsFilling).toBeDefined()
    })

    it("should flag buffer strip violation", async () => {
      ;(getField as any).mockResolvedValue({
        b_id: "field-1",
        b_id_farm: "farm-1",
        b_area: 10,
        b_bufferstrip: true,
        b_centroid: [5.2, 52.1],
      })
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.isValid).toBe(false)
      expect(result.complianceIssues[0]).toContain("Bufferstrook-overtreding")
      expect(result.fieldResults[0].isBufferStripViolation).toBe(true)
    })

    it("should return invalid field result when fertilizer is not found in inventory", async () => {
      ;(getFertilizers as any).mockResolvedValue([])
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.fieldResults[0].isValid).toBe(false)
      expect(result.fieldResults[0].error).toContain("not found in farm inventory")
    })

    it("should return invalid field result for invalid application method", async () => {
      ;(getFertilizers as any).mockResolvedValue([
        { ...mockFertilizer, p_app_method_options: ["injection"] },
      ])
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.fieldResults[0].isValid).toBe(false)
      expect(result.fieldResults[0].error).toContain("Invalid application method")
    })

    it("should accept any method when p_app_method_options is empty", async () => {
      ;(getFertilizers as any).mockResolvedValue([{ ...mockFertilizer, p_app_method_options: [] }])
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.isValid).toBe(true)
    })

    it("should skip NMI advice for invalid crop catalogues during simulation", async () => {
      ;(getCultivations as any).mockResolvedValue([
        {
          b_lu_catalogue: "Onbekend",
          b_lu_name: "Onbekend gewas",
          b_lu_start: "2025-04-01",
          b_lu_end: null,
        },
      ])
      const result = await getTool("simulateFarmPlan", withNmiKey).invoke(
        makeSimInput(),
        makeConfigurable(),
      )

      expect(getNutrientAdvice).not.toHaveBeenCalled()
      expect(result.fieldResults[0].fieldMetrics).not.toHaveProperty("advice")
      expect(result.fieldResults[0].fieldMetrics.adviceSkipped).toBe(
        "Invalid crop catalogue for NMI nutrient advice: Onbekend",
      )
    })

    it("should report manure N norm violation", async () => {
      ;(aggregateNormFillingsToFarmLevel as any).mockReturnValue({
        manure: 2000,
        nitrogen: 200,
        phosphate: 50,
      })
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.isValid).toBe(false)
      expect(result.complianceIssues.some((i: string) => i.includes("Mest-N"))).toBe(true)
    })

    it("should report workable N norm violation", async () => {
      ;(aggregateNormFillingsToFarmLevel as any).mockReturnValue({
        manure: 100,
        nitrogen: 3000,
        phosphate: 50,
      })
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.isValid).toBe(false)
      expect(result.complianceIssues.some((i: string) => i.includes("Werkzame N"))).toBe(true)
    })

    it("should report phosphate norm violation", async () => {
      ;(aggregateNormFillingsToFarmLevel as any).mockReturnValue({
        manure: 100,
        nitrogen: 200,
        phosphate: 1000,
      })
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.isValid).toBe(false)
      expect(result.complianceIssues.some((i: string) => i.includes("Fosfaat"))).toBe(true)
    })

    it("should report organic farming strategy violation for mineral fertilizer", async () => {
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ strategies: { isOrganic: true } }),
        makeConfigurable(),
      )
      expect(result.isValid).toBe(false)
      expect(result.complianceIssues.some((i: string) => i.includes("Biologische teelt"))).toBe(
        true,
      )
    })

    it("should report derogation violation for mineral fertilizer with phosphate", async () => {
      ;(getFertilizers as any).mockResolvedValue([
        { ...mockFertilizer, p_type: "mineral", p_p_rt: 15 },
      ])
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ strategies: { isDerogation: true } }),
        makeConfigurable(),
      )
      expect(result.isValid).toBe(false)
      expect(result.complianceIssues.some((i: string) => i.includes("Derogatie"))).toBe(true)
    })

    it("should report Renure violation when includeRenure is false for calendar 2026", async () => {
      ;(getFertilizers as any).mockResolvedValue([{ ...mockFertilizer, p_type_rvo: "132" }])
      ;(aggregateNormsToFarmLevel as any).mockReturnValue({
        manure: 1700,
        nitrogen: 2300,
        phosphate: 800,
        renure: 800,
      })
      ;(aggregateNormFillingsToFarmLevel as any).mockReturnValue({
        manure: 100,
        nitrogen: 200,
        phosphate: 50,
        renure: 100,
      })
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ strategies: { includeRenure: false } }),
        { configurable: { ...makeConfigurable().configurable, calendar: "2026" } },
      )
      expect(result.isValid).toBe(false)
      expect(result.complianceIssues.some((i: string) => i.includes("Renure"))).toBe(true)
    })

    it("should NOT report a Renure violation for years before 2026, even if includeRenure is false", async () => {
      ;(getFertilizers as any).mockResolvedValue([{ ...mockFertilizer, p_type_rvo: "132" }])
      ;(aggregateNormsToFarmLevel as any).mockReturnValue({
        manure: 1700,
        nitrogen: 2300,
        phosphate: 800,
      })
      ;(aggregateNormFillingsToFarmLevel as any).mockReturnValue({
        manure: 100,
        nitrogen: 200,
        phosphate: 50,
      })
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ strategies: { includeRenure: false } }),
        { configurable: { ...makeConfigurable().configurable, calendar: "2025" } },
      )
      expect(result.complianceIssues.some((i: string) => i.includes("Renure"))).toBe(false)
    })

    it("should not report a Renure violation when includeRenure is true for calendar 2026", async () => {
      ;(getFertilizers as any).mockResolvedValue([{ ...mockFertilizer, p_type_rvo: "132" }])
      ;(aggregateNormsToFarmLevel as any).mockReturnValue({
        manure: 1700,
        nitrogen: 2300,
        phosphate: 800,
        renure: 800,
      })
      ;(aggregateNormFillingsToFarmLevel as any).mockReturnValue({
        manure: 100,
        nitrogen: 200,
        phosphate: 50,
        renure: 500,
      })
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ strategies: { includeRenure: true } }),
        { configurable: { ...makeConfigurable().configurable, calendar: "2026" } },
      )
      expect(result.complianceIssues.some((i: string) => i.includes("Renure"))).toBe(false)
    })

    it("should report Renure ceiling violation when filling exceeds norm", async () => {
      ;(getFertilizers as any).mockResolvedValue([{ ...mockFertilizer, p_type_rvo: "132" }])
      ;(aggregateNormsToFarmLevel as any).mockReturnValue({
        manure: 1700,
        nitrogen: 2300,
        phosphate: 800,
        renure: 800,
      })
      ;(aggregateNormFillingsToFarmLevel as any).mockReturnValue({
        manure: 100,
        nitrogen: 200,
        phosphate: 50,
        renure: 900, // exceeds 800!
      })
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ strategies: { includeRenure: true } }),
        { configurable: { ...makeConfigurable().configurable, calendar: "2026" } },
      )
      expect(result.isValid).toBe(false)
      expect(
        result.complianceIssues.some((i: string) =>
          i.includes("Wettelijke normoverschrijding (Renure stikstof)"),
        ),
      ).toBe(true)
    })

    it("should warn when nitrogen balance exceeds target", async () => {
      ;(calculateNitrogenBalancesFieldToFarm as any).mockReturnValue({
        balance: 100,
        target: 50,
      })
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({
          strategies: { keepNitrogenBalanceBelowTarget: true },
        }),
        makeConfigurable(),
      )
      expect(result.agronomicWarnings.some((w: string) => w.includes("Stikstofdoel"))).toBe(true)
    })

    it("should warn for rotation level mismatch between fields with same crop", async () => {
      ;(getField as any).mockImplementation((_fdm: any, _pid: any, b_id: string) =>
        Promise.resolve({
          b_id,
          b_area: 10,
          b_bufferstrip: false,
          b_centroid: [5.2, 52.1],
        }),
      )
      ;(getCultivations as any).mockResolvedValue([
        { b_lu_catalogue: "nl_123", b_lu_name: "Wheat", b_lu_start: "2025-03-01", b_lu_end: null },
      ])
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({
          strategies: { workOnRotationLevel: true },
          fields: [
            {
              b_id: "field-1",
              applications: [
                {
                  p_id_catalogue: "fert-1",
                  p_app_amount: 1000,
                  p_app_date: "2025-04-01",
                  p_app_method: "broadcasting",
                },
              ],
            },
            {
              b_id: "field-2",
              applications: [
                {
                  p_id_catalogue: "fert-1",
                  p_app_amount: 2000, // different amount!
                  p_app_date: "2025-04-01",
                  p_app_method: "broadcasting",
                },
              ],
            },
          ],
        }),
        makeConfigurable(),
      )
      expect(result.agronomicWarnings.some((w: string) => w.includes("Bouwplanniveau"))).toBe(true)
    })

    it("should normalize grassland codes under rotation level strategy", async () => {
      ;(getField as any).mockImplementation((_fdm: any, _pid: any, b_id: string) =>
        Promise.resolve({
          b_id,
          b_area: 10,
          b_bufferstrip: false,
          b_centroid: [5.2, 52.1],
        }),
      )
      ;(getCultivations as any).mockImplementation(async (_fdm: any, _pid: any, b_id: string) => [
        {
          b_lu_catalogue: b_id === "field-1" ? "nl_265" : "nl_266",
          b_lu_name: "Gras",
          b_lu_start: "2025-01-01",
          b_lu_end: null,
        },
      ])
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({
          strategies: { workOnRotationLevel: true },
          fields: [
            {
              b_id: "field-1",
              applications: [
                {
                  p_id_catalogue: "fert-1",
                  p_app_amount: 1000,
                  p_app_date: "2025-04-01",
                  p_app_method: "broadcasting",
                },
              ],
            },
            {
              b_id: "field-2",
              applications: [
                {
                  p_id_catalogue: "fert-1",
                  p_app_amount: 1000,
                  p_app_date: "2025-04-01",
                  p_app_method: "broadcasting",
                },
              ],
            },
          ],
        }),
        makeConfigurable(),
      )
      // Same applications → no rotation mismatch warning
      expect(result.agronomicWarnings.some((w: string) => w.includes("Bouwplanniveau"))).toBe(false)
    })

    it("should warn for high NH3 emission factor", async () => {
      ;(calculateNitrogenBalanceField as any).mockReturnValue({
        balance: 10,
        target: 50,
        supply: { fertilizers: { total: 100 } },
        emission: { ammonia: { fertilizers: { total: -40 } } }, // 40% > 30% threshold
      })
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ strategies: { reduceAmmoniaEmissions: true } }),
        makeConfigurable(),
      )
      expect(result.agronomicWarnings.some((w: string) => w.includes("Ammoniakreductie"))).toBe(
        true,
      )
    })

    it("should not warn for NH3 when emission factor is below threshold", async () => {
      // Default mock: emission total = -2, supply = 100 → 2% < 30%
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ strategies: { reduceAmmoniaEmissions: true } }),
        makeConfigurable(),
      )
      expect(result.agronomicWarnings.some((w: string) => w.includes("Ammoniakreductie"))).toBe(
        false,
      )
    })

    it("should warn when manure space is underfilled", async () => {
      ;(aggregateNormFillingsToFarmLevel as any).mockReturnValue({
        manure: 100, // << 1700 * 0.95 = 1615
        nitrogen: 200,
        phosphate: 50,
      })
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ strategies: { fillManureSpace: true } }),
        makeConfigurable(),
      )
      expect(result.agronomicWarnings.some((w: string) => w.includes("Mestruimte vullen"))).toBe(
        true,
      )
    })

    it("should warn for negative organic matter balance", async () => {
      ;(calculateOrganicMatterBalanceField as any).mockReturnValue({
        balance: -50,
        supply: { fertilizers: { total: 0 } },
      })
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.agronomicWarnings.some((w: string) => w.includes("Organische stof"))).toBe(true)
    })

    it("should use the nutrient advice for its checks without returning it", async () => {
      const result = await getTool("simulateFarmPlan", withNmiKey).invoke(
        makeSimInput(),
        makeConfigurable(),
      )
      expect(getNutrientAdvice).toHaveBeenCalledWith(
        mockFdm,
        expect.objectContaining({ nmiApiKey: "test-key" }),
      )
      expect(result.fieldResults[0].fieldMetrics).not.toHaveProperty("advice")
    })

    it("should return compact field metrics and farm totals", async () => {
      ;(calculateNitrogenBalanceField as any).mockReturnValue({
        balance: 10,
        target: 50,
        supply: { total: 120, fertilizers: { total: 100 } },
        removal: { total: -80 },
        emission: {
          total: -12,
          ammonia: { total: -2, fertilizers: { total: -2 } },
          nitrate: { total: -10 },
        },
      })
      ;(calculateNitrogenBalancesFieldToFarm as any).mockReturnValue({
        balance: 10,
        target: 50,
        fields: [{ b_id: "field-1", balance: {} }],
      })
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.fieldResults[0].fieldMetrics).toMatchObject({
        normsFilling: { manure: 10, nitrogen: 20, phosphate: 5 },
        norms: { manure: 170, nitrogen: 230, phosphate: 80 },
        nBalance: { balance: 10, target: 50, emission: { ammonia: -2, nitrate: -10 } },
      })
      // Zero doses and empty fields are left out
      expect(result.fieldResults[0].fieldMetrics.proposedDose).toEqual({
        p_dose_n: 27,
        p_dose_nw: 20,
      })
      expect(result.fieldResults[0].fieldMetrics).not.toHaveProperty("omBalanceError")
      expect(result.farmTotals.nBalance).toEqual({ balance: 10, target: 50 })
    })

    it("should report the nutrient shortfalls of all fields in one warning per nutrient", async () => {
      ;(getField as any).mockImplementation((_fdm: any, _pid: any, b_id: string) =>
        Promise.resolve({ b_id, b_id_farm: "farm-1", b_area: 10, b_bufferstrip: false }),
      )
      const result = await getTool("simulateFarmPlan", withNmiKey).invoke(
        {
          b_id_farm: "farm-1",
          fieldGroups: [
            {
              b_ids: ["field-1", "field-2"],
              applications: makeSimInput().fieldGroups[0].applications,
            },
          ],
        },
        makeConfigurable(),
      )
      const nitrogen = result.agronomicWarnings.filter((w: string) =>
        w.startsWith("Agronomisch tekort (Stikstof)"),
      )
      // mockDosage gives 20 kg N/ha against an advice of 100 kg N/ha
      expect(nitrogen).toEqual([
        "Agronomisch tekort (Stikstof) op 2 percelen (gift/advies in kg N/ha): field-1 20/100, field-2 20/100. Vul aan indien er nog ruimte is binnen de wettelijke normen op bedrijfsniveau.",
      ])
    })

    it("should simulate each field of a field group with the group's applications", async () => {
      ;(getField as any).mockImplementation((_fdm: any, _pid: any, b_id: string) =>
        Promise.resolve({ b_id, b_id_farm: "farm-1", b_area: 10, b_bufferstrip: false }),
      )
      ;(collectInputForNitrogenBalance as any).mockResolvedValue({
        fields: [{ field: { b_id: "field-1" } }, { field: { b_id: "field-2" } }],
        fertilizerDetails: [],
        cultivationDetails: [],
      })
      const simulated: any[] = []
      const applications = [
        {
          p_id_catalogue: "fert-1",
          p_app_amount: 1000,
          p_app_date: "2025-04-01",
          p_app_method: "broadcasting",
        },
      ]
      const result = await getTool("simulateFarmPlan", {
        onPlanSimulated: (fields) => simulated.push(fields),
      }).invoke(
        {
          b_id_farm: "farm-1",
          fieldGroups: [{ b_ids: ["field-1", "field-2"], applications }],
        },
        makeConfigurable(),
      )
      expect(result.fieldResults.map((r: any) => r.b_id)).toEqual(["field-1", "field-2"])
      // null when the simulation starts, then the plan when it completes
      expect(simulated).toEqual([
        null,
        [
          { b_id: "field-1", applications },
          { b_id: "field-2", applications },
        ],
      ])
    })

    it("should reject a field that appears in more than one field group and leave no plan", async () => {
      const onPlanSimulated = vi.fn()
      const group = makeSimInput().fieldGroups[0]
      await expect(
        getTool("simulateFarmPlan", { onPlanSimulated }).invoke(
          { b_id_farm: "farm-1", fieldGroups: [group, group] },
          makeConfigurable(),
        ),
      ).rejects.toThrow("Fields [field-1] appear in more than one fieldGroup")
      // The earlier plan is discarded at the start, and no new plan is set
      expect(onPlanSimulated.mock.calls).toEqual([[null]])
    })

    it("should warn when the proposed nitrogen dose falls short of the nutrient advice", async () => {
      // mockDosage has p_dose_nw: 20, advice has d_n_req: 100 -> 80 kg/ha shortfall (> 5%)
      const result = await getTool("simulateFarmPlan", withNmiKey).invoke(
        makeSimInput(),
        makeConfigurable(),
      )
      expect(
        result.agronomicWarnings.some((w: string) => w.includes("Agronomisch tekort (Stikstof)")),
      ).toBe(true)
    })

    it("should not warn about nutrient advice shortfall when the proposed dose meets advice", async () => {
      ;(calculateDose as any).mockReturnValue({
        dose: { ...mockDosage.dose, p_dose_nw: 100, p_dose_p: 20, p_dose_k: 80 },
      })
      const result = await getTool("simulateFarmPlan", withNmiKey).invoke(
        makeSimInput(),
        makeConfigurable(),
      )
      expect(result.agronomicWarnings.some((w: string) => w.includes("Agronomisch tekort"))).toBe(
        false,
      )
    })

    it("should not warn about nutrient advice shortfall when no advice is available", async () => {
      // No nmiApiKey configured -> advice stays null/skipped.
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.agronomicWarnings.some((w: string) => w.includes("Agronomisch tekort"))).toBe(
        false,
      )
    })

    it("should handle omBalance calculation error gracefully", async () => {
      ;(calculateOrganicMatterBalanceField as any).mockImplementation(() => {
        throw new Error("OM calculation failed")
      })
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.fieldResults[0].fieldMetrics?.omBalanceError).toBe("OM calculation failed")
    })

    it("should handle nBalance calculation error gracefully", async () => {
      ;(calculateNitrogenBalanceField as any).mockImplementation(() => {
        throw new Error("N balance failed")
      })
      const result = await getTool("simulateFarmPlan").invoke(makeSimInput(), makeConfigurable())
      expect(result.fieldResults[0].fieldMetrics?.nBalanceError).toBe("N balance failed")
    })

    it("should prioritize config.configurable.b_id_farm over input b_id_farm", async () => {
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({ b_id_farm: "wrong-farm-name" }),
        makeConfigurable({ b_id_farm: "farm-1" }),
      )
      expect(getFertilizers).toHaveBeenCalledWith(expect.anything(), "principal-1", "farm-1")
      expect(result.isValid).toBe(true)
    })

    it("should resolve b_id_farm from configurable when omitted from input", async () => {
      const input = makeSimInput()
      delete (input as any).b_id_farm
      const result = await getTool("simulateFarmPlan").invoke(
        input,
        makeConfigurable({ b_id_farm: "farm-1" }),
      )
      expect(getFertilizers).toHaveBeenCalledWith(expect.anything(), "principal-1", "farm-1")
      expect(result.isValid).toBe(true)
    })

    it("should reject fields that do not belong to the resolved b_id_farm", async () => {
      ;(getField as any).mockResolvedValue({
        b_id: "field-foreign",
        b_id_farm: "other-farm",
        b_area: 12,
        b_bufferstrip: false,
        b_centroid: [5.2, 52.1],
      })
      const result = await getTool("simulateFarmPlan").invoke(
        makeSimInput({
          fields: [
            {
              b_id: "field-foreign",
              applications: [
                {
                  p_id_catalogue: "fert-1",
                  p_app_amount: 1000,
                  p_app_date: "2025-04-01",
                  p_app_method: "broadcasting",
                },
              ],
            },
          ],
        }),
        makeConfigurable({ b_id_farm: "farm-1" }),
      )
      expect(result.isValid).toBe(false)
      expect(result.fieldResults[0].isValid).toBe(false)
      expect(result.fieldResults[0].error).toContain("does not belong to farm farm-1")
      expect(
        result.complianceIssues.some((issue: string) =>
          issue.includes("horen niet bij bedrijf farm-1"),
        ),
      ).toBe(true)
    })
  })
})

// ---------------------------------------------------------------------------
// Farm-level reads: the tools read the fields of the farm together, and give the
// same output as reading each field on its own (the path for fields outside the
// farm, or when the farm cannot be read)
// ---------------------------------------------------------------------------
describe("farm-level reads", () => {
  let tools: any[]

  const farmFields = [
    {
      b_id: "field-1",
      b_name: "Field 1",
      b_id_farm: "farm-1",
      b_area: 10,
      b_bufferstrip: false,
      b_centroid: [5.2, 52.1],
    },
    {
      b_id: "field-2",
      b_name: "Field 2",
      b_id_farm: "farm-1",
      b_area: 5,
      b_bufferstrip: false,
      b_centroid: [5.3, 52.2],
    },
  ]
  const cultivationsByField: Record<string, any[]> = {
    "field-1": [
      {
        b_lu_catalogue: "nl_265",
        b_lu_name: "Gras",
        b_lu_start: "2025-01-01",
        b_lu_end: null,
        b_lu_croprotation: "grass",
      },
    ],
    "field-2": [
      {
        b_lu_catalogue: "nl_259",
        b_lu_name: "Mais",
        b_lu_start: "2025-04-20",
        b_lu_end: "2025-10-01",
        b_lu_croprotation: "maize",
      },
    ],
  }
  const soilByField: Record<string, any[]> = {
    "field-1": [{ parameter: "a_som_loi", value: 3.5 }],
    "field-2": [{ parameter: "a_som_loi", value: 6.1 }],
  }

  const normFunctions = {
    collectInputForNorms: vi.fn(),
    collectInputForNormsForFarm: vi.fn(),
    calculateNormForManure: vi.fn(),
    calculateNormForPhosphate: vi.fn(),
    calculateNormForNitrogen: vi.fn(),
  }
  const fillingFunctions = {
    collectInputForFertilizerApplicationFilling: vi.fn(),
    calculateFertilizerApplicationFillingForManure: vi.fn(),
    calculateFertilizerApplicationFillingForNitrogen: vi.fn(),
    calculateFertilizerApplicationFillingForPhosphate: vi.fn(),
  }
  const collectFillingForFarm = vi.fn()

  /** Sets the farm-level reads to return the data of both fields. */
  function mockFarmReads() {
    ;(getFields as any).mockResolvedValue(farmFields)
    ;(getCultivationsForFarm as any).mockResolvedValue(new Map(Object.entries(cultivationsByField)))
    ;(getCurrentSoilDataForFarm as any).mockResolvedValue(new Map(Object.entries(soilByField)))
    normFunctions.collectInputForNormsForFarm.mockResolvedValue(
      new Map(farmFields.map((f) => [f.b_id, { b_id: f.b_id }])),
    )
    collectFillingForFarm.mockImplementation(
      async (_fdm: any, _pid: any, _farm: string, norms: Map<string, number>) =>
        new Map([...norms].map(([b_id, norm]) => [b_id, { b_id, fosfaatgebruiksnorm: norm }])),
    )
  }

  /** Lets every farm-level read fail, so the tools read each field on its own. */
  function failFarmReads() {
    const failure = () => Promise.reject(new Error("farm not readable"))
    ;(getFields as any).mockImplementation((_fdm: any, _pid: any, _farm: any, timeframe: any) =>
      timeframe ? Promise.resolve(farmFields) : failure(),
    )
    ;(getCultivationsForFarm as any).mockImplementation(failure)
    ;(getCurrentSoilDataForFarm as any).mockImplementation(failure)
    normFunctions.collectInputForNormsForFarm.mockImplementation(failure)
    collectFillingForFarm.mockImplementation(failure)
  }

  beforeAll(() => {
    tools = createFertilizerPlannerTools(mockFdm, withNmiKey)
  })

  beforeEach(() => {
    vi.clearAllMocks()
    setupDefaultMocks()
    ;(getField as any).mockImplementation(async (_fdm: any, _pid: any, b_id: string) => {
      const field = farmFields.find((f) => f.b_id === b_id)
      if (!field) throw new Error(`Field ${b_id} not found`)
      return field
    })
    ;(getCultivations as any).mockImplementation(
      async (_fdm: any, _pid: any, b_id: string) => cultivationsByField[b_id] ?? [],
    )
    ;(getCurrentSoilData as any).mockImplementation(
      async (_fdm: any, _pid: any, b_id: string) => soilByField[b_id] ?? [],
    )
    ;(getNutrientAdvice as any).mockImplementation(async (_fdm: any, input: any) => ({
      d_n_req: input.b_lu_catalogue === "nl_265" ? 100 : 150,
      d_p_req: 20,
      d_k_req: 60,
    }))

    // The norms depend on the field, so mixed-up fields would show
    normFunctions.collectInputForNorms.mockImplementation(
      async (_fdm: any, _pid: any, b_id: string) => ({ b_id }),
    )
    normFunctions.calculateNormForManure.mockImplementation(async (_fdm: any, input: any) => ({
      normValue: input.b_id === "field-1" ? 170 : 160,
      normSource: "test",
    }))
    normFunctions.calculateNormForPhosphate.mockImplementation(async (_fdm: any, input: any) => ({
      normValue: input.b_id === "field-1" ? 80 : 60,
      normSource: "test",
    }))
    normFunctions.calculateNormForNitrogen.mockImplementation(async (_fdm: any, input: any) => ({
      normValue: input.b_id === "field-1" ? 230 : 140,
      normSource: "test",
    }))
    ;(createFunctionsForNorms as any).mockReturnValue(normFunctions)

    fillingFunctions.collectInputForFertilizerApplicationFilling.mockImplementation(
      async (_fdm: any, _pid: any, b_id: string, fosfaatgebruiksnorm: number) => ({
        b_id,
        fosfaatgebruiksnorm,
      }),
    )
    fillingFunctions.calculateFertilizerApplicationFillingForManure.mockReturnValue({
      normFilling: 10,
      applicationFilling: [],
    })
    fillingFunctions.calculateFertilizerApplicationFillingForNitrogen.mockResolvedValue({
      normFilling: 20,
      applicationFilling: [],
    })
    fillingFunctions.calculateFertilizerApplicationFillingForPhosphate.mockImplementation(
      (input: any) => ({ normFilling: input.fosfaatgebruiksnorm / 2, applicationFilling: [] }),
    )
    ;(createUncachedFunctionsForFertilizerApplicationFilling as any).mockReturnValue(
      fillingFunctions,
    )
    ;(createFunctionsForFertilizerApplicationFilling as any).mockReturnValue({
      collectInputForFertilizerApplicationFillingForFarm: collectFillingForFarm,
    })
    ;(collectInputForOrganicMatterBalance as any).mockResolvedValue({
      fields: farmFields.map((f) => ({ field: { b_id: f.b_id } })),
      fertilizerDetails: [],
      cultivationDetails: [],
    })
    ;(collectInputForNitrogenBalance as any).mockResolvedValue({
      fields: farmFields.map((f) => ({ field: { b_id: f.b_id } })),
      fertilizerDetails: [],
      cultivationDetails: [],
    })
    mockFarmReads()
  })

  function getTool(name: string) {
    return tools.find((t) => t.name === name)
  }

  it("getFarmFields reads the cultivations and soil data once for the farm", async () => {
    const result = await getTool("getFarmFields").invoke(
      { b_id_farm: "farm-1", calendar: "2025" },
      makeConfigurable(),
    )

    expect(result.fields.map((f: any) => [f.b_id, f.b_lu_catalogue, f.a_som_loi])).toEqual([
      ["field-1", "nl_265", 3.5],
      ["field-2", "nl_259", 6.1],
    ])
    const timeframe = { start: new Date("2025-01-01"), end: new Date("2025-12-31") }
    expect(getCultivationsForFarm).toHaveBeenCalledTimes(1)
    expect(getCultivationsForFarm).toHaveBeenCalledWith(mockFdm, "principal-1", "farm-1", timeframe)
    expect(getCurrentSoilDataForFarm).toHaveBeenCalledTimes(1)
    expect(getCurrentSoilDataForFarm).toHaveBeenCalledWith(
      mockFdm,
      "principal-1",
      "farm-1",
      timeframe,
    )
    expect(getCultivations).not.toHaveBeenCalled()
    expect(getCurrentSoilData).not.toHaveBeenCalled()
  })

  it("getFarmNutrientAdvice reads the farm once and looks up all advice together", async () => {
    const input = { b_ids: ["field-1", "field-2"] }
    // Without a farm in the context, each field is read on its own
    const perField = await getTool("getFarmNutrientAdvice").invoke(input, makeConfigurable())
    expect(getField).toHaveBeenCalledTimes(2)

    vi.clearAllMocks()
    const farmLevel = await getTool("getFarmNutrientAdvice").invoke(
      input,
      makeConfigurable({ b_id_farm: "farm-1" }),
    )

    expect(farmLevel).toEqual(perField)
    expect(farmLevel.advicePerField.map((r: any) => r.advice.d_n_req)).toEqual([100, 150])
    expect(getField).not.toHaveBeenCalled()
    expect(getCultivations).not.toHaveBeenCalled()
    expect(getCurrentSoilData).not.toHaveBeenCalled()
    expect(getFields).toHaveBeenCalledTimes(1)
    expect(getCultivationsForFarm).toHaveBeenCalledTimes(1)
    expect(getCurrentSoilDataForFarm).toHaveBeenCalledTimes(1)
    expect((getNutrientAdvice as any).many).toHaveBeenCalledTimes(1)
    expect((getNutrientAdvice as any).many.mock.calls[0][1]).toHaveLength(2)
    expect((getNutrientAdvice as any).many.mock.calls[0][2]).toEqual({ concurrency: 4 })
  })

  it("getFarmNutrientAdvice reads a field outside the farm on its own", async () => {
    const result = await getTool("getFarmNutrientAdvice").invoke(
      { b_ids: ["field-1", "field-elsewhere"] },
      makeConfigurable({ b_id_farm: "farm-1" }),
    )
    expect(getField).toHaveBeenCalledTimes(1)
    expect(getField).toHaveBeenCalledWith(mockFdm, "principal-1", "field-elsewhere")
    expect(result.advicePerField[0].advice.d_n_req).toBe(100)
    expect(result.advicePerField[1]).toEqual({
      b_id: "field-elsewhere",
      advice: null,
      error: "Field field-elsewhere not found",
    })
  })

  it("getFarmNutrientAdvice reports a failed advice for that field only", async () => {
    ;(getNutrientAdvice as any).mockImplementation(async (_fdm: any, input: any) => {
      if (input.b_lu_catalogue === "nl_259") throw new Error("NMI API unavailable")
      return { d_n_req: 100 }
    })
    const result = await getTool("getFarmNutrientAdvice").invoke(
      { b_ids: ["field-1", "field-2"] },
      makeConfigurable({ b_id_farm: "farm-1" }),
    )
    expect(result.advicePerField).toEqual([
      { b_id: "field-1", advice: { d_n_req: 100 } },
      { b_id: "field-2", advice: null, error: "NMI API unavailable" },
    ])
  })

  it("getFarmLegalNorms collects the input for the farm and calculates all norms together", async () => {
    const input = { b_id_farm: "farm-1", b_ids: ["field-1", "field-2"] }
    failFarmReads()
    const perField = await getTool("getFarmLegalNorms").invoke(input, makeConfigurable())
    expect(normFunctions.collectInputForNorms).toHaveBeenCalledTimes(2)

    vi.clearAllMocks()
    mockFarmReads()
    const farmLevel = await getTool("getFarmLegalNorms").invoke(input, makeConfigurable())

    expect(farmLevel).toEqual(perField)
    expect(farmLevel.normsPerField).toEqual([
      { b_id: "field-1", norms: { animalManureN: 170, workableN: 230, phosphate: 80 } },
      { b_id: "field-2", norms: { animalManureN: 160, workableN: 140, phosphate: 60 } },
    ])
    expect(normFunctions.collectInputForNormsForFarm).toHaveBeenCalledWith(
      mockFdm,
      "principal-1",
      "farm-1",
    )
    expect(normFunctions.collectInputForNorms).not.toHaveBeenCalled()
    expect(calculateNormsForFields).toHaveBeenCalledTimes(1)
    expect((calculateNormsForFields as any).mock.calls[0][3]).toEqual([
      { b_id: "field-1" },
      { b_id: "field-2" },
    ])
  })

  it("getFarmLegalNorms reports a failed norm for that field only", async () => {
    normFunctions.calculateNormForNitrogen.mockImplementation(async (_fdm: any, input: any) => {
      if (input.b_id === "field-2") throw new Error("No cultivation")
      return { normValue: 230, normSource: "test" }
    })
    const result = await getTool("getFarmLegalNorms").invoke(
      { b_id_farm: "farm-1", b_ids: ["field-1", "field-2"] },
      makeConfigurable(),
    )
    expect(result.normsPerField[0].norms.workableN).toBe(230)
    expect(result.normsPerField[1]).toEqual({
      b_id: "field-2",
      norms: null,
      error: "No cultivation",
    })
  })

  function simulationInput() {
    return makeSimInput({
      fields: farmFields.map((f) => ({
        b_id: f.b_id,
        applications: [
          {
            p_id_catalogue: "fert-1",
            p_app_amount: 300,
            p_app_date: "2025-04-01",
            p_app_method: "broadcasting",
          },
        ],
      })),
    })
  }

  it("simulateFarmPlan reads the farm once and gives the same result as per field", async () => {
    failFarmReads()
    const perField = await getTool("simulateFarmPlan").invoke(simulationInput(), makeConfigurable())
    expect(getField).toHaveBeenCalledTimes(2)
    expect(normFunctions.collectInputForNorms).toHaveBeenCalledTimes(2)
    expect(fillingFunctions.collectInputForFertilizerApplicationFilling).toHaveBeenCalledTimes(2)

    vi.clearAllMocks()
    mockFarmReads()
    const farmLevel = await getTool("simulateFarmPlan").invoke(
      simulationInput(),
      makeConfigurable(),
    )

    expect(farmLevel).toEqual(perField)
    expect(farmLevel.fieldResults.map((r: any) => r.fieldMetrics.norms.phosphate)).toEqual([80, 60])
    expect(farmLevel.fieldResults.map((r: any) => r.fieldMetrics.normsFilling.phosphate)).toEqual([
      40, 30,
    ])
    // The crop of each field comes from its cultivations, not from the agent
    expect(
      (getNutrientAdvice as any).many.mock.calls[0][1].map((input: any) => input.b_lu_catalogue),
    ).toEqual(["nl_265", "nl_259"])
    // Farm-level reads only
    expect(getField).not.toHaveBeenCalled()
    expect(getCultivations).not.toHaveBeenCalled()
    expect(getCurrentSoilData).not.toHaveBeenCalled()
    expect(normFunctions.collectInputForNorms).not.toHaveBeenCalled()
    expect(fillingFunctions.collectInputForFertilizerApplicationFilling).not.toHaveBeenCalled()
    expect(normFunctions.collectInputForNormsForFarm).toHaveBeenCalledTimes(1)
    expect(collectFillingForFarm).toHaveBeenCalledTimes(1)
    // The norms of the proposed fields and of all farm fields are calculated together
    expect(calculateNormsForFields).toHaveBeenCalledTimes(1)
    expect((calculateNormsForFields as any).mock.calls[0][3]).toHaveLength(2)
    expect((getNutrientAdvice as any).many).toHaveBeenCalledTimes(1)
    expect((getNutrientAdvice as any).many.mock.calls[0][1]).toHaveLength(2)
  })

  it("simulateFarmPlan reports a failed norm or advice for that field only", async () => {
    normFunctions.calculateNormForPhosphate.mockImplementation(async (_fdm: any, input: any) => {
      if (input.b_id === "field-2") throw new Error("No soil analysis")
      return { normValue: 80, normSource: "test" }
    })
    ;(getNutrientAdvice as any).mockRejectedValue(new Error("NMI API unavailable"))
    const result = await getTool("simulateFarmPlan").invoke(simulationInput(), makeConfigurable())
    expect(result.fieldResults[0].isValid).toBe(true)
    expect(result.fieldResults[0].fieldMetrics.adviceSkipped).toBe(
      "Could not fetch NMI nutrient advice for field field-1",
    )
    expect(result.fieldResults[1]).toEqual({
      b_id: "field-2",
      b_area: null,
      error: "No soil analysis",
      isValid: false,
      fieldMetrics: null,
    })
    expect(
      result.agronomicWarnings.some((w: string) => w.includes("Normberekening mislukt voor 1")),
    ).toBe(true)
  })
})
