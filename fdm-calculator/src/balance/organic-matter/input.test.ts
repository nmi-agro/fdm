import type {
  Cultivation,
  CultivationCatalogue,
  FdmType,
  FertilizerApplication,
  FertilizerCatalogue,
  Field,
  PrincipalId,
  CurrentSoilData,
} from "@nmi-agro/fdm-core"
import * as fdmCore from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FieldInput, OrganicMatterBalanceInput } from "./types"
import { currentSoilDataFixture } from "../shared/soil.test-helpers"
import {
  collectInputForOrganicMatterBalance,
  collectInputForOrganicMatterBalanceForFarms,
} from "./input"

// Mock the @nmi-agro/fdm-core module
vi.mock("@nmi-agro/fdm-core", async () => {
  const original = await vi.importActual("@nmi-agro/fdm-core")
  return {
    ...original,
    getFields: vi.fn(),
    getCultivations: vi.fn(),
    getCultivationsForFarm: vi.fn(),
    getHarvests: vi.fn(),
    getCurrentSoilData: vi.fn(),
    getCurrentSoilDataForFarm: vi.fn(),
    getFertilizerApplications: vi.fn(),
    getFertilizerApplicationsForFarm: vi.fn(),
    getCultivationsFromCatalogue: vi.fn(),
    getFertilizersFromCatalogue: vi.fn(),
    getEnabledCultivationCataloguesForFarms: vi.fn(),
    getEnabledFertilizerCataloguesForFarms: vi.fn(),
    getCultivationsFromCatalogues: vi.fn(),
    getFertilizersFromCatalogues: vi.fn(),
    getGrazingForFarm: vi.fn(async () => []),
    getHarvestsForFarm: vi.fn(async () => new Map()),
    getHerdsForFarmInPeriod: vi.fn(async () => []),
    getAnimalAssignmentsForFarm: vi.fn(async () => []),
    getFieldsForFarms: vi.fn(),
    getCultivationsForFarms: vi.fn(),
    getCurrentSoilDataForFarms: vi.fn(),
    getFertilizerApplicationsForFarms: vi.fn(),
    getGrazingForFarms: vi.fn(),
    getHerdsForFarmsInPeriod: vi.fn(),
    getAnimalAssignmentsForFarms: vi.fn(),
  }
})

/** A mock of a multi-farm getter that returns `perFarm(b_id_farm)` for each requested farm. */
const forFarms =
  <T>(perFarm: (b_id_farm: string) => T) =>
  async (_fdm: unknown, _principal: unknown, b_id_farms: string[]) =>
    new Map(b_id_farms.map((b_id_farm) => [b_id_farm, perFarm(b_id_farm)]))

const mockCurrentSoilData = currentSoilDataFixture(
  {
    a_c_of: 25,
    a_cn_fr: 10,
    a_density_sa: 1.5,
    a_n_rt: 100,
    a_som_loi: 5,
    b_soiltype_agr: "dekzand",
    b_gwl_class: "II",
  },
  { a_id: "sa-1", b_sampling_date: new Date("2023-05-01") },
)

