import type { FdmType } from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"

const core = vi.hoisted(() => ({
  getFarm: vi.fn(),
  getFields: vi.fn(),
  getCultivationsFromCatalogue: vi.fn(),
  getFertilizers: vi.fn(),
  getCultivationsForFarm: vi.fn(),
  getFertilizerApplicationsForFarm: vi.fn(),
  getCurrentSoilDataForFarm: vi.fn(),
  isDerogationGrantedForYear: vi.fn(),
  isOrganicCertificationValid: vi.fn(),
  getGrazingIntention: vi.fn(),
  getDataRequestForFarm: vi.fn(),
  getMatchingFieldIds: vi.fn(),
}))
// Cached calculator functions have a `many` method; here it calls the single mock per input
const { cached } = vi.hoisted(() => ({
  cached: <T extends (...args: any[]) => any>(fn: T) =>
    Object.assign(fn, {
      many: (fdm: unknown, inputs: unknown[]) => inputs.map((input) => fn(fdm, input)),
    }),
}))
const calculator = vi.hoisted(() => ({
  calculateDose: vi.fn(),
  // The batched norm helpers; their grouping is tested in fdm-calculator
  calculateNormFillingsForFields: vi.fn(),
  calculateNormsForFields: vi.fn(),
  // The norm input collector of the norm year; its contents are tested in fdm-calculator
  createFunctionsForNorms: vi.fn(),
  getMainCultivation: vi.fn(),
  getNutrientAdvice: cached(vi.fn()),
  getOrganicMatterBalanceField: cached(vi.fn()),
}))

vi.mock("@nmi-agro/fdm-core", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...core,
}))
vi.mock("@nmi-agro/fdm-calculator", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...calculator,
}))

const { collectFertilizerPlanInput, computeFertilizerPlanData, getFertilizerPlanInputHash } =
  await import("./data")
const { fertilizerPlanReportSchema } = await import("./schema")

const fdm = {} as FdmType
const options = { nmiApiKey: "key" }

const norm = (normValue: number) => ({ normValue, normSource: "test" })
const filling = (normFilling: number) => ({ normFilling, applicationFilling: [] })

const normValues = (withRenure: boolean) => ({
  nitrogen: norm(200),
  manure: norm(170),
  phosphate: norm(75),
  renure: withRenure ? norm(100) : undefined,
})

const fillingValues = (withRenure: boolean) => ({
  nitrogen: filling(50),
  manure: filling(40),
  phosphate: filling(20),
  renure: withRenure ? filling(10) : undefined,
})

/**
 * Implementation of a batched norm helper that returns `result(input)` for every input, and
 * `undefined` for an `undefined` input, like the real helpers.
 */
function perInput(result: (input: { field: { b_id: string } }) => unknown) {
  return async (_fdm: unknown, _region: string, _year: string, inputs: unknown[]) =>
    inputs.map((input) =>
      input === undefined ? undefined : result(input as { field: { b_id: string } }),
    )
}

/** The norm inputs of the first call of `calculateNormsForFields`. */
const normInputs = () =>
  calculator.calculateNormsForFields.mock.calls[0]?.[3] as {
    farm: Record<string, unknown>
    soilAnalysis: unknown
  }[]

const omBalance = (balance: number) => ({
  balance,
  supply: {
    total: 2000,
    fertilizers: { manure: { total: 1000 }, compost: { total: 500 } },
    cultivations: { total: 300 },
    residues: { total: 200 },
  },
  degradation: { total: 1500 },
})

const mainCultivation = { b_lu: "lu-1", b_lu_catalogue: "nl_265", b_lu_name: "Grasland" }
const catchCrop = { b_lu: "lu-2", b_lu_catalogue: "nl_3512", b_lu_name: "Bladrammenas" }

const zeroDose = {
  p_dose_n: 0,
  p_dose_nw: 0,
  p_dose_p: 0,
  p_dose_k: 0,
  p_dose_eoc: 0,
  p_dose_mg: 0,
  p_dose_s: 0,
  p_dose_ca: 0,
  p_dose_na: 0,
  p_dose_cu: 0,
  p_dose_zn: 0,
  p_dose_co: 0,
  p_dose_mn: 0,
  p_dose_mo: 0,
  p_dose_b: 0,
}

