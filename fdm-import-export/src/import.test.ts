import {
  addCultivation,
  addDerogation,
  addFarm,
  addField,
  addFertilizer,
  addFertilizerApplication,
  addGrazing,
  addHarvest,
  addMeasure,
  addSoilAnalysis,
  createHerdWithAnimals,
  enableAnimalCategoryCatalogue,
  enableCultivationCatalogue,
  enableFertilizerCatalogue,
  enableMeasureCatalogue,
  type FdmType,
  getCultivation,
  getHarvests,
  removeHarvest,
} from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ImportFarmStep } from "./schemas"
import { runImportSteps } from "./import"

vi.mock("@nmi-agro/fdm-core", () => ({
  addCultivation: vi.fn(),
  addDerogation: vi.fn(),
  addFarm: vi.fn(),
  addField: vi.fn(),
  addFertilizer: vi.fn(),
  addFertilizerApplication: vi.fn(),
  addGrazing: vi.fn(),
  addHarvest: vi.fn(),
  addMeasure: vi.fn(),
  addSoilAnalysis: vi.fn(),
  createHerdWithAnimals: vi.fn(),
  enableAnimalCategoryCatalogue: vi.fn(),
  enableCultivationCatalogue: vi.fn(),
  enableFertilizerCatalogue: vi.fn(),
  enableMeasureCatalogue: vi.fn(),
  getCultivation: vi.fn(),
  getHarvests: vi.fn(),
  removeHarvest: vi.fn(),
}))

/** The transaction handle that fdm-core functions must receive. */
const tx = { name: "tx" } as unknown as FdmType
/** The database connection, which only opens the one transaction. */
const transaction = vi.fn()
const fdm = { transaction } as unknown as FdmType

type Name = ImportFarmStep["functionName"]
type StepOf<N extends Name> = Extract<ImportFarmStep, { functionName: N }>

/** Builds a valid step; `args` overrides the default arguments. */
function step<N extends Name>(
  functionName: N,
  args: Partial<StepOf<N>["arguments"]> | null,
  extra: Partial<Pick<ImportFarmStep, "status" | "warnings">> = {},
): StepOf<N> {
  return {
    functionName,
    status: "valid",
    warnings: [],
    ...extra,
    arguments: args,
  } as unknown as StepOf<N>
}

const farm = (extra = {}) =>
  step(
    "addFarm",
    {
      b_id_farm_source: "farm1",
      b_name_farm: "Farm",
      b_businessid_farm: "kvk",
      b_address_farm: "Weg 1",
      b_postalcode_farm: "1234XY",
    },
    extra,
  )
const geometry: { type: "Polygon"; coordinates: number[][][] } = {
  type: "Polygon",
  coordinates: [
    [
      [5, 52],
      [5.1, 52],
      [5.1, 52.1],
      [5, 52],
    ],
  ],
} as const
const field = (id = "field1", extra = {}) =>
  step(
    "addField",
    {
      b_id_farm_source: "farm1",
      b_id_source: id,
      b_id_source_rvo: "rvo-1",
      b_name: "Field",
      b_bufferstrip: false,
      b_acquiring_method: "nl_01",
      b_geometry: geometry,
      b_start: "2024-01-01T00:00:00.000+01:00",
      b_end: null,
    },
    extra,
  )
const cultivation = (args: Partial<StepOf<"addCultivation">["arguments"]> = {}, extra = {}) =>
  step(
    "addCultivation",
    {
      b_lu_id_source: "lu1",
      b_id_source: "field1",
      b_lu_catalogue: "nl_265",
      b_lu_start: "2024-03-01",
      b_lu_end: "2024-09-01",
      b_lu_variety: null,
      m_cropresidue: true,
      ...args,
    },
    extra,
  )
const application = (args: Partial<StepOf<"addFertilizerApplication">["arguments"]> = {}) =>
  step("addFertilizerApplication", {
    p_app_id_source: "app1",
    b_id_source: "field1",
    p_id_catalogue: "fert1",
    p_app_amount_display: 10,
    p_app_method: "broadcasting",
    p_app_date: "2024-04-01",
    ...args,
  })