function createMockData() {
  return {
    // Mock data
    mockFieldsData: [
      {
        b_id: "field-1",
        b_name: "Field 1",
        b_id_farm: "test-farm-id",
        b_id_source: "source-1",
        b_geometry: { type: "Polygon", coordinates: [] },
        b_centroid: [0, 0],
        b_area: 10,
        b_perimeter: 10,
        b_start: new Date("2023-01-01"),
        b_end: new Date("2023-12-31"),
        b_acquiring_method: "purchase",
        b_bufferstrip: false,
      },
      {
        b_id: "field-2",
        b_name: "Field 2",
        b_id_farm: "test-farm-id",
        b_id_source: "source-2",
        b_geometry: { type: "Polygon", coordinates: [] },
        b_centroid: [1, 1],
        b_area: 20,
        b_perimeter: 20,
        b_start: new Date("2023-01-01"),
        b_end: new Date("2023-12-31"),
        b_acquiring_method: "purchase",
        b_bufferstrip: false,
      },
    ] as Field[],
    mockCultivationsData: [
      {
        b_lu: "cult-1",
        b_lu_catalogue: "cat-cult-1",
        m_cropresidue: false,
        b_lu_start: new Date("2023-04-01"),
        b_lu_end: new Date("2023-09-01"),
        b_lu_source: "source",
        b_lu_name: "Cultivation 1",
        b_lu_name_en: "Cultivation 1",
        b_lu_hcat3: "hcat3",
        b_lu_hcat3_name: "Hcat3 Name",
        b_lu_croprotation: "maize",
        b_lu_eom: 1,
        b_lu_eom_residue: 1,
        b_lu_harvestcat: "HC010",
        b_lu_harvestable: "once",
        b_lu_variety: "variety",
        b_id: "cult-1",
      },
    ] as Cultivation[],
    mockCultivationsData2: [
      {
        b_lu: "cult-2",
        b_lu_catalogue: "cat-cult-2",
        m_cropresidue: false,
        b_lu_start: new Date("2023-04-01"),
        b_lu_end: new Date("2023-09-01"),
        b_lu_source: "source",
        b_lu_name: "Cultivation 2",
        b_lu_name_en: "Cultivation 2",
        b_lu_hcat3: "hcat3",
        b_lu_hcat3_name: "Hcat3 Name",
        b_lu_croprotation: "maize",
        b_lu_eom: 1,
        b_lu_eom_residue: 1,
        b_lu_harvestcat: "HC010",
        b_lu_harvestable: "once",
        b_lu_variety: "variety",
        b_id: "cult-2",
      },
    ] as Cultivation[],
    mockFertilizerApplicationsData: [
      {
        p_app_id: "fa-1",
        p_id_catalogue: "fert-cat-1",
        p_name_nl: "test-product",
        p_app_amount: 100,
        p_app_method: "broadcasting", // match one of ApplicationMethods
        p_app_date: new Date(),
        p_id: "fert-1",
      },
    ] as FertilizerApplication[],
    mockFertilizerApplicationsData2: [
      {
        p_app_id: "fa-2",
        p_id_catalogue: "fert-cat-2",
        p_name_nl: "test-product",
        p_app_amount: 100,
        p_app_method: "broadcasting", // match one of ApplicationMethods
        p_app_date: new Date(),
        p_id: "fert-2",
      },
    ] as FertilizerApplication[],
    mockFertilizerDetailsData: [
      {
        p_id_catalogue: "fert-cat-1",
        p_n_rt: 5,
        p_type: "manure",
        p_no3_rt: 1,
        p_nh4_rt: 2,
        p_s_rt: 0,
        p_ef_nh3: 0.1,
      },
    ] as FertilizerCatalogue[],
    mockFertilizerDetailsData2: [
      {
        p_id_catalogue: "fert-cat-2",
        p_n_rt: 5,
        p_type: "manure",
        p_no3_rt: 1,
        p_nh4_rt: 2,
        p_s_rt: 0,
        p_ef_nh3: 0.1,
      },
    ] as FertilizerCatalogue[],
    mockCultivationDetailsData: [
      {
        b_lu_catalogue: "cat-cult-1",
        b_lu_croprotation: "maize",
        b_lu_yield: 5000,
        b_lu_hi: 0.45,
        b_lu_n_harvestable: 1.2,
        b_lu_n_residue: 0.8,
        b_n_fixation: 0,
      },
    ] as CultivationCatalogue[],
    mockCultivationDetailsData2: [
      {
        b_lu_catalogue: "cat-cult-2",
        b_lu_croprotation: "cereal",
        b_lu_yield: 5000,
        b_lu_hi: 0.45,
        b_lu_n_harvestable: 1.2,
        b_lu_n_residue: 0.8,
        b_n_fixation: 0,
      },
    ] as CultivationCatalogue[],
  }
}

