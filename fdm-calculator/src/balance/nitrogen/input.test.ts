import type {
  Cultivation,
  CultivationCatalogue,
  FdmType,
  FertilizerApplication,
  FertilizerCatalogue,
  Field,
  fdmSchema,
  Harvest,
  PrincipalId,
  CurrentSoilData,
} from "@nmi-agro/fdm-core"
import {
  getAnimalAssignmentsForFarm,
  getCultivations,
  getCultivationsForFarm,
  getCultivationsFromCatalogue,
  getCultivationsFromCatalogues,
  getEnabledCultivationCataloguesForFarms,
  getEnabledFertilizerCataloguesForFarms,
  getFertilizerApplications,
  getFertilizerApplicationsForFarm,
  getFertilizersFromCatalogue,
  getFertilizersFromCatalogues,
  getField,
  getFields,
  getGrazingForFarm,
  getHarvests,
  getHarvestsForFarm,
  getHerdsForFarmInPeriod,
  getCurrentSoilData,
  getCurrentSoilDataForFarm,
  getCultivationsForFarms,
  getCurrentSoilDataForFarms,
  getFertilizerApplicationsForFarms,
  getFieldsForFarms,
  getGrazingForFarms,
  getHarvestsForFarms,
} from "@nmi-agro/fdm-core"
import Decimal from "decimal.js"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FieldInput, NitrogenBalanceInput } from "./types"
import { currentSoilDataFixture } from "../shared/soil.test-helpers"
import { collectInputForNitrogenBalance, collectInputForNitrogenBalanceForFarms } from "./input"
import { calculateAllFieldsNitrogenSupplyByDeposition } from "./supply/deposition"

// Mock the @nmi-agro/fdm-core module
vi.mock("@nmi-agro/fdm-core", async () => {
  const actual = await vi.importActual("@nmi-agro/fdm-core")
  return {
    ...actual,
    getField: vi.fn(),
    getFields: vi.fn(),
    getCultivations: vi.fn(),
    getCultivationsForFarm: vi.fn(),
    getHarvests: vi.fn(),
    getHarvestsForFarm: vi.fn(),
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
    getGrazingForFarm: vi.fn(),
    getHerdsForFarmInPeriod: vi.fn(),
    getAnimalAssignmentsForFarm: vi.fn(),
    getFieldsForFarms: vi.fn(),
    getCultivationsForFarms: vi.fn(),
    getHarvestsForFarms: vi.fn(),
    getCurrentSoilDataForFarms: vi.fn(),
    getFertilizerApplicationsForFarms: vi.fn(),
    getGrazingForFarms: vi.fn(),
    getHerdsForFarmsInPeriod: vi.fn(),
    getAnimalAssignmentsForFarms: vi.fn(),
  }
})

// Mock the deposition supply calculation
vi.mock("./supply/deposition", () => ({
  calculateAllFieldsNitrogenSupplyByDeposition: vi.fn(),
}))