beforeEach(() => {
  vi.resetAllMocks()
  transaction.mockImplementation(async (callback: (tx: FdmType) => unknown) => callback(tx))
  vi.mocked(addFarm).mockResolvedValue("FARM")
  vi.mocked(addField).mockImplementation(async (_f, _p, _farm, name) => `F:${name}` as never)
  vi.mocked(addCultivation).mockResolvedValue("LU" as never)
  vi.mocked(addFertilizer).mockResolvedValue("P" as never)
  vi.mocked(createHerdWithAnimals).mockResolvedValue({ l_id_herd: "HERD", l_id_animals: [] })
  vi.mocked(getCultivation).mockResolvedValue({ b_lu_harvestable: "multiple" } as never)
  vi.mocked(getHarvests).mockResolvedValue([{ b_id_harvesting: "H0" }] as never)
})

const harvestStep = (args: Partial<StepOf<"addHarvest">["arguments"]> = {}) =>
  step("addHarvest", {
    b_id_harvesting_source: "h1",
    b_lu_id_source: "lu1",
    b_lu_harvest_date: "2024-08-15",
    properties: {} as never,
    ...args,
  })

describe("runImportSteps: harvests", () => {
  it("should replace the harvest on the end date of a once-harvested cultivation", async () => {
    vi.mocked(getCultivation).mockResolvedValue({ b_lu_harvestable: "once" } as never)

    const result = await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      cultivation(),
      harvestStep(),
    ])

    expect(getCultivation).toHaveBeenCalledWith(tx, "user-1", "LU")
    expect(getHarvests).toHaveBeenCalledWith(tx, "user-1", "LU")
    expect(removeHarvest).toHaveBeenCalledWith(tx, "user-1", "H0")
    expect(addHarvest).toHaveBeenCalledWith(tx, "user-1", "LU", new Date("2024-08-15"), {})
    expect(vi.mocked(removeHarvest).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(addHarvest).mock.invocationCallOrder[0],
    )
    expect(result.results[3].outcome).toBe("imported")
  })

  it("should add a harvest to a once-harvested cultivation without harvests", async () => {
    vi.mocked(getCultivation).mockResolvedValue({ b_lu_harvestable: "once" } as never)
    vi.mocked(getHarvests).mockResolvedValue([])

    await runImportSteps(fdm, "user-1", [farm(), field(), cultivation(), harvestStep()])

    expect(removeHarvest).not.toHaveBeenCalled()
    expect(addHarvest).toHaveBeenCalledTimes(1)
  })

  it("should keep the harvests of a cultivation that is harvested multiple times", async () => {
    await runImportSteps(fdm, "user-1", [farm(), field(), cultivation(), harvestStep()])

    expect(getHarvests).not.toHaveBeenCalled()
    expect(removeHarvest).not.toHaveBeenCalled()
    expect(addHarvest).toHaveBeenCalledTimes(1)
  })

  it("should abort the import when the harvest cannot be removed", async () => {
    vi.mocked(getCultivation).mockResolvedValue({ b_lu_harvestable: "once" } as never)
    vi.mocked(removeHarvest).mockRejectedValue(new Error("db error"))

    await expect(
      runImportSteps(fdm, "user-1", [farm(), field(), cultivation(), harvestStep()]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: step 3 (addHarvest) failed, nothing was imported",
    })
    expect(addHarvest).not.toHaveBeenCalled()
  })
})