describe("collectInputForOrganicMatterBalance", () => {
  const mockFdm: any = {
    transaction: (callback: any) => callback(mockFdm),
  }
  const principal_id = "test-principal"
  const b_id_farm = "test-farm"
  const timeframe = {
    start: new Date("2023-01-01"),
    end: new Date("2023-12-31"),
  }

  it("should collect input for all fields in a farm", async () => {
    const mockFields = [{ b_id: "field1" }, { b_id: "field2" }]
    const {
      mockFertilizerApplicationsData,
      mockFertilizerDetailsData,
      mockCultivationsData,
      mockCultivationDetailsData,
    } = createMockData()
    vi.spyOn(fdmCore, "getFields").mockResolvedValue(mockFields as any)
    vi.spyOn(fdmCore, "getCultivationsForFarm").mockResolvedValue(
      new Map(
        (mockFields as any[]).map((f: { b_id: string }) => [f.b_id, mockCultivationsData]),
      ) as any,
    )
    vi.spyOn(fdmCore, "getCurrentSoilDataForFarm").mockResolvedValue(new Map() as any)
    vi.spyOn(fdmCore, "getFertilizerApplicationsForFarm").mockResolvedValue(
      new Map(
        (mockFields as any[]).map((f: { b_id: string }) => [
          f.b_id,
          mockFertilizerApplicationsData,
        ]),
      ) as any,
    )
    vi.spyOn(fdmCore, "getFertilizersFromCatalogue").mockResolvedValue(
      mockFertilizerDetailsData as any,
    )
    vi.spyOn(fdmCore, "getCultivationsFromCatalogue").mockResolvedValue(
      mockCultivationDetailsData as any,
    )

    const result = await collectInputForOrganicMatterBalance(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
    )

    expect(fdmCore.getFields).toHaveBeenCalledWith(mockFdm, principal_id, b_id_farm, timeframe)
    expect(result.fields).toHaveLength(2)
    expect(result.fields[0].field.b_id).toBe("field1")
  })

  it("should collect input for a single specified field", async () => {
    const mockField = { b_id: "field1" }
    vi.spyOn(fdmCore, "getField").mockResolvedValue(mockField as any)
    vi.spyOn(fdmCore, "getCultivations").mockResolvedValue([])
    vi.spyOn(fdmCore, "getHarvests").mockResolvedValue([])
    vi.spyOn(fdmCore, "getCurrentSoilData").mockResolvedValue([])
    vi.spyOn(fdmCore, "getFertilizerApplications").mockResolvedValue([])
    vi.spyOn(fdmCore, "getFertilizersFromCatalogue").mockResolvedValue([])
    vi.spyOn(fdmCore, "getCultivationsFromCatalogue").mockResolvedValue([])

    const result = await collectInputForOrganicMatterBalance(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
      "field1",
    )

    expect(fdmCore.getField).toHaveBeenCalledWith(mockFdm, principal_id, "field1")
    expect(result.fields).toHaveLength(1)
    expect(result.fields[0].field.b_id).toBe("field1")
  })

  it("should add the grazings of a field with their herds", async () => {
    const mockFields = [{ b_id: "field1" }, { b_id: "field2" }]
    vi.spyOn(fdmCore, "getFields").mockResolvedValue(mockFields as any)
    vi.spyOn(fdmCore, "getCultivationsForFarm").mockResolvedValue(new Map() as any)
    vi.spyOn(fdmCore, "getCurrentSoilDataForFarm").mockResolvedValue(new Map() as any)
    vi.spyOn(fdmCore, "getFertilizerApplicationsForFarm").mockResolvedValue(new Map() as any)
    vi.spyOn(fdmCore, "getFertilizersFromCatalogue").mockResolvedValue([])
    vi.spyOn(fdmCore, "getCultivationsFromCatalogue").mockResolvedValue([])
    vi.mocked(fdmCore.getGrazingForFarm).mockResolvedValueOnce([
      {
        l_id_grazing: "g1",
        l_id_herd: "herd1",
        b_id: "field1",
        l_grazing_start: new Date("2023-05-01"),
        l_grazing_end: new Date("2023-05-10"),
        l_grazing_hours: 8,
        l_grazing_area_grazed: null,
      },
    ] as any)
    vi.mocked(fdmCore.getHerdsForFarmInPeriod).mockResolvedValueOnce([
      { l_id_herd: "herd1", l_id_category: "rvo_100" },
    ] as any)
    vi.mocked(fdmCore.getAnimalAssignmentsForFarm).mockResolvedValueOnce([
      {
        l_id_herd: "herd1",
        l_id_animal: "a1",
        l_assigning_start: new Date("2023-01-01"),
        l_assigning_end: null,
      },
    ] as any)

    const result = await collectInputForOrganicMatterBalance(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
    )

    expect(result.fields[0].grazing?.grazings.map((g) => g.l_id_grazing)).toEqual(["g1"])
    expect(result.fields[0].grazing?.herds[0].animalCounts).toEqual([
      { start: new Date("2023-01-01"), end: null, count: 1 },
    ])
    // A field without grazing keeps its input as it was
    expect(result.fields[1]).not.toHaveProperty("grazing")
  })

  it("should throw an error if a specified field is not found", async () => {
    // @ts-expect-error
    vi.spyOn(fdmCore, "getField").mockResolvedValue(null)

    await expect(
      collectInputForOrganicMatterBalance(
        mockFdm,
        principal_id,
        b_id_farm,
        timeframe,
        "non-existent-field",
      ),
    ).rejects.toThrow("Field not found: non-existent-field")
  })

  it("should correctly structure the output", async () => {
    const mockField = { b_id: "field1" }
    const mockCultivation = { b_lu: "cult1" }
    const mockFertilizer = { p_id: "fert-1", p_id_catalogue: "fert-cat-1" }
    vi.spyOn(fdmCore, "getFields").mockResolvedValue([mockField] as any)
    vi.spyOn(fdmCore, "getCultivationsForFarm").mockResolvedValue(
      new Map([["field1", [mockCultivation]]]) as any,
    )
    vi.spyOn(fdmCore, "getCurrentSoilDataForFarm").mockResolvedValue(new Map() as any)
    vi.spyOn(fdmCore, "getFertilizerApplicationsForFarm").mockResolvedValue(
      new Map([["field1", [{ p_id_catalogue: "fert-cat-1" }]]]) as any,
    )
    vi.spyOn(fdmCore, "getFertilizersFromCatalogue").mockResolvedValue([mockFertilizer] as any)
    vi.spyOn(fdmCore, "getCultivationsFromCatalogue").mockResolvedValue([mockCultivation] as any)

    const result = await collectInputForOrganicMatterBalance(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
    )

    expect(result).toHaveProperty("fields")
    expect(result).toHaveProperty("fertilizerDetails")
    expect(result).toHaveProperty("cultivationDetails")
    expect(result).toHaveProperty("timeFrame")
    expect(result.fertilizerDetails[0].p_id_catalogue).toBe("fert-cat-1")
  })
})