function field(b_id: string, overrides: Record<string, unknown> = {}) {
  return {
    b_id,
    b_name: `Perceel ${b_id}`,
    b_area: 2,
    b_bufferstrip: false,
    b_centroid: [5.0, 52.0],
    fertilizerApplications: [],
    cultivations: [],
    currentSoilData: [],
    // The norm input as the calculator collects it (only the part the tests look at)
    normInput: { field: { b_id } } as object | undefined,
    ...overrides,
  }
}

function input(
  year: number,
  fields: ReturnType<typeof field>[],
  derogationGranted: boolean | null,
) {
  return {
    year,
    farm: { b_id_farm: "farm-1", b_name_farm: "Testbedrijf", b_businessid_farm: "12345678" },
    fields,
    fertilizersCatalogue: [{ p_id: "fert-1", p_name_nl: "Rundveedrijfmest" }],
    cultivationsCatalogue: [],
    derogationGranted,
    has_organic_certification: false,
    has_grazing_intention: true,
  } as never
}

describe("collectFertilizerPlanInput", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    core.getFarm.mockResolvedValue({ b_id_farm: "farm-1" })
    core.getFields.mockResolvedValue([{ b_id: "f1" }, { b_id: "f2" }])
    core.getCultivationsFromCatalogue.mockResolvedValue([])
    core.getFertilizers.mockResolvedValue([])
    core.getCultivationsForFarm.mockResolvedValue(new Map([["f1", [mainCultivation]]]))
    core.getFertilizerApplicationsForFarm.mockResolvedValue(new Map([["f1", [{ p_app_id: "a" }]]]))
    core.getCurrentSoilDataForFarm.mockResolvedValue(new Map([["f1", [{ parameter: "a_p_al" }]]]))
    core.isDerogationGrantedForYear.mockResolvedValue(true)
    core.isOrganicCertificationValid.mockResolvedValue(false)
    core.getGrazingIntention.mockResolvedValue(true)
    calculator.createFunctionsForNorms.mockReturnValue({
      collectInputForNormsForFarm: vi.fn(async () => new Map([["f1", normInputF1]])),
    })
  })

  const normInputF1 = { year: 2025, field: { b_id: "f1" }, farm: { has_grazing_intention: true } }

  it("combines the farm data per field, with empty lists for fields without data", async () => {
    const result = await collectFertilizerPlanInput(fdm, "p1", "farm-1", 2025)
    expect(result.derogationGranted).toBe(true)
    expect(result.has_grazing_intention).toBe(true)
    expect(result.fields[0]).toMatchObject({
      b_id: "f1",
      cultivations: [mainCultivation],
      fertilizerApplications: [{ p_app_id: "a" }],
      currentSoilData: [{ parameter: "a_p_al" }],
      normInput: normInputF1,
    })
    expect(result.fields[1]).toMatchObject({
      b_id: "f2",
      cultivations: [],
      fertilizerApplications: [],
      currentSoilData: [],
    })
    expect(result.fields[1]?.normInput).toBeUndefined()
  })

  it("leaves the reader's ID and roles out, so the hash is the same for every reader", async () => {
    const asReader = async (principal_id: string, role: string) => {
      core.getFarm.mockResolvedValueOnce({
        b_id_farm: "farm-1",
        b_name_farm: "Testbedrijf",
        b_id_principal: principal_id,
        roles: [{ principal_id, role }],
      })
      return collectFertilizerPlanInput(fdm, principal_id, "farm-1", 2025)
    }
    const farmer = await asReader("p1", "owner")
    const advisor = await asReader("p2", "advisor")
    expect(farmer.farm).toEqual({ b_id_farm: "farm-1", b_name_farm: "Testbedrijf" })
    expect(getFertilizerPlanInputHash(advisor)).toBe(getFertilizerPlanInputHash(farmer))
  })

  it("collects the norm input with the collector of the norm year", async () => {
    await collectFertilizerPlanInput(fdm, "p1", "farm-1", 2027)
    expect(calculator.createFunctionsForNorms).toHaveBeenCalledWith("NL", "2027")
    const { collectInputForNormsForFarm } = calculator.createFunctionsForNorms.mock.results[0]
      ?.value as { collectInputForNormsForFarm: ReturnType<typeof vi.fn> }
    expect(collectInputForNormsForFarm).toHaveBeenCalledWith(fdm, "p1", "farm-1")
  })

  it("uses the grazing intention of the plan in the norm input, so norms and fillings agree", async () => {
    // The collector read a different value than the plan, e.g. because it changed in between
    calculator.createFunctionsForNorms.mockReturnValue({
      collectInputForNormsForFarm: vi.fn(
        async () => new Map([["f1", { ...normInputF1, farm: { has_grazing_intention: false } }]]),
      ),
    })
    const result = await collectFertilizerPlanInput(fdm, "p1", "farm-1", 2026)
    expect(result.has_grazing_intention).toBe(true)
    expect(result.fields[0]?.normInput).toMatchObject({ farm: { has_grazing_intention: true } })
  })

  it("collects no norm input for a year without norms", async () => {
    const result = await collectFertilizerPlanInput(fdm, "p1", "farm-1", 2028)
    expect(calculator.createFunctionsForNorms).not.toHaveBeenCalled()
    expect(result.fields.every((f) => f.normInput === undefined)).toBe(true)
  })

  it("only checks the derogation for years that need it", async () => {
    const result = await collectFertilizerPlanInput(fdm, "p1", "farm-1", 2026)
    expect(result.derogationGranted).toBeNull()
    expect(core.isDerogationGrantedForYear).not.toHaveBeenCalled()
  })

  it("collects the matching fields for a data request of only the matching fields", async () => {
    const request = {
      b_request_matching_fields_only: true,
      b_request_region: null,
      b_request_cultivations: null,
      b_request_croprotations: ["grass"],
    }
    core.getDataRequestForFarm.mockResolvedValue({ request })
    core.getMatchingFieldIds.mockResolvedValue(["f2", "f1"])

    const result = await collectFertilizerPlanInput(fdm, "p1", "farm-1", 2026, {
      b_id_request: "request-1",
    })

    expect(result.scope).toEqual({ b_id_request: "request-1", b_ids: ["f1", "f2"] })
    expect(core.getDataRequestForFarm).toHaveBeenCalledWith(fdm, "p1", "request-1", "farm-1")
    expect(core.getMatchingFieldIds).toHaveBeenCalledWith(fdm, "p1", "farm-1", request, 2026)
    // Without a data request, the plan covers the whole farm
    expect((await collectFertilizerPlanInput(fdm, "p1", "farm-1", 2026)).scope).toBeUndefined()
  })

  it("refuses a data request that asks for the whole farm", async () => {
    core.getDataRequestForFarm.mockResolvedValue({
      request: { b_request_matching_fields_only: false },
    })
    await expect(
      collectFertilizerPlanInput(fdm, "p1", "farm-1", 2026, { b_id_request: "request-1" }),
    ).rejects.toThrow("The data request asks for a report of the whole farm")
    expect(core.getMatchingFieldIds).not.toHaveBeenCalled()
  })
})