describe("runImportSteps", () => {
  it("should add the farm for the user and return its id", async () => {
    const result = await runImportSteps(fdm, "user-1", [farm()])

    expect(addFarm).toHaveBeenCalledWith(tx, "user-1", "Farm", "kvk", "Weg 1", "1234XY")
    expect(result).toEqual({
      b_id_farm: "FARM",
      results: [{ index: 0, functionName: "addFarm", outcome: "imported" }],
    })
  })

  it("should run the steps in order and link them through the created ids", async () => {
    vi.mocked(addField).mockResolvedValue("FIELD" as never)
    vi.mocked(addCultivation).mockResolvedValue("LU" as never)

    const result = await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      cultivation(),
      step("addHarvest", {
        b_id_harvesting_source: "h1",
        b_lu_id_source: "lu1",
        b_lu_harvest_date: "2024-08-15",
        properties: { b_lu_yield: 12000, b_lu_cp: null, b_lu_dm: 350 } as never,
      }),
    ])

    expect(addField).toHaveBeenCalledWith(
      tx,
      "user-1",
      "FARM",
      "Field",
      "rvo-1",
      geometry,
      new Date("2024-01-01T00:00:00.000+01:00"),
      "nl_01",
      undefined,
      false,
    )
    expect(addCultivation).toHaveBeenCalledWith(
      tx,
      "user-1",
      "nl_265",
      "FIELD",
      new Date("2024-03-01"),
      new Date("2024-09-01"),
      true,
      undefined,
    )
    expect(addHarvest).toHaveBeenCalledWith(tx, "user-1", "LU", new Date("2024-08-15"), {
      b_lu_yield: 12000,
      b_lu_dm: 350,
    })
    expect(result.results.map((r) => r.outcome)).toEqual([
      "imported",
      "imported",
      "imported",
      "imported",
    ])

    const order = [addFarm, addField, addCultivation, addHarvest].map(
      (fn) => vi.mocked(fn).mock.invocationCallOrder[0],
    )
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it("should pass the end date and variety of a field and a cultivation", async () => {
    await runImportSteps(fdm, "user-1", [
      farm(),
      step("addField", { ...field().arguments, b_end: "2025-01-01T00:00:00.000+01:00" }),
      cultivation({ b_lu_end: null, b_lu_variety: "bintje" }),
    ])

    expect(vi.mocked(addField).mock.calls[0][8]).toEqual(new Date("2025-01-01T00:00:00.000+01:00"))
    expect(vi.mocked(addCultivation).mock.calls[0].slice(5)).toEqual([undefined, true, "bintje"])
  })

  it("should add the derogation to the farm", async () => {
    await runImportSteps(fdm, "user-1", [
      farm(),
      step("addDerogation", { b_id_farm_source: "farm1", b_derogation_year: 2024 }),
    ])

    expect(addDerogation).toHaveBeenCalledWith(tx, "user-1", "FARM", 2024)
  })

  it("should enable the catalogues on the farm", async () => {
    await runImportSteps(fdm, "user-1", [
      farm(),
      step("enableCultivationCatalogue", null),
      step("enableFertilizerCatalogue", null),
      step("enableMeasureCatalogue", null),
      step("enableAnimalCategoryCatalogue", null),
    ])

    expect(enableCultivationCatalogue).toHaveBeenCalledWith(tx, "user-1", "FARM", "brp")
    expect(enableFertilizerCatalogue).toHaveBeenCalledWith(tx, "user-1", "FARM", "baat")
    expect(enableMeasureCatalogue).toHaveBeenCalledWith(tx, "user-1", "FARM", "bln")
    expect(enableAnimalCategoryCatalogue).toHaveBeenCalledWith(tx, "user-1", "FARM", "rvo")
  })

  it("should skip a catalogue step that comes before the farm", async () => {
    const result = await runImportSteps(fdm, "user-1", [
      step("enableCultivationCatalogue", null),
      farm(),
    ])

    expect(enableCultivationCatalogue).not.toHaveBeenCalled()
    expect(result.results[0]).toMatchObject({ outcome: "skipped", reason: "missing_parent" })
  })

  it("should pick a fertilizer once per farm and apply it with the picked id", async () => {
    vi.mocked(addField).mockResolvedValue("FIELD" as never)

    await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      application({ p_app_id_source: "a1" }),
      application({ p_app_id_source: "a2", p_app_amount_display: 20 }),
      application({ p_app_id_source: "a3", p_id_catalogue: "fert2" }),
    ])

    expect(addFertilizer).toHaveBeenCalledTimes(2)
    expect(addFertilizer).toHaveBeenCalledWith(tx, "user-1", "fert1", "FARM", null, null)
    expect(addFertilizer).toHaveBeenCalledWith(tx, "user-1", "fert2", "FARM", null, null)
    expect(addFertilizerApplication).toHaveBeenCalledTimes(3)
    expect(addFertilizerApplication).toHaveBeenNthCalledWith(
      2,
      tx,
      "user-1",
      "FIELD",
      "P",
      20,
      "broadcasting",
      new Date("2024-04-01"),
    )
  })

  it("should add measures with the start and end date of the measure", async () => {
    vi.mocked(addField).mockResolvedValue("FIELD" as never)
    const measure = (id: string, catalogue: string, m_start: string, m_end: string | null) =>
      step("addMeasure", {
        m_id_source: id,
        b_id_source: "field1",
        m_id_catalogue: catalogue,
        m_start,
        m_end,
      })

    await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      measure("m1", "bln_BM1", "2023-01-01", "2023-12-31"),
      measure("m2", "bln_BM2", "2024-01-01", null),
    ])

    expect(addMeasure).toHaveBeenCalledTimes(2)
    expect(addMeasure).toHaveBeenNthCalledWith(
      1,
      tx,
      "user-1",
      "FIELD",
      "bln_BM1",
      new Date("2023-01-01"),
      new Date("2023-12-31"),
    )
    expect(addMeasure).toHaveBeenNthCalledWith(
      2,
      tx,
      "user-1",
      "FIELD",
      "bln_BM2",
      new Date("2024-01-01"),
      undefined,
    )
  })

  it("should abort on a measure without start date", async () => {
    vi.mocked(addField).mockResolvedValue("FIELD" as never)

    await expect(
      runImportSteps(fdm, "user-1", [
        farm(),
        field(),
        step("addMeasure", {
          m_id_source: "m1",
          b_id_source: "field1",
          m_id_catalogue: "bln_BM1",
          m_start: null,
          m_end: null,
        }),
      ]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: step 2 (addMeasure) failed, nothing was imported",
      cause: expect.objectContaining({ message: "Argument m_start is missing." }),
    })
    expect(addMeasure).not.toHaveBeenCalled()
  })

  it("should add soil analyses without the parameters that are null", async () => {
    vi.mocked(addField).mockResolvedValue("FIELD" as never)

    await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      step("addSoilAnalysis", {
        b_id_source: "field1",
        a_date: "2024-01-31",
        a_source: "nl-other-nmi",
        b_id_sampling: "s1",
        a_depth_upper: 0,
        a_depth_lower: 30,
        b_sampling_date: null,
        a_som_loi: 3.2,
        a_clay_mi: null,
        b_soiltype_agr: "dekzand",
      }),
    ])

    expect(addSoilAnalysis).toHaveBeenCalledWith(
      tx,
      "user-1",
      new Date("2024-01-31"),
      "nl-other-nmi",
      "FIELD",
      30,
      new Date("2024-01-31"),
      { a_som_loi: 3.2, b_soiltype_agr: "dekzand" },
      0,
    )
  })

  it("should pass the soil source and the sampling date", async () => {
    await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      step("addSoilAnalysis", {
        b_id_source: "field1",
        a_date: "2024-01-31",
        a_source: "other",
        a_depth_lower: 30,
        a_depth_upper: 0,
        b_sampling_date: "2024-01-20",
      }),
    ])

    expect(vi.mocked(addSoilAnalysis).mock.calls[0][3]).toBe("other")
    expect(vi.mocked(addSoilAnalysis).mock.calls[0][6]).toEqual(new Date("2024-01-20"))
  })

  it("should create herds and graze fields with them", async () => {
    vi.mocked(addField).mockResolvedValue("FIELD" as never)

    await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      step("createHerdWithAnimals", {
        l_id_herd_source: "herd1",
        b_id_farm_source: "farm1",
        l_herd_name: "100 Koeien",
        l_id_category: "rvo_100",
        l_start: "2024-05-01",
        count: 100,
        l_arriving_date: "2024-05-01",
      }),
      step("addGrazing", {
        l_id_grazing_source: "g1",
        l_id_herd_source: "herd1",
        b_id_source: "field1",
        l_grazing_start: "2024-05-01",
        l_grazing_end: "2024-06-01",
      }),
    ])

    expect(createHerdWithAnimals).toHaveBeenCalledWith(
      tx,
      "user-1",
      "FARM",
      { l_herd_name: "100 Koeien", l_id_category: "rvo_100", l_start: new Date("2024-05-01") },
      100,
      { l_arriving_date: new Date("2024-05-01") },
    )
    expect(addGrazing).toHaveBeenCalledWith(tx, "user-1", "HERD", new Date("2024-05-01"), {
      b_id: "FIELD",
      l_grazing_end: new Date("2024-06-01"),
    })
  })

  it("should skip invalid steps and not call fdm-core for them", async () => {
    const result = await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      cultivation({}, { status: "invalid" }),
    ])

    expect(addCultivation).not.toHaveBeenCalled()
    expect(result.results[2]).toEqual({
      index: 2,
      functionName: "addCultivation",
      outcome: "skipped",
      reason: "invalid",
    })
  })

  it("should import corrected steps", async () => {
    const result = await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      cultivation({}, { status: "corrected", warnings: ["invalid_end_date"] }),
    ])

    expect(addCultivation).toHaveBeenCalledTimes(1)
    expect(result.results[2].outcome).toBe("imported")
  })

  it("should skip the children of a step that was not imported", async () => {
    const result = await runImportSteps(fdm, "user-1", [
      farm(),
      field("field1", { status: "invalid" }),
      cultivation(),
      application(),
    ])

    expect(addCultivation).not.toHaveBeenCalled()
    expect(addFertilizer).not.toHaveBeenCalled()
    expect(result.results.map((r) => [r.outcome, r.reason])).toEqual([
      ["imported", undefined],
      ["skipped", "invalid"],
      ["skipped", "missing_parent"],
      ["skipped", "missing_parent"],
    ])
  })

  it("should run all steps in one transaction with the transaction handle", async () => {
    vi.mocked(addField).mockResolvedValue("FIELD" as never)

    await runImportSteps(fdm, "user-1", [farm(), field(), cultivation(), application()])

    expect(transaction).toHaveBeenCalledTimes(1)
    for (const fn of [addFarm, addField, addCultivation, addFertilizer, addFertilizerApplication]) {
      expect(vi.mocked(fn).mock.calls.length).toBeGreaterThan(0)
      for (const call of vi.mocked(fn).mock.calls) expect(call[0]).toBe(tx)
    }
  })

  it("should commit only when all steps succeed", async () => {
    let committed = false
    transaction.mockImplementation(async (callback: (tx: FdmType) => unknown) => {
      const value = await callback(tx)
      committed = true
      return value
    })

    await runImportSteps(fdm, "user-1", [farm(), field()])

    expect(committed).toBe(true)
  })

  it("should abort, so nothing is committed, when fdm-core rejects a step", async () => {
    let committed = false
    transaction.mockImplementation(async (callback: (tx: FdmType) => unknown) => {
      const value = await callback(tx)
      committed = true
      return value
    })
    const overlap = new Error("Overlapping field")
    vi.mocked(addField).mockRejectedValueOnce(overlap)

    await expect(
      runImportSteps(fdm, "user-1", [
        farm(),
        field("field1"),
        field("field2"),
        cultivation({ b_id_source: "field2" }),
      ]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: step 1 (addField) failed, nothing was imported",
      code: "unknown_error",
      status: 500,
      cause: overlap,
    })

    expect(committed).toBe(false)
    // The steps after the failing one don't run.
    expect(addField).toHaveBeenCalledTimes(1)
    expect(addCultivation).not.toHaveBeenCalled()
  })

  it("should abort on a step whose required argument is null", async () => {
    await expect(
      runImportSteps(fdm, "user-1", [farm(), field(), cultivation({ b_lu_start: null })]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: step 2 (addCultivation) failed, nothing was imported",
      cause: expect.objectContaining({ message: "Argument b_lu_start is missing." }),
    })
    expect(addCultivation).not.toHaveBeenCalled()
  })

  it("should skip a step with a null link, which a corrected step can have after editing", async () => {
    const result = await runImportSteps(fdm, "user-1", [
      farm(),
      field(),
      cultivation({ b_id_source: null }),
    ])

    expect(result.results[2]).toMatchObject({ outcome: "skipped", reason: "missing_parent" })
  })

  it("should throw when the farm cannot be added, and not run other steps", async () => {
    vi.mocked(addFarm).mockRejectedValueOnce(new Error("db down"))

    await expect(runImportSteps(fdm, "user-1", [farm(), field()])).rejects.toMatchObject({
      message: "Exception for runImportSteps: step 0 (addFarm) failed, nothing was imported",
      code: "unknown_error",
    })
    expect(addField).not.toHaveBeenCalled()
  })

  it("should throw when no farm was imported", async () => {
    await expect(
      runImportSteps(fdm, "user-1", [farm({ status: "invalid" })]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: no farm was imported",
    })
    await expect(runImportSteps(fdm, "user-1", [])).rejects.toMatchObject({
      message: "Exception for runImportSteps: no farm was imported",
    })
    expect(addFarm).not.toHaveBeenCalled()
  })
})