// Import mocks after vi.mock call
const mockedGetField = vi.mocked(getField)
const mockedGetFields = vi.mocked(getFields)
const mockedGetCultivations = vi.mocked(getCultivations)
const mockedGetCultivationsForFarm = vi.mocked(getCultivationsForFarm)
const mockedGetHarvests = vi.mocked(getHarvests)
const mockedGetHarvestsForFarm = vi.mocked(getHarvestsForFarm)
const mockedGetCurrentSoilData = vi.mocked(getCurrentSoilData)
const mockedGetCurrentSoilDataForFarm = vi.mocked(getCurrentSoilDataForFarm)
const mockedGetFertilizerApplications = vi.mocked(getFertilizerApplications)
const mockedGetFertilizerApplicationsForFarm = vi.mocked(getFertilizerApplicationsForFarm)
const mockedGetCultivationsFromCatalogue = vi.mocked(getCultivationsFromCatalogue)
const mockedGetFertilizersFromCatalogue = vi.mocked(getFertilizersFromCatalogue)
const mockedGetEnabledCultivationCataloguesForFarms = vi.mocked(
  getEnabledCultivationCataloguesForFarms,
)
const mockedGetEnabledFertilizerCataloguesForFarms = vi.mocked(
  getEnabledFertilizerCataloguesForFarms,
)
const mockedgetCultivationsFromCatalogues = vi.mocked(getCultivationsFromCatalogues)
const mockedgetFertilizersFromCatalogues = vi.mocked(getFertilizersFromCatalogues)
const mockedGetGrazingForFarm = vi.mocked(getGrazingForFarm)
const mockedGetHerdsForFarmInPeriod = vi.mocked(getHerdsForFarmInPeriod)
const mockedGetAnimalAssignmentsForFarm = vi.mocked(getAnimalAssignmentsForFarm)
const mockedCalculateAllFieldsNitrogenSupplyByDeposition = vi.mocked(
  calculateAllFieldsNitrogenSupplyByDeposition,
)
const mockedGetFieldsForFarms = vi.mocked(getFieldsForFarms)
const mockedGetCultivationsForFarms = vi.mocked(getCultivationsForFarms)
const mockedGetHarvestsForFarms = vi.mocked(getHarvestsForFarms)
const mockedGetCurrentSoilDataForFarms = vi.mocked(getCurrentSoilDataForFarms)
const mockedGetFertilizerApplicationsForFarms = vi.mocked(getFertilizerApplicationsForFarms)
const mockedGetGrazingForFarms = vi.mocked(getGrazingForFarms)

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
    mockHarvestsData: [
      {
        b_id_harvesting: "harvest-1",
        b_lu: "cult-1",
        b_lu_harvest_date: new Date(),
        harvestable: {
          b_id_harvestable: "h-1",
          harvestable_analyses: [],
        },
      },
    ] as Harvest[],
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
    mockDepositionSupplyMap: new Map([
      ["field-1", { total: new Decimal(10) }],
      ["field-2", { total: new Decimal(20) }],
      ["2-field-1", { total: new Decimal(10) }],
      ["2-field-2", { total: new Decimal(20) }],
    ]),
  }
}
describe("collectInputForNitrogenBalance", () => {
  const mockFdm: FdmType = {
    // @ts-expect-error - we are mocking the transaction
    transaction: async (callback) => callback(mockFdm), // Simplified mock transaction
    // Add other FdmType properties if needed for type checking, or cast to any
  } as FdmType

  const principal_id: PrincipalId = "test-principal-id"
  const b_id_farm: fdmSchema.farmsTypeSelect["b_id_farm"] = "test-farm-id"
  const timeframe = {
    start: new Date("2023-01-01"),
    end: new Date("2023-12-31"),
  }

  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should collect input successfully when all data is available", async () => {
    // Setup mocks
    const {
      mockFieldsData,
      mockCultivationsData,
      mockHarvestsData,
      mockFertilizerApplicationsData,
      mockFertilizerDetailsData,
      mockCultivationDetailsData,
      mockDepositionSupplyMap,
    } = createMockData()
    mockedGetFields.mockResolvedValue(mockFieldsData)
    mockedGetCultivationsForFarm.mockResolvedValue(
      new Map(mockFieldsData.map((f) => [f.b_id, mockCultivationsData])),
    )
    mockedGetHarvestsForFarm.mockResolvedValue(new Map([["cult-1", mockHarvestsData]]))
    mockedGetCurrentSoilDataForFarm.mockResolvedValue(
      new Map(mockFieldsData.map((f) => [f.b_id, mockCurrentSoilData])),
    )
    mockedGetFertilizerApplicationsForFarm.mockResolvedValue(
      new Map(mockFieldsData.map((f) => [f.b_id, mockFertilizerApplicationsData])),
    )
    const allFertilizerDetails = mockFertilizerDetailsData.map((fert) => ({
      ...fert,
    }))
    mockedGetFertilizersFromCatalogue.mockResolvedValue(allFertilizerDetails as any)
    mockedGetCultivationsFromCatalogue.mockResolvedValue(mockCultivationDetailsData as any)
    mockedCalculateAllFieldsNitrogenSupplyByDeposition.mockResolvedValue(mockDepositionSupplyMap)

    const result = await collectInputForNitrogenBalance(mockFdm, principal_id, b_id_farm, timeframe)

    const expectedFieldInputs: FieldInput[] = mockFieldsData.map((fieldData) => ({
      field: fieldData,
      cultivations: mockCultivationsData,
      harvests: mockHarvestsData,
      currentSoilData: mockCurrentSoilData,
      fertilizerApplications: mockFertilizerApplicationsData,
      depositionSupply: mockDepositionSupplyMap.get(fieldData.b_id) as { total: Decimal },
    }))

    const expectedResult: NitrogenBalanceInput & { b_id_farm?: string } = {
      b_id_farm: b_id_farm,
      fields: expectedFieldInputs,
      fertilizerDetails: allFertilizerDetails,
      cultivationDetails: mockCultivationDetailsData,
      timeFrame: timeframe,
    }

    expect(result).toEqual(expectedResult)

    // Verify calls
    expect(mockedGetFields).toHaveBeenCalledWith(mockFdm, principal_id, b_id_farm, timeframe)
    expect(mockedGetCultivationsForFarm).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
    )
    expect(mockedGetHarvestsForFarm).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
    )
    expect(mockedGetCurrentSoilDataForFarm).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
    )
    expect(mockedGetFertilizerApplicationsForFarm).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
    )
    expect(mockedGetCultivations).not.toHaveBeenCalled()
    expect(mockedGetHarvests).not.toHaveBeenCalled()
    expect(mockedGetCurrentSoilData).not.toHaveBeenCalled()
    expect(mockedGetFertilizerApplications).not.toHaveBeenCalled()
    expect(mockedGetFertilizersFromCatalogue).toHaveBeenCalledWith(mockFdm, principal_id, b_id_farm)
    expect(mockedGetCultivationsFromCatalogue).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      b_id_farm,
    )
    expect(mockedCalculateAllFieldsNitrogenSupplyByDeposition).toHaveBeenCalledWith(
      expect.anything(),
      timeframe,
      expect.any(String),
    )
  })

  it("should throw an error if getFields fails", async () => {
    const errorMessage = "Failed to get fields"
    mockedGetFields.mockRejectedValue(new Error(errorMessage))

    await expect(
      collectInputForNitrogenBalance(mockFdm, principal_id, b_id_farm, timeframe),
    ).rejects.toThrow(errorMessage)
  })

  it("should throw an error if getCultivationsForFarm fails", async () => {
    const mockFieldsData: Field[] = [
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
    ]
    mockedGetFields.mockResolvedValue(mockFieldsData)

    const errorMessage = "Failed to get cultivations"
    mockedGetCultivationsForFarm.mockRejectedValue(new Error(errorMessage))
    mockedGetCurrentSoilDataForFarm.mockResolvedValue(new Map())
    mockedGetFertilizerApplicationsForFarm.mockResolvedValue(new Map())
    mockedGetHarvestsForFarm.mockResolvedValue(new Map())

    await expect(
      collectInputForNitrogenBalance(mockFdm, principal_id, b_id_farm, timeframe),
    ).rejects.toThrow(errorMessage)
  })

  it("should throw an error if fdm.transaction fails", async () => {
    const errorMessage = "Transaction failed"
    const mockFdmError = {
      ...mockFdm,
      transaction: vi.fn().mockRejectedValue(new Error(errorMessage)),
    }

    await expect(
      collectInputForNitrogenBalance(
        mockFdmError as unknown as FdmType,
        principal_id,
        b_id_farm,
        timeframe,
      ),
    ).rejects.toThrow(errorMessage)
  })

  it("should handle empty arrays from core functions correctly", async () => {
    mockedGetFields.mockResolvedValue([])
    mockedGetCultivationsForFarm.mockResolvedValue(new Map())
    mockedGetCurrentSoilDataForFarm.mockResolvedValue(new Map())
    mockedGetFertilizerApplicationsForFarm.mockResolvedValue(new Map())
    mockedGetHarvestsForFarm.mockResolvedValue(new Map())
    mockedGetFertilizersFromCatalogue.mockResolvedValue([])
    mockedGetCultivationsFromCatalogue.mockResolvedValue([])
    mockedCalculateAllFieldsNitrogenSupplyByDeposition.mockResolvedValue(new Map())

    const result = await collectInputForNitrogenBalance(mockFdm, principal_id, b_id_farm, timeframe)

    const expectedResult: NitrogenBalanceInput & { b_id_farm?: string } = {
      b_id_farm: "test-farm-id",
      fields: [],
      fertilizerDetails: [],
      cultivationDetails: [],
      timeFrame: timeframe,
    }

    expect(result).toEqual(expectedResult)
    expect(mockedGetFields).toHaveBeenCalledWith(mockFdm, principal_id, b_id_farm, timeframe)
    expect(mockedGetFertilizersFromCatalogue).toHaveBeenCalledWith(mockFdm, principal_id, b_id_farm)
    expect(mockedGetCultivationsFromCatalogue).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      b_id_farm,
    )
    // Batch functions are called; per-field functions must not be called
    expect(mockedGetCultivationsForFarm).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
    )
    expect(mockedGetCultivations).not.toHaveBeenCalled()
    expect(mockedGetHarvests).not.toHaveBeenCalled()
    expect(mockedGetCurrentSoilData).not.toHaveBeenCalled()
    expect(mockedGetFertilizerApplications).not.toHaveBeenCalled()
  })

  it("should use single-field path when b_id is provided", async () => {
    const {
      mockFieldsData,
      mockCultivationsData,
      mockHarvestsData,
      mockFertilizerApplicationsData,
      mockFertilizerDetailsData,
      mockCultivationDetailsData,
      mockDepositionSupplyMap,
    } = createMockData()
    const singleField = mockFieldsData[0]

    mockedGetField.mockResolvedValue(singleField)
    mockedGetCultivations.mockResolvedValue(mockCultivationsData)
    // Harvests of another field's cultivation on the same farm must be left out
    mockedGetHarvestsForFarm.mockResolvedValue(
      new Map([
        ["cult-1", mockHarvestsData],
        ["cult-of-another-field", mockHarvestsData],
      ]),
    )
    mockedGetCurrentSoilData.mockResolvedValue(mockCurrentSoilData)
    mockedGetFertilizerApplications.mockResolvedValue(mockFertilizerApplicationsData)
    mockedGetFertilizersFromCatalogue.mockResolvedValue(mockFertilizerDetailsData as any)
    mockedGetCultivationsFromCatalogue.mockResolvedValue(mockCultivationDetailsData as any)
    mockedCalculateAllFieldsNitrogenSupplyByDeposition.mockResolvedValue(mockDepositionSupplyMap)

    const result = await collectInputForNitrogenBalance(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
      singleField.b_id,
    )

    expect(result.fields).toHaveLength(1)
    expect(result.fields[0].field).toBe(singleField)
    expect(result.fields[0].currentSoilData).toEqual(mockCurrentSoilData)
    expect(result.fields[0].harvests).toEqual(mockHarvestsData)
    expect(mockedGetCultivations).toHaveBeenCalled()
    // One read for the harvests of all cultivations of the field
    expect(mockedGetHarvestsForFarm).toHaveBeenCalledTimes(1)
    expect(mockedGetHarvestsForFarm).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      singleField.b_id_farm,
      timeframe,
    )
    expect(mockedGetHarvests).not.toHaveBeenCalled()
    expect(mockedGetCurrentSoilData).toHaveBeenCalled()
    expect(mockedGetFertilizerApplications).toHaveBeenCalled()
    // Farm-level batch functions must not be called
    expect(mockedGetCultivationsForFarm).not.toHaveBeenCalled()
    expect(mockedGetCurrentSoilDataForFarm).not.toHaveBeenCalled()
    expect(mockedGetFertilizerApplicationsForFarm).not.toHaveBeenCalled()
  })

  it("should add the grazings of a field with their herds and animal counts", async () => {
    const {
      mockFieldsData,
      mockCultivationsData,
      mockHarvestsData,
      mockFertilizerApplicationsData,
      mockFertilizerDetailsData,
      mockCultivationDetailsData,
      mockDepositionSupplyMap,
    } = createMockData()
    mockedGetFields.mockResolvedValue(mockFieldsData)
    mockedGetCultivationsForFarm.mockResolvedValue(
      new Map(mockFieldsData.map((f) => [f.b_id, mockCultivationsData])),
    )
    mockedGetHarvestsForFarm.mockResolvedValue(new Map([["cult-1", mockHarvestsData]]))
    mockedGetCurrentSoilDataForFarm.mockResolvedValue(
      new Map(mockFieldsData.map((f) => [f.b_id, mockCurrentSoilData])),
    )
    mockedGetFertilizerApplicationsForFarm.mockResolvedValue(
      new Map(mockFieldsData.map((f) => [f.b_id, mockFertilizerApplicationsData])),
    )
    mockedGetFertilizersFromCatalogue.mockResolvedValue(mockFertilizerDetailsData as any)
    mockedGetCultivationsFromCatalogue.mockResolvedValue(mockCultivationDetailsData as any)
    mockedCalculateAllFieldsNitrogenSupplyByDeposition.mockResolvedValue(mockDepositionSupplyMap)
    mockedGetGrazingForFarm.mockResolvedValue([
      {
        l_id_grazing: "grazing-1",
        l_id_herd: "herd-1",
        b_id: "field-1",
        l_grazing_start: new Date("2023-05-01"),
        l_grazing_end: new Date("2023-05-10"),
        l_grazing_hours: 8,
        l_grazing_area_grazed: 5,
        created: new Date("2023-05-01"),
      },
    ] as any)
    mockedGetHerdsForFarmInPeriod.mockResolvedValue([
      { l_id_herd: "herd-1", l_id_category: "rvo_100" },
      { l_id_herd: "herd-2", l_id_category: "rvo_101" },
    ] as any)
    mockedGetAnimalAssignmentsForFarm.mockResolvedValue([
      {
        l_id_herd: "herd-1",
        l_id_animal: "cow-1",
        l_id_category: "rvo_100",
        l_birth_date: null,
        l_assigning_start: new Date("2023-01-01"),
        l_assigning_end: null,
      },
      {
        l_id_herd: "herd-2",
        l_id_animal: "calf-1",
        l_id_category: "rvo_101",
        l_birth_date: null,
        l_assigning_start: new Date("2023-01-01"),
        l_assigning_end: null,
      },
    ])

    const result = await collectInputForNitrogenBalance(mockFdm, principal_id, b_id_farm, timeframe)

    const grazed = result.fields.find((f) => f.field.b_id === "field-1")
    expect(grazed?.grazing?.grazings).toEqual([
      {
        l_id_grazing: "grazing-1",
        l_id_herd: "herd-1",
        b_id: "field-1",
        l_grazing_start: new Date("2023-05-01"),
        l_grazing_end: new Date("2023-05-10"),
        l_grazing_hours: 8,
        l_grazing_area_grazed: 5,
      },
    ])
    // Only the herd that grazed the field, with one period per animal assignment
    expect(grazed?.grazing?.herds).toEqual([
      {
        l_id_herd: "herd-1",
        l_id_category: "rvo_100",
        animalCounts: [{ start: new Date("2023-01-01"), end: null, count: 1 }],
      },
    ])
    // A field without grazing gets no grazing input
    expect(result.fields.find((f) => f.field.b_id === "field-2")).not.toHaveProperty("grazing")
    // The queries read a day more on each side, to include the whole first and last day of the
    // timeframe in the Netherlands
    expect(mockedGetGrazingForFarm).toHaveBeenCalledWith(mockFdm, principal_id, b_id_farm, {
      start: new Date("2022-12-31T00:00:00Z"),
      end: new Date("2024-01-01T00:00:00Z"),
    })
  })

  it("should collect the grazing of a single grazed field without reading the whole farm", async () => {
    const { mockFieldsData, mockFertilizerDetailsData, mockCultivationDetailsData } =
      createMockData()
    const singleField = mockFieldsData[0]
    const grass = {
      b_lu: "grass-1",
      b_lu_catalogue: "nl_265",
      b_lu_croprotation: "grass",
      b_lu_start: new Date("2018-01-01"),
      b_lu_end: null,
    }
    mockedGetField.mockResolvedValue(singleField)
    mockedGetCultivations.mockResolvedValue([grass] as any)
    mockedGetHarvestsForFarm.mockResolvedValue(new Map())
    mockedGetHarvests.mockResolvedValue([
      {
        b_id_harvesting: "harvest-2023",
        b_lu: "grass-1",
        b_lu_harvest_date: new Date("2023-06-01"),
        harvestable: { harvestable_analyses: [{ b_lu_n_harvestable: 31, b_lu_p_harvestable: 7 }] },
      },
    ] as any)
    mockedGetCurrentSoilData.mockResolvedValue(mockCurrentSoilData)
    mockedGetFertilizerApplications.mockResolvedValue([])
    mockedGetFertilizersFromCatalogue.mockResolvedValue(mockFertilizerDetailsData as any)
    mockedGetCultivationsFromCatalogue.mockResolvedValue(mockCultivationDetailsData as any)
    mockedCalculateAllFieldsNitrogenSupplyByDeposition.mockResolvedValue(new Map())
    mockedGetGrazingForFarm.mockResolvedValue([
      {
        l_id_grazing: "grazing-1",
        l_id_herd: "herd-1",
        b_id: singleField.b_id,
        l_grazing_start: new Date("2023-05-01"),
        l_grazing_end: new Date("2023-05-10"),
        l_grazing_hours: 8,
        l_grazing_area_grazed: null,
      },
    ] as any)
    mockedGetHerdsForFarmInPeriod.mockResolvedValue([
      { l_id_herd: "herd-1", l_id_category: "rvo_100" },
    ] as any)
    mockedGetAnimalAssignmentsForFarm.mockResolvedValue([])

    const result = await collectInputForNitrogenBalance(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
      singleField.b_id,
    )

    expect(result.fields[0].grazing?.grazings.map((g) => g.l_id_grazing)).toEqual(["grazing-1"])
    expect(result.fields[0].grazing).not.toHaveProperty("grassCutDates")
    expect(mockedGetCultivationsForFarm).not.toHaveBeenCalled()
  })

  it("should take the grazing from a shared grazing input without reading it again", async () => {
    const { mockFieldsData, mockFertilizerDetailsData, mockCultivationDetailsData } =
      createMockData()
    const singleField = mockFieldsData[0]
    mockedGetField.mockResolvedValue(singleField)
    mockedGetCultivations.mockResolvedValue([])
    mockedGetHarvestsForFarm.mockResolvedValue(new Map())
    mockedGetCurrentSoilData.mockResolvedValue(mockCurrentSoilData)
    mockedGetFertilizerApplications.mockResolvedValue([])
    mockedGetFertilizersFromCatalogue.mockResolvedValue(mockFertilizerDetailsData as any)
    mockedGetCultivationsFromCatalogue.mockResolvedValue(mockCultivationDetailsData as any)
    mockedCalculateAllFieldsNitrogenSupplyByDeposition.mockResolvedValue(new Map())
    const grazing = (l_id_grazing: string, start: string, end: string) => ({
      l_id_grazing,
      l_id_herd: "herd-1",
      b_id: singleField.b_id,
      l_grazing_start: new Date(start),
      l_grazing_end: new Date(end),
      l_grazing_hours: 8,
      l_grazing_area_grazed: null,
    })
    // Collected for the timeframe and the earlier years of the long-term phosphate balance
    const shared = {
      grazings: [
        grazing("grazing-2022", "2022-05-01", "2022-05-10"),
        grazing("grazing-2023", "2023-05-01", "2023-05-10"),
      ],
      herds: [
        {
          l_id_herd: "herd-1",
          l_id_category: "rvo_100",
          animalCounts: [{ start: new Date("2021-01-01"), end: null, count: 1 }],
        },
      ],
    }

    const result = await collectInputForNitrogenBalance(
      mockFdm,
      principal_id,
      b_id_farm,
      timeframe,
      singleField.b_id,
      { grazing: shared },
    )

    // Only the grazing of the timeframe of the balance
    expect(result.fields[0].grazing?.grazings.map((g) => g.l_id_grazing)).toEqual(["grazing-2023"])
    expect(mockedGetGrazingForFarm).not.toHaveBeenCalled()
    expect(mockedGetHerdsForFarmInPeriod).not.toHaveBeenCalled()
    expect(mockedGetAnimalAssignmentsForFarm).not.toHaveBeenCalled()
  })
})