describe("getFertilizerPlanInputHash", () => {
  it("changes when the input changes", () => {
    const a = getFertilizerPlanInputHash(input(2026, [field("f1")], null))
    const b = getFertilizerPlanInputHash(input(2026, [field("f2")], null))
    expect(a).toBeTypeOf("string")
    expect(a).not.toBe(b)
  })
})

describe("computeFertilizerPlanData", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, "error").mockImplementation(() => {})
    calculator.calculateNormsForFields.mockImplementation(
      perInput(() => ({ values: normValues(true) })),
    )
    calculator.calculateNormFillingsForFields.mockImplementation(
      perInput(() => ({ values: fillingValues(true) })),
    )
    calculator.getMainCultivation.mockImplementation((cultivations: unknown[]) => cultivations[0])
    calculator.getNutrientAdvice.mockResolvedValue({ d_n_req: 150, d_p_req: 60, d_k_req: 0 })
    calculator.getOrganicMatterBalanceField.mockResolvedValue(omBalance(500))
    calculator.calculateDose.mockReturnValue({
      dose: { ...zeroDose, p_dose_n: 100, p_dose_nw: 60 },
      applications: [],
    })
  })

  it("calculates the norms, advice, doses and balance per field and for the farm", async () => {
    calculator.calculateDose.mockReturnValue({
      dose: { ...zeroDose, p_dose_n: 100, p_dose_nw: 60 },
      applications: [
        { ...zeroDose, p_app_id: "app-1", p_dose_n: 100, p_dose_nw: 60 },
        { ...zeroDose, p_app_id: "app-unknown" },
        undefined,
      ],
    })
    const withData = field("f1", {
      cultivations: [mainCultivation, catchCrop],
      fertilizerApplications: [
        {
          p_app_id: "app-1",
          p_id: "fert-1",
          p_app_date: new Date("2026-03-15"),
          p_app_amount: 30000,
          p_app_amount_display: 30,
          p_app_amount_unit: "m3/ha",
        },
      ],
      currentSoilData: [
        {
          parameter: "a_p_al",
          value: 40,
          sources: [{ b_sampling_date: new Date("2024-02-01") }, { b_sampling_date: null }],
        },
        {
          parameter: "a_p_cc",
          value: 2.1,
          sources: [{ b_sampling_date: new Date("2025-02-01") }],
        },
        {
          parameter: "a_som_loi",
          value: 3,
          sources: [{ b_sampling_date: new Date("2023-02-01") }],
        },
        // A missing value: left out of the report, so the content still matches its schema
        { parameter: "a_k_cc", value: null, sources: [] },
      ],
    })
    const buffer = field("f2", { b_area: 1, b_bufferstrip: true })
    calculator.getOrganicMatterBalanceField.mockImplementation(
      async (_fdm: unknown, om: { fieldInput: { field: { b_id: string } } }) =>
        om.fieldInput.field.b_id === "f1" ? omBalance(500) : undefined,
    )

    const data = await computeFertilizerPlanData(
      fdm,
      input(2026, [withData, buffer], null),
      options,
    )

    expect(data.farm).toEqual({ b_name_farm: "Testbedrijf", b_businessid_farm: "12345678" })
    expect(data.totalArea).toBe(3)
    expect(data.productiveArea).toBe(2)
    const f1 = data.fields.find((f) => f.b_id === "f1")
    expect(f1).toMatchObject({
      mainCrop: "Grasland",
      catchCrop: "Bladrammenas",
      soil: { b_sampling_date: "1 feb.", a_p_al: 40, a_p_cc: 2.1, a_som_loi: 3 },
      norms: { nitrogen: 200, manure: 170, phosphate: 75, renure: 100 },
      normsFilling: { nitrogen: 50, manure: 40, phosphate: 20, renure: 10 },
      advice: { d_n_req: 150, d_p_req: 60, d_k_req: 0 },
      omBalance: { balance: 500, supply: 2000, supplyManure: 1000, degradation: 1500 },
    })
    expect(f1?.applications).toEqual([
      expect.objectContaining({
        date: "15 mrt.",
        product: "Rundveedrijfmest",
        quantity: 30000,
        quantity_display: 30,
        quantity_unit: "m3/ha",
        p_dose_n: 100,
      }),
      expect.objectContaining({
        date: "-",
        product: "onbekend",
        quantity: 0,
        quantity_unit: "kg/ha",
      }),
      expect.objectContaining({ date: "-", product: "onbekend", p_dose_n: 0 }),
    ])
    const f2 = data.fields.find((f) => f.b_id === "f2")
    expect(f2).toMatchObject({ mainCrop: "Geen gewas", b_bufferstrip: true, omBalance: undefined })
    expect(f2?.soil.b_sampling_date).toBe("-")
    // Without a main cultivation there is no advice.
    expect(calculator.getNutrientAdvice).toHaveBeenCalledTimes(1)
    // The norms are calculated with the norm input that was collected for each field.
    expect(calculator.calculateNormsForFields).toHaveBeenCalledWith(
      fdm,
      "NL",
      "2026",
      expect.any(Array),
    )
    expect(normInputs()).toEqual([withData.normInput, buffer.normInput])
    // The farm balance is weighted by area over all fields.
    expect(data.omBalance?.balance).toBeCloseTo((500 * 2) / 3)
    expect(data.totalAdvice.d_n_req).toBeGreaterThan(0)
    // The content is the JSON rendition of the report and matches its published schema
    expect(fertilizerPlanReportSchema.safeParse(data).error).toBeUndefined()
    expect(data).not.toHaveProperty("config")
  })

  it("holds only the matching fields for a data request, with the totals of the whole farm", async () => {
    const fields = [
      field("f1", { cultivations: [mainCultivation] }),
      field("f2", { cultivations: [mainCultivation] }),
      field("f3", { cultivations: [mainCultivation] }),
    ]
    const wholeFarm = await computeFertilizerPlanData(fdm, input(2026, fields, null), options)
    const scoped = await computeFertilizerPlanData(
      fdm,
      {
        ...(input(2026, fields, null) as object),
        scope: { b_id_request: "r1", b_ids: ["f1", "f3"] },
      } as never,
      options,
    )

    expect(scoped.fields.map((f) => f.b_id)).toEqual(["f1", "f3"])
    expect(scoped.scope).toEqual({ b_id_request: "r1", matching_fields: 2, total_fields: 3 })
    expect(scoped.totalArea).toBe(wholeFarm.totalArea)
    expect(scoped.norms).toEqual(wholeFarm.norms)
    expect(scoped.plannedUsage).toEqual(wholeFarm.plannedUsage)
    expect(wholeFarm.scope).toBeUndefined()
    expect(fertilizerPlanReportSchema.safeParse(scoped).error).toBeUndefined()
  })

  it("uses the collected norm input, and handles norms without a renure norm", async () => {
    calculator.calculateNormsForFields.mockImplementation(
      perInput(() => ({ values: normValues(false) })),
    )
    calculator.calculateNormFillingsForFields.mockImplementation(
      perInput(() => ({ values: fillingValues(false) })),
    )
    // The 2025 norm input as collected by the calculator, with the derogation status
    const normInput = { field: { b_id: "f1" }, farm: { is_derogatie_bedrijf: true } }
    const data = await computeFertilizerPlanData(
      fdm,
      input(2025, [field("f1", { cultivations: [mainCultivation], normInput })], true),
      options,
    )
    expect(data.fields[0]?.norms.renure).toBeUndefined()
    expect(data.fields[0]?.normsFilling.renure).toBeUndefined()
    expect(normInputs()[0]).toBe(normInput)
  })

  it("adds an error row for a field without a collected norm input in a norm year", async () => {
    const data = await computeFertilizerPlanData(
      fdm,
      input(2026, [field("f1", { cultivations: [mainCultivation], normInput: undefined })], null),
      options,
    )
    expect(data.fields[0]?.mainCrop).toBe("Fout bij laden")
  })

  it("has no norms outside the norm years, and keeps the field when the advice fails", async () => {
    calculator.getNutrientAdvice.mockRejectedValue(new Error("NMI down"))
    const data = await computeFertilizerPlanData(
      fdm,
      input(2028, [field("f1", { cultivations: [mainCultivation], b_area: null })], null),
      options,
    )
    expect(calculator.calculateNormsForFields).not.toHaveBeenCalled()
    expect(data.fields[0]).toMatchObject({
      b_area: 0,
      norms: { nitrogen: 0, manure: 0, phosphate: 0, renure: 0 },
      normsFilling: { nitrogen: 0, manure: 0, phosphate: 0 },
      advice: { d_n_req: 0 },
    })
    expect(data.omBalance).toEqual({ balance: 0, supply: 0, degradation: 0 })
  })

  it("keeps the advice at zero when the advice has no result", async () => {
    calculator.getNutrientAdvice.mockResolvedValue(undefined)
    const data = await computeFertilizerPlanData(
      fdm,
      input(2026, [field("f1", { cultivations: [mainCultivation] })], null),
      options,
    )
    expect(data.fields[0]?.advice.d_n_req).toBe(0)
  })

  it("adds an error row for each field whose norms fail", async () => {
    calculator.calculateNormsForFields.mockImplementation(
      perInput(() => ({ error: new Error("no soil data") })),
    )
    const data = await computeFertilizerPlanData(
      fdm,
      input(2026, [field("f1", { cultivations: [mainCultivation] }), field("f2")], null),
      options,
    )
    expect(data.fields.map((f) => f.mainCrop).sort()).toEqual(["Fout bij laden", "Fout bij laden"])
  })

  it("requests each calculation once for all fields, without the fields whose norms fail", async () => {
    calculator.calculateNormsForFields.mockImplementation(
      perInput((normInput) =>
        normInput.field.b_id === "f2"
          ? { error: new Error("no soil data") }
          : { values: normValues(true) },
      ),
    )
    const adviceMany = vi.spyOn(calculator.getNutrientAdvice, "many")
    const omMany = vi.spyOn(calculator.getOrganicMatterBalanceField, "many")

    const data = await computeFertilizerPlanData(
      fdm,
      input(
        2026,
        ["f1", "f2", "f3"].map((b_id) => field(b_id, { cultivations: [mainCultivation] })),
        null,
      ),
      options,
    )

    expect(calculator.calculateNormsForFields).toHaveBeenCalledTimes(1)
    expect(normInputs()).toHaveLength(3)
    // The field whose norms fail gets no filling, advice or balance
    expect(calculator.calculateNormFillingsForFields).toHaveBeenCalledTimes(1)
    expect(calculator.calculateNormFillingsForFields.mock.calls[0]?.[3]).toEqual([
      expect.any(Object),
      undefined,
      expect.any(Object),
    ])
    expect(adviceMany).toHaveBeenCalledTimes(1)
    expect(adviceMany.mock.calls[0]?.[1]).toHaveLength(2)
    expect(omMany).toHaveBeenCalledTimes(1)
    expect(omMany.mock.calls[0]?.[1]).toHaveLength(2)
    expect(data.fields.map((f) => [f.b_id, f.mainCrop])).toEqual([
      ["f1", "Grasland"],
      ["f2", "Fout bij laden"],
      ["f3", "Grasland"],
    ])
  })

  it("adds a placeholder row for a field whose inputs cannot be built", async () => {
    calculator.getMainCultivation.mockImplementation((cultivations: { b_lu: string }[]) => {
      if (cultivations[0]?.b_lu === "broken") throw new Error("invalid cultivation")
      return cultivations[0]
    })
    const data = await computeFertilizerPlanData(
      fdm,
      input(
        2026,
        [
          field("f1", { cultivations: [mainCultivation] }),
          field("f2", { cultivations: [{ ...mainCultivation, b_lu: "broken" }] }),
        ],
        null,
      ),
      options,
    )
    expect(data.fields.map((f) => [f.b_id, f.mainCrop])).toEqual([
      ["f1", "Grasland"],
      ["f2", "Fout bij laden"],
    ])
  })

  it("adds a placeholder row for a field that fails", async () => {
    calculator.getOrganicMatterBalanceField.mockRejectedValue(new Error("boom"))
    const data = await computeFertilizerPlanData(
      fdm,
      input(2026, [field("f1", { b_area: null })], null),
      options,
    )
    expect(data.fields[0]).toMatchObject({
      b_id: "f1",
      b_area: 0,
      mainCrop: "Fout bij laden",
      applications: [],
    })
  })

  it("uses fallbacks for a farm without a name or business ID", async () => {
    const farmless = {
      ...(input(2026, [], null) as object),
      farm: { b_id_farm: "farm-1", b_name_farm: null, b_businessid_farm: null },
    }
    const data = await computeFertilizerPlanData(fdm, farmless as never, options)
    expect(data.farm).toEqual({ b_name_farm: "Onbekend", b_businessid_farm: undefined })
    expect(data.fields).toEqual([])
  })
})