describe("collectInputForOrganicMatterBalanceForFarms", () => {
  const mockFdm: FdmType = {
    // @ts-expect-error - we are mocking the transaction
    transaction: async (callback) => callback(mockFdm), // Simplified mock transaction
    // Add other FdmType properties if needed for type checking, or cast to any
  } as FdmType

  const principal_id: PrincipalId = "test-principal-id"
  const timeframe = {
    start: new Date("2023-01-01"),
    end: new Date("2023-12-31"),
  }

  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should collect cultivation details only once", async () => {
    // Setup mocks
    const {
      mockFieldsData,
      mockCultivationsData,
      mockCultivationsData2,
      mockFertilizerApplicationsData,
      mockFertilizerApplicationsData2,
      mockFertilizerDetailsData,
      mockFertilizerDetailsData2,
      mockCultivationDetailsData,
      mockCultivationDetailsData2,
    } = createMockData()
    const mockFieldsData2 = mockFieldsData.map((field) => ({
      ...field,
      b_id: `2-${field.b_id}`,
      b_id_farm: "test-farm-id-2",
    }))

    // Setup mocks: the multi-farm getters return the records per farm
    const isFarm2 = (b_id_farm: string) => b_id_farm === "test-farm-id-2"
    vi.spyOn(fdmCore, "getFieldsForFarms").mockImplementation(
      forFarms((b_id_farm) => (isFarm2(b_id_farm) ? mockFieldsData2 : mockFieldsData)),
    )
    vi.spyOn(fdmCore, "getCultivationsForFarms").mockImplementation(
      forFarms((b_id_farm) =>
        isFarm2(b_id_farm)
          ? new Map(mockFieldsData2.map((f) => [f.b_id, mockCultivationsData2]))
          : new Map(mockFieldsData.map((f) => [f.b_id, mockCultivationsData])),
      ),
    )
    vi.spyOn(fdmCore, "getCurrentSoilDataForFarms").mockImplementation(
      forFarms(
        (b_id_farm) =>
          new Map(
            (isFarm2(b_id_farm) ? mockFieldsData2 : mockFieldsData).map(
              (f) => [f.b_id, mockCurrentSoilData] as [string, CurrentSoilData],
            ),
          ),
      ),
    )
    vi.spyOn(fdmCore, "getFertilizerApplicationsForFarms").mockImplementation(
      forFarms((b_id_farm) =>
        isFarm2(b_id_farm)
          ? new Map(mockFieldsData2.map((f) => [f.b_id, mockFertilizerApplicationsData2]))
          : new Map(mockFieldsData.map((f) => [f.b_id, mockFertilizerApplicationsData])),
      ),
    )
    vi.spyOn(fdmCore, "getGrazingForFarms").mockImplementation(forFarms(() => []))
    const cultDetailsWithSource1 = mockCultivationDetailsData.map((c) => ({
      ...c,
      b_lu_source: "brp",
    }))
    const cultDetailsWithSource2 = mockCultivationDetailsData2.map((c) => ({
      ...c,
      b_lu_source: "brp",
    }))
    const allCultivationDetails = [...cultDetailsWithSource1, ...cultDetailsWithSource2]
    const fertData1 = mockFertilizerDetailsData.map((fert) => ({
      ...fert,
      p_source: "test-farm-id",
    }))
    const fertData2 = mockFertilizerDetailsData2.map((fert) => ({
      ...fert,
      p_source: "test-farm-id-2",
    }))
    const allFertilizerDetails = [...fertData1, ...fertData2]
    vi.spyOn(fdmCore, "getEnabledCultivationCataloguesForFarms").mockResolvedValue({
      "test-farm-id": ["brp"],
      "test-farm-id-2": ["brp"],
    })
    vi.spyOn(fdmCore, "getEnabledFertilizerCataloguesForFarms").mockResolvedValue({
      "test-farm-id": ["test-farm-id"],
      "test-farm-id-2": ["test-farm-id-2"],
    })
    vi.spyOn(fdmCore, "getCultivationsFromCatalogues").mockResolvedValue(
      allCultivationDetails as any,
    )
    vi.spyOn(fdmCore, "getFertilizersFromCatalogues").mockResolvedValue(allFertilizerDetails as any)

    const result = await collectInputForOrganicMatterBalanceForFarms(
      mockFdm,
      principal_id,
      ["test-farm-id", "test-farm-id-2"],
      timeframe,
    )

    const makeFieldInput = (
      fieldData: Field,
      fertilizerApplications: FertilizerApplication[],
      cultivations: Cultivation[],
    ) => ({
      field: fieldData,
      cultivations: cultivations,
      currentSoilData: mockCurrentSoilData,
      fertilizerApplications: fertilizerApplications,
    })
    const expectedFieldInputs: FieldInput[] = mockFieldsData.map((fieldData) =>
      makeFieldInput(fieldData, mockFertilizerApplicationsData, mockCultivationsData),
    )
    const expectedFieldInputs2: FieldInput[] = mockFieldsData2.map((fieldData) =>
      makeFieldInput(fieldData, mockFertilizerApplicationsData2, mockCultivationsData2),
    )

    const expectedResult: (OrganicMatterBalanceInput & {
      b_id_farm?: string
    })[] = [
      {
        b_id_farm: "test-farm-id",
        fields: expectedFieldInputs,
        fertilizerDetails: fertData1,
        cultivationDetails: cultDetailsWithSource1,
        timeFrame: timeframe,
      },
      {
        b_id_farm: "test-farm-id-2",
        fields: expectedFieldInputs2,
        fertilizerDetails: fertData2,
        cultivationDetails: cultDetailsWithSource2,
        timeFrame: timeframe,
      },
    ]

    expect(result).toEqual(expectedResult)

    expect(fdmCore.getEnabledCultivationCataloguesForFarms).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      ["test-farm-id", "test-farm-id-2"],
    )
    expect(fdmCore.getEnabledCultivationCataloguesForFarms).toHaveBeenCalledTimes(1)
    expect(fdmCore.getEnabledFertilizerCataloguesForFarms).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      ["test-farm-id", "test-farm-id-2"],
    )
    expect(fdmCore.getEnabledFertilizerCataloguesForFarms).toHaveBeenCalledTimes(1)
    expect(fdmCore.getCultivationsFromCatalogues).toHaveBeenCalledWith(mockFdm, ["brp"])
    expect(fdmCore.getCultivationsFromCatalogues).toHaveBeenCalledTimes(1)
    expect(fdmCore.getFertilizersFromCatalogues).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      expect.arrayContaining(["test-farm-id", "test-farm-id-2"]),
    )
    expect(fdmCore.getFertilizersFromCatalogues).toHaveBeenCalledTimes(1)

    // Each kind of record is read once for all farms, not per farm
    for (const getter of [
      fdmCore.getFieldsForFarms,
      fdmCore.getCultivationsForFarms,
      fdmCore.getCurrentSoilDataForFarms,
      fdmCore.getFertilizerApplicationsForFarms,
      fdmCore.getGrazingForFarms,
    ]) {
      expect(getter).toHaveBeenCalledTimes(1)
      expect(getter).toHaveBeenCalledWith(
        mockFdm,
        principal_id,
        ["test-farm-id", "test-farm-id-2"],
        expect.anything(),
      )
    }
    expect(fdmCore.getFields).not.toHaveBeenCalled()
    expect(fdmCore.getCultivationsForFarm).not.toHaveBeenCalled()
  })

  it("leaves out a farm whose records cannot be read and keeps the others", async () => {
    const { mockFieldsData } = createMockData()
    vi.spyOn(fdmCore, "getFieldsForFarms").mockImplementation(forFarms(() => mockFieldsData))
    vi.spyOn(fdmCore, "getCultivationsForFarms").mockImplementation(
      async (_fdm, _principal, b_id_farms) => {
        if (b_id_farms.includes("broken-farm")) throw new Error("Database error")
        return new Map(b_id_farms.map((b_id_farm) => [b_id_farm, new Map()]))
      },
    )
    vi.spyOn(fdmCore, "getCurrentSoilDataForFarms").mockImplementation(forFarms(() => new Map()))
    vi.spyOn(fdmCore, "getFertilizerApplicationsForFarms").mockImplementation(
      forFarms(() => new Map()),
    )
    vi.spyOn(fdmCore, "getGrazingForFarms").mockImplementation(forFarms(() => []))
    vi.spyOn(fdmCore, "getEnabledCultivationCataloguesForFarms").mockResolvedValue({})
    vi.spyOn(fdmCore, "getEnabledFertilizerCataloguesForFarms").mockResolvedValue({})
    vi.spyOn(fdmCore, "getCultivationsFromCatalogues").mockResolvedValue([])
    vi.spyOn(fdmCore, "getFertilizersFromCatalogues").mockResolvedValue([])
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})

    const result = await collectInputForOrganicMatterBalanceForFarms(
      mockFdm,
      principal_id,
      ["test-farm-id", "broken-farm"],
      timeframe,
    )

    expect(result.map((farm) => farm.b_id_farm)).toEqual(["test-farm-id"])
    expect(result[0].fields).toHaveLength(mockFieldsData.length)
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining("broken-farm"))
  })

  it("fails when the principal may not read one of the farms", async () => {
    vi.spyOn(fdmCore, "getFieldsForFarms").mockRejectedValue(
      new Error("Principal does not have permission to perform this action"),
    )

    await expect(
      collectInputForOrganicMatterBalanceForFarms(
        mockFdm,
        principal_id,
        ["test-farm-id", "other-farm"],
        timeframe,
      ),
    ).rejects.toThrow("Principal does not have permission to perform this action")
    expect(fdmCore.getFieldsForFarms).toHaveBeenCalledTimes(1)
  })
})