describe("collectInputForNitrogenBalanceForFarms", () => {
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
      mockHarvestsData,
      mockFertilizerApplicationsData,
      mockFertilizerApplicationsData2,
      mockFertilizerDetailsData,
      mockFertilizerDetailsData2,
      mockCultivationDetailsData,
      mockCultivationDetailsData2,
      mockDepositionSupplyMap,
    } = createMockData()
    const mockFieldsData2 = mockFieldsData.map((field) => ({
      ...field,
      b_id: `2-${field.b_id}`,
      b_id_farm: "test-farm-id-2",
    }))

    // Setup mocks: the multi-farm getters return the records per farm
    const isFarm2 = (b_id_farm: string) => b_id_farm === "test-farm-id-2"
    mockedGetFieldsForFarms.mockImplementation(
      forFarms((b_id_farm) => (isFarm2(b_id_farm) ? mockFieldsData2 : mockFieldsData)),
    )
    mockedGetCultivationsForFarms.mockImplementation(
      forFarms((b_id_farm) =>
        isFarm2(b_id_farm)
          ? new Map(mockFieldsData2.map((f) => [f.b_id, mockCultivationsData2]))
          : new Map(mockFieldsData.map((f) => [f.b_id, mockCultivationsData])),
      ),
    )
    mockedGetHarvestsForFarms.mockImplementation(
      forFarms((b_id_farm) =>
        isFarm2(b_id_farm)
          ? new Map([["cult-2", mockHarvestsData]])
          : new Map([["cult-1", mockHarvestsData]]),
      ),
    )
    mockedGetCurrentSoilDataForFarms.mockImplementation(
      forFarms(
        (b_id_farm) =>
          new Map(
            (isFarm2(b_id_farm) ? mockFieldsData2 : mockFieldsData).map(
              (f) => [f.b_id, mockCurrentSoilData] as [string, CurrentSoilData],
            ),
          ),
      ),
    )
    mockedGetFertilizerApplicationsForFarms.mockImplementation(
      forFarms((b_id_farm) =>
        isFarm2(b_id_farm)
          ? new Map(mockFieldsData2.map((f) => [f.b_id, mockFertilizerApplicationsData2]))
          : new Map(mockFieldsData.map((f) => [f.b_id, mockFertilizerApplicationsData])),
      ),
    )
    mockedGetGrazingForFarms.mockImplementation(forFarms(() => []))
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
    mockedGetEnabledCultivationCataloguesForFarms.mockResolvedValue({
      "test-farm-id": ["brp"],
      "test-farm-id-2": ["brp"],
    })
    mockedGetEnabledFertilizerCataloguesForFarms.mockResolvedValue({
      "test-farm-id": ["test-farm-id"],
      "test-farm-id-2": ["test-farm-id-2"],
    })
    mockedgetCultivationsFromCatalogues.mockResolvedValue(allCultivationDetails as any)
    mockedgetFertilizersFromCatalogues.mockResolvedValue(allFertilizerDetails as any)
    mockedCalculateAllFieldsNitrogenSupplyByDeposition.mockResolvedValue(mockDepositionSupplyMap)

    const result = await collectInputForNitrogenBalanceForFarms(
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
      harvests: mockHarvestsData,
      currentSoilData: mockCurrentSoilData,
      fertilizerApplications: fertilizerApplications,
      depositionSupply: mockDepositionSupplyMap.get(fieldData.b_id) as {
        total: Decimal
      },
    })
    const expectedFieldInputs: FieldInput[] = mockFieldsData.map((fieldData) =>
      makeFieldInput(fieldData, mockFertilizerApplicationsData, mockCultivationsData),
    )
    const expectedFieldInputs2: FieldInput[] = mockFieldsData2.map((fieldData) =>
      makeFieldInput(fieldData, mockFertilizerApplicationsData2, mockCultivationsData2),
    )

    const expectedResult: (NitrogenBalanceInput & {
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

    expect(mockedGetEnabledCultivationCataloguesForFarms).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      ["test-farm-id", "test-farm-id-2"],
    )
    expect(mockedGetEnabledCultivationCataloguesForFarms).toHaveBeenCalledTimes(1)
    expect(mockedGetEnabledFertilizerCataloguesForFarms).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      ["test-farm-id", "test-farm-id-2"],
    )
    expect(mockedGetEnabledFertilizerCataloguesForFarms).toHaveBeenCalledTimes(1)
    expect(mockedgetCultivationsFromCatalogues).toHaveBeenCalledWith(mockFdm, ["brp"])
    expect(mockedgetCultivationsFromCatalogues).toHaveBeenCalledTimes(1)
    expect(mockedgetFertilizersFromCatalogues).toHaveBeenCalledWith(
      mockFdm,
      principal_id,
      expect.arrayContaining(["test-farm-id", "test-farm-id-2"]),
    )
    expect(mockedgetFertilizersFromCatalogues).toHaveBeenCalledTimes(1)

    // Each kind of record is read once for all farms, not per farm
    for (const getter of [
      mockedGetFieldsForFarms,
      mockedGetCultivationsForFarms,
      mockedGetHarvestsForFarms,
      mockedGetCurrentSoilDataForFarms,
      mockedGetFertilizerApplicationsForFarms,
      mockedGetGrazingForFarms,
    ]) {
      expect(getter).toHaveBeenCalledTimes(1)
      expect(getter).toHaveBeenCalledWith(
        mockFdm,
        principal_id,
        ["test-farm-id", "test-farm-id-2"],
        expect.anything(),
      )
    }
    expect(mockedGetFields).not.toHaveBeenCalled()
    expect(mockedGetCultivationsForFarm).not.toHaveBeenCalled()
    expect(mockedGetGrazingForFarm).not.toHaveBeenCalled()
  })

  it("should leave out a farm whose deposition cannot be calculated", async () => {
    const { mockFieldsData, mockDepositionSupplyMap } = createMockData()
    const mockFieldsData2 = mockFieldsData.map((field) => ({
      ...field,
      b_id: `2-${field.b_id}`,
      b_id_farm: "test-farm-id-2",
    }))
    mockedGetFieldsForFarms.mockImplementation(
      forFarms((b_id_farm) => (b_id_farm === "test-farm-id-2" ? mockFieldsData2 : mockFieldsData)),
    )
    for (const getter of [
      mockedGetCultivationsForFarms,
      mockedGetHarvestsForFarms,
      mockedGetCurrentSoilDataForFarms,
      mockedGetFertilizerApplicationsForFarms,
    ]) {
      getter.mockImplementation(forFarms(() => new Map()) as never)
    }
    mockedGetGrazingForFarms.mockImplementation(forFarms(() => []))
    mockedGetEnabledCultivationCataloguesForFarms.mockResolvedValue({})
    mockedGetEnabledFertilizerCataloguesForFarms.mockResolvedValue({})
    mockedgetCultivationsFromCatalogues.mockResolvedValue([])
    mockedgetFertilizersFromCatalogues.mockResolvedValue([])
    mockedCalculateAllFieldsNitrogenSupplyByDeposition.mockImplementation(async (fields) => {
      if (fields.some((field) => field.b_id_farm === "test-farm-id-2")) {
        throw new Error("raster unavailable")
      }
      return mockDepositionSupplyMap
    })
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})

    const result = await collectInputForNitrogenBalanceForFarms(
      mockFdm,
      principal_id,
      ["test-farm-id", "test-farm-id-2"],
      timeframe,
    )

    expect(result.map((input) => input.b_id_farm)).toEqual(["test-farm-id"])
    expect(spy).toHaveBeenCalledWith(expect.stringContaining("test-farm-id-2: raster unavailable"))
    spy.mockRestore()
  })
})
