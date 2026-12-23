import type { FdmType, PrincipalId } from "@nmi-agro/fdm-core"
import * as fdmCore from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getSoilParameterEstimates } from "../../estimates"
import { collectInputForPhosphateBalance, collectInputForPhosphateBalanceForFarms } from "./input"

vi.mock("../../estimates", () => ({
  getSoilParameterEstimates: Object.assign(vi.fn(), { many: vi.fn() }),
}))

const estimate = {
  a_source: "nl-other-nmi",
  a_p_ox: 10,
  a_fe_ox: 30,
  a_al_ox: 30,
  a_p_cc: 2,
  a_p_sg: 33,
  b_gwl_ghg: 45,
  b_gwl_glg: 150,
  cultivations: [
    { year: 2024, b_lu_brp: 256 },
    { year: 2019, b_lu_brp: 233 },
  ],
}

vi.mock("@nmi-agro/fdm-core", async () => {
  const original = await vi.importActual("@nmi-agro/fdm-core")
  return {
    ...original,
    getField: vi.fn(),
    getFields: vi.fn(),
    getCultivations: vi.fn(),
    getCultivationsForFarm: vi.fn(),
    getHarvests: vi.fn(),
    getHarvestsForFarm: vi.fn(),
    getSoilAnalyses: vi.fn(),
    getSoilAnalysesForFarm: vi.fn(),
    getFertilizerApplications: vi.fn(),
    getFertilizerApplicationsForFarm: vi.fn(),
    getDrainages: vi.fn(),
    getDrainagesForFarm: vi.fn(),
    getDrainagesForFarms: vi.fn(),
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
    getSoilAnalysesForFarms: vi.fn(),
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

const fdm = { transaction: async (fn: (tx: FdmType) => unknown) => fn(fdm) } as unknown as FdmType
const principal = "user" as PrincipalId
const timeframe = { start: new Date("2025-01-01"), end: new Date("2025-12-31") }
const fields = [
  { b_id: "f1", b_area: 2, b_bufferstrip: false },
  { b_id: "f2", b_area: 3, b_bufferstrip: false },
]
const cultivation = (b_id: string, b_lu: string, b_lu_catalogue: string) => ({
  b_id,
  b_lu,
  b_lu_catalogue,
})

describe("collectInputForPhosphateBalance", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fdmCore.getFields).mockResolvedValue(fields as never)
    vi.mocked(fdmCore.getCultivationsForFarm).mockResolvedValue(
      new Map([["f1", [cultivation("f1", "c1", "nl_265")]]]) as never,
    )
    vi.mocked(fdmCore.getHarvestsForFarm).mockResolvedValue(
      new Map([["c1", [{ b_id_harvesting: "h1", b_lu: "c1" }]]]) as never,
    )
    vi.mocked(fdmCore.getSoilAnalysesForFarm).mockResolvedValue(
      new Map([["f2", [{ a_id: "s1", a_p_al: 40 }]]]) as never,
    )
    vi.mocked(fdmCore.getFertilizerApplicationsForFarm).mockResolvedValue(
      new Map([["f1", [{ p_app_id: "a1", p_id_catalogue: "x" }]]]) as never,
    )
    vi.mocked(fdmCore.getCultivationsFromCatalogue).mockResolvedValue([] as never)
    vi.mocked(fdmCore.getFertilizersFromCatalogue).mockResolvedValue([] as never)
    vi.mocked(fdmCore.getGrazingForFarm).mockResolvedValue([] as never)
    vi.mocked(fdmCore.getHerdsForFarmInPeriod).mockResolvedValue([] as never)
    vi.mocked(fdmCore.getAnimalAssignmentsForFarm).mockResolvedValue([] as never)
    vi.mocked(fdmCore.getDrainages).mockResolvedValue([] as never)
    vi.mocked(fdmCore.getDrainagesForFarm).mockResolvedValue(new Map() as never)
  })

  it("should add the grazings of each year to the fields, collected once with the earlier years", async () => {
    const grazing = (l_id_grazing: string, start: string, end: string) => ({
      l_id_grazing,
      l_id_herd: "herd1",
      b_id: "f1",
      l_grazing_start: new Date(start),
      l_grazing_end: new Date(end),
      l_grazing_hours: 8,
      l_grazing_area_grazed: null,
    })
    vi.mocked(fdmCore.getGrazingForFarm).mockResolvedValue([
      grazing("g2025", "2025-05-01", "2025-05-10"),
      grazing("g2023", "2023-06-01", "2023-06-10"),
    ] as never)
    vi.mocked(fdmCore.getHerdsForFarmInPeriod).mockResolvedValue([
      { l_id_herd: "herd1", l_id_category: "rvo_100" },
    ] as never)
    vi.mocked(fdmCore.getAnimalAssignmentsForFarm).mockResolvedValue([
      {
        l_id_herd: "herd1",
        l_id_animal: "a1",
        l_assigning_start: new Date("2020-01-01"),
        l_assigning_end: null,
      },
    ] as never)
    const input = await collectInputForPhosphateBalance(fdm, principal, "farm", timeframe)
    expect(input.fields[0].grazing).not.toHaveProperty("grassCutDates")
    // One collection over the timeframe and its 4 earlier years
    expect(fdmCore.getGrazingForFarm).toHaveBeenCalledTimes(1)
    // A day more on each side, to include the whole first and last day of the timeframe in the
    // Netherlands, for all three queries
    const window = {
      start: new Date("2020-12-31T00:00:00Z"),
      end: new Date("2026-01-01T00:00:00Z"),
    }
    expect(vi.mocked(fdmCore.getGrazingForFarm).mock.calls[0][3]).toEqual(window)
    expect(vi.mocked(fdmCore.getHerdsForFarmInPeriod).mock.calls[0][3]).toEqual(window)
    expect(vi.mocked(fdmCore.getAnimalAssignmentsForFarm).mock.calls[0][3]).toEqual(window)
    expect(input.fields[0].grazing?.grazings.map((g) => g.l_id_grazing)).toEqual(["g2025"])
    expect(input.fields[0].grazing?.herds[0].animalCounts).toHaveLength(1)
    // A field without grazing keeps its input as it was
    expect(input.fields[1]).not.toHaveProperty("grazing")
    const year2023 = input.history?.find((y) => y.timeFrame.start.getFullYear() === 2023)
    expect(year2023?.fields[0].grazing?.grazings.map((g) => g.l_id_grazing)).toEqual(["g2023"])
    const year2024 = input.history?.find((y) => y.timeFrame.start.getFullYear() === 2024)
    expect(year2024?.fields[0]).not.toHaveProperty("grazing")
  })

  it("should use the farm-level queries for a whole farm and assemble the fields", async () => {
    const input = await collectInputForPhosphateBalance(fdm, principal, "farm", timeframe)
    expect(fdmCore.getCultivations).not.toHaveBeenCalled()
    expect(fdmCore.getHarvests).not.toHaveBeenCalled()
    // Soil analyses without the timeframe: the most recent ones describe the soil
    expect(fdmCore.getSoilAnalysesForFarm).toHaveBeenCalledWith(fdm, principal, "farm")
    expect(input.fields.map((f) => f.field.b_id)).toEqual(["f1", "f2"])
    expect(input.fields[0].harvests.map((h) => h.b_id_harvesting)).toEqual(["h1"])
    expect(input.fields[0].fertilizerApplications).toHaveLength(1)
    expect(input.fields[1].cultivations).toEqual([])
    expect(input.fields[1].soilAnalyses).toHaveLength(1)
    expect(input.timeFrame).toEqual(timeframe)
  })

  it("should collect the earlier years once and split them per year", async () => {
    vi.mocked(fdmCore.getFertilizerApplicationsForFarm).mockImplementation((async (
      _fdm: unknown,
      _p: unknown,
      _farm: string,
      frame: { start: Date },
    ) =>
      frame.start.getFullYear() < 2025
        ? new Map([
            [
              "f1",
              [
                { p_app_id: "old1", p_id_catalogue: "x", p_app_date: new Date("2024-04-01") },
                { p_app_id: "old2", p_id_catalogue: "x", p_app_date: new Date("2022-04-01") },
              ],
            ],
          ])
        : new Map()) as never)
    const input = await collectInputForPhosphateBalance(fdm, principal, "farm", timeframe)
    expect(input.history).toHaveLength(4)
    expect(input.history?.[0].timeFrame.start.getFullYear()).toBe(2024)
    expect(input.history?.[0].fields[0].fertilizerApplications.map((a) => a.p_app_id)).toEqual([
      "old1",
    ])
    expect(input.history?.[2].fields[0].fertilizerApplications.map((a) => a.p_app_id)).toEqual([
      "old2",
    ])
    expect(input.history?.[1].fields[0].fertilizerApplications).toEqual([])
  })

  it("should not collect earlier years with historyYears 0", async () => {
    const input = await collectInputForPhosphateBalance(
      fdm,
      principal,
      "farm",
      timeframe,
      undefined,
      {
        historyYears: 0,
      },
    )
    expect(input.history).toEqual([])
  })

  it("should default a missing bound to a year that keeps the timeframe ordered", async () => {
    const year = new Date().getFullYear()
    const current = await collectInputForPhosphateBalance(
      fdm,
      principal,
      "farm",
      { start: undefined, end: undefined },
      undefined,
      { historyYears: 0 },
    )
    expect(current.timeFrame.start).toEqual(new Date(year, 0, 1))
    expect(current.timeFrame.end).toEqual(new Date(year, 11, 31, 23, 59, 59, 999))

    // Only an end before this year: the start is 1 January of that end's year, not of this year
    const end = new Date(2020, 5, 30)
    const past = await collectInputForPhosphateBalance(
      fdm,
      principal,
      "farm",
      { start: undefined, end },
      undefined,
      { historyYears: 0 },
    )
    expect(past.timeFrame).toEqual({ start: new Date(2020, 0, 1), end })
    expect(fdmCore.getFields).toHaveBeenLastCalledWith(fdm, principal, "farm", past.timeFrame)
  })

  it("should reject a field of another farm", async () => {
    vi.mocked(fdmCore.getField).mockResolvedValue({ ...fields[0], b_id_farm: "other" } as never)
    await expect(
      collectInputForPhosphateBalance(fdm, principal, "farm", timeframe, "f1"),
    ).rejects.toThrow("Field f1 does not belong to farm farm")
  })

  it("should use the per-field queries for one field", async () => {
    vi.mocked(fdmCore.getField).mockResolvedValue({ ...fields[0], b_id_farm: "farm" } as never)
    vi.mocked(fdmCore.getCultivations).mockResolvedValue([
      cultivation("f1", "c1", "nl_265"),
    ] as never)
    // The farm's harvests include those of another field's cultivation, which must be left out
    vi.mocked(fdmCore.getHarvestsForFarm).mockResolvedValue(
      new Map([
        ["c1", [{ b_id_harvesting: "h1" }]],
        ["c-other-field", [{ b_id_harvesting: "h2" }]],
      ]) as never,
    )
    vi.mocked(fdmCore.getSoilAnalyses).mockResolvedValue([] as never)
    vi.mocked(fdmCore.getFertilizerApplications).mockResolvedValue([] as never)
    const input = await collectInputForPhosphateBalance(fdm, principal, "farm", timeframe, "f1")
    expect(fdmCore.getFields).not.toHaveBeenCalled()
    expect(input.fields).toHaveLength(1)
    expect(input.fields[0].harvests).toEqual([{ b_id_harvesting: "h1" }])
    expect(fdmCore.getHarvests).not.toHaveBeenCalled()
    // The field and its soil analyses are read once for the current year and the history
    expect(fdmCore.getField).toHaveBeenCalledTimes(1)
    expect(fdmCore.getSoilAnalyses).toHaveBeenCalledTimes(1)
    expect(input.history).toHaveLength(4)
    expect(input.history?.[0].fields[0].field).toBe(input.fields[0].field)
  })

  it("should not request the NMI estimates without an API key", async () => {
    await collectInputForPhosphateBalance(fdm, principal, "farm", timeframe)
    expect(getSoilParameterEstimates.many).not.toHaveBeenCalled()
  })

  it("should add the NMI estimates and crop history to the fields with a centroid", async () => {
    vi.mocked(fdmCore.getFields).mockResolvedValue([
      { ...fields[0], b_centroid: [5.1, 52.1] },
      { ...fields[1], b_centroid: [5.2, 52.2] },
      { b_id: "strip", b_area: 1, b_bufferstrip: true, b_centroid: [5.3, 52.3] },
    ] as never)
    vi.mocked(fdmCore.getSoilAnalysesForFarm).mockResolvedValue(
      new Map([["f2", [{ a_id: "s1", a_p_ox: 8, a_fe_ox: 20, a_al_ox: 20 }]]]) as never,
    )
    vi.mocked(getSoilParameterEstimates.many).mockReturnValue([
      Promise.resolve(estimate),
      Promise.reject(new Error("timeout")),
    ] as never)
    const input = await collectInputForPhosphateBalance(
      fdm,
      principal,
      "farm",
      timeframe,
      undefined,
      { nmiApiKey: "key" },
    )
    // One request per field with a centroid, buffer strips left out, with a concurrency limit
    expect(getSoilParameterEstimates.many).toHaveBeenCalledWith(
      fdm,
      [
        { a_lat: 52.1, a_lon: 5.1, nmiApiKey: "key" },
        { a_lat: 52.2, a_lon: 5.2, nmiApiKey: "key" },
      ],
      { concurrency: 10 },
    )
    // f1 has no oxalate data: the estimate is added; only the crop history within four years
    expect(input.fields[0].soilAnalyses).toEqual([
      { a_source: "nl-other-nmi", a_p_ox: 10, a_fe_ox: 30, a_al_ox: 30, a_p_cc: 2, a_p_sg: 33 },
    ])
    expect(input.fields[0].cultivation_history).toEqual([{ year: 2024, b_lu_catalogue: "nl_256" }])
    expect(input.fields[0].groundwater).toEqual({
      b_gwl_ghg: 45,
      b_gwl_glg: 150,
      a_source: "nl-other-nmi",
    })
    // A failed request leaves the field unchanged
    expect(input.fields[1].soilAnalyses).toHaveLength(1)
    expect(input.fields[1].cultivation_history).toBeUndefined()
    expect(input.fields[1].groundwater).toBeUndefined()
  })

  it("should add only the estimated P-CaCl2 and the groundwater to a field with oxalate data", async () => {
    vi.mocked(fdmCore.getFields).mockResolvedValue([
      { ...fields[0], b_centroid: [5.1, 52.1] },
      { ...fields[1], b_centroid: [5.2, 52.2] },
    ] as never)
    vi.mocked(fdmCore.getSoilAnalysesForFarm).mockResolvedValue(
      new Map([
        // Measured oxalate data without P-CaCl2
        ["f1", [{ a_id: "s1", a_p_ox: 8, a_fe_ox: 20, a_al_ox: 20 }]],
        // Measured oxalate data and P-CaCl2: nothing to add
        ["f2", [{ a_id: "s2", a_p_ox: 8, a_fe_ox: 20, a_al_ox: 20, a_p_cc: 1.5 }]],
      ]) as never,
    )
    vi.mocked(getSoilParameterEstimates.many).mockReturnValue([
      Promise.resolve(estimate),
      Promise.resolve(estimate),
    ] as never)
    const input = await collectInputForPhosphateBalance(
      fdm,
      principal,
      "farm",
      timeframe,
      undefined,
      { nmiApiKey: "key" },
    )
    expect(input.fields[0].soilAnalyses).toEqual([
      { a_id: "s1", a_p_ox: 8, a_fe_ox: 20, a_al_ox: 20 },
      { a_source: "nl-other-nmi", a_p_cc: 2 },
    ])
    expect(input.fields[1].soilAnalyses).toEqual([
      { a_id: "s2", a_p_ox: 8, a_fe_ox: 20, a_al_ox: 20, a_p_cc: 1.5 },
    ])
    // The groundwater also for fields with measured data
    expect(input.fields[1].groundwater?.b_gwl_glg).toBe(150)
  })

  it("should add the drainages of the timeframe to the fields, not to the earlier years", async () => {
    const drainage = { b_id_drain: "d1", b_id: "f1", b_drain_type: "conventional" }
    vi.mocked(fdmCore.getDrainagesForFarm).mockResolvedValue(new Map([["f1", [drainage]]]) as never)
    const input = await collectInputForPhosphateBalance(fdm, principal, "farm", timeframe)
    expect(fdmCore.getDrainagesForFarm).toHaveBeenCalledTimes(1)
    expect(fdmCore.getDrainagesForFarm).toHaveBeenCalledWith(fdm, principal, "farm", timeframe)
    expect(input.fields[0].drainages).toEqual([drainage])
    expect(input.fields[1].drainages).toEqual([])
    expect(input.history?.[0].fields[0].drainages).toBeUndefined()
  })

  it("should read the drainages of one field with the per-field query", async () => {
    vi.mocked(fdmCore.getField).mockResolvedValue({ ...fields[0], b_id_farm: "farm" } as never)
    vi.mocked(fdmCore.getCultivations).mockResolvedValue([] as never)
    vi.mocked(fdmCore.getSoilAnalyses).mockResolvedValue([] as never)
    vi.mocked(fdmCore.getFertilizerApplications).mockResolvedValue([] as never)
    const drainage = { b_id_drain: "d1", b_id: "f1", b_drain_type: "mole" }
    vi.mocked(fdmCore.getDrainages).mockResolvedValue([drainage] as never)
    const input = await collectInputForPhosphateBalance(fdm, principal, "farm", timeframe, "f1")
    expect(fdmCore.getDrainagesForFarm).not.toHaveBeenCalled()
    expect(fdmCore.getDrainages).toHaveBeenCalledWith(fdm, principal, "f1", timeframe)
    expect(input.fields[0].drainages).toEqual([drainage])
  })
})

describe("collectInputForPhosphateBalanceForFarms", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fdmCore.getFieldsForFarms).mockImplementation(
      forFarms((b_id_farm) =>
        fields.map((f) => ({ ...f, b_id: `${b_id_farm}-${f.b_id}`, b_id_farm })),
      ) as never,
    )
    vi.mocked(fdmCore.getCultivationsForFarms).mockImplementation(
      forFarms(
        (b_id_farm) =>
          new Map([
            [`${b_id_farm}-f1`, [cultivation(`${b_id_farm}-f1`, `${b_id_farm}-c1`, "nl_265")]],
          ]),
      ) as never,
    )
    vi.mocked(fdmCore.getHarvestsForFarms).mockImplementation(forFarms(() => new Map()) as never)
    vi.mocked(fdmCore.getSoilAnalysesForFarms).mockImplementation(
      forFarms(() => new Map()) as never,
    )
    vi.mocked(fdmCore.getFertilizerApplicationsForFarms).mockImplementation(
      forFarms(() => new Map()) as never,
    )
    vi.mocked(fdmCore.getGrazingForFarms).mockImplementation(forFarms(() => []) as never)
    vi.mocked(fdmCore.getDrainagesForFarms).mockImplementation(forFarms(() => new Map()) as never)
    vi.mocked(fdmCore.getEnabledCultivationCataloguesForFarms).mockResolvedValue({
      farm1: ["brp"],
      farm2: ["brp"],
    } as never)
    vi.mocked(fdmCore.getEnabledFertilizerCataloguesForFarms).mockResolvedValue({
      farm1: [],
      farm2: [],
    } as never)
    vi.mocked(fdmCore.getCultivationsFromCatalogues).mockResolvedValue([
      { b_lu_catalogue: "nl_265", b_lu_source: "brp" },
      { b_lu_catalogue: "nl_256", b_lu_source: "brp" },
    ] as never)
    vi.mocked(fdmCore.getFertilizersFromCatalogues).mockResolvedValue([] as never)
  })

  it("should fetch the catalogues once and keep only the items each farm uses", async () => {
    const inputs = await collectInputForPhosphateBalanceForFarms(
      fdm,
      principal,
      ["farm1", "farm2", "farm1"],
      timeframe,
    )
    expect(fdmCore.getCultivationsFromCatalogues).toHaveBeenCalledTimes(1)
    expect(inputs.map((i) => i.b_id_farm)).toEqual(["farm1", "farm2"])
    expect(inputs[0].cultivationDetails.map((c) => c.b_lu_catalogue)).toEqual(["nl_265"])
    expect(inputs[1].fields.map((f) => f.field.b_id)).toEqual(["farm2-f1", "farm2-f2"])
    expect(inputs[1].fields[0].cultivations.map((c) => c.b_lu)).toEqual(["farm2-c1"])
  })

  it("should add the drainages of each farm to its fields", async () => {
    vi.mocked(fdmCore.getDrainagesForFarms).mockImplementation(
      forFarms(
        (b_id_farm) =>
          new Map([
            [`${b_id_farm}-f2`, [{ b_id_drain: `${b_id_farm}-d`, b_id: `${b_id_farm}-f2` }]],
          ]),
      ) as never,
    )
    const inputs = await collectInputForPhosphateBalanceForFarms(
      fdm,
      principal,
      ["farm1", "farm2"],
      timeframe,
    )
    expect(inputs[0].fields[0].drainages).toEqual([])
    expect(inputs[1].fields[1].drainages?.map((d) => d.b_id_drain)).toEqual(["farm2-d"])
  })

  it("should read each kind of record once for all farms, for the timeframe and the history", async () => {
    await collectInputForPhosphateBalanceForFarms(fdm, principal, ["farm1", "farm2"], timeframe)
    for (const getter of [
      fdmCore.getFieldsForFarms,
      fdmCore.getCultivationsForFarms,
      fdmCore.getHarvestsForFarms,
      fdmCore.getSoilAnalysesForFarms,
      fdmCore.getFertilizerApplicationsForFarms,
    ]) {
      expect(getter).toHaveBeenCalledTimes(2)
      expect(getter).toHaveBeenCalledWith(
        fdm,
        principal,
        ["farm1", "farm2"],
        ...(getter === fdmCore.getSoilAnalysesForFarms ? [] : [expect.anything()]),
      )
    }
    expect(fdmCore.getGrazingForFarms).toHaveBeenCalledTimes(1)
    // The drainages only for the timeframe: the leaching is not calculated for earlier years
    expect(fdmCore.getDrainagesForFarms).toHaveBeenCalledTimes(1)
    expect(fdmCore.getDrainagesForFarms).toHaveBeenCalledWith(
      fdm,
      principal,
      ["farm1", "farm2"],
      timeframe,
    )
    expect(fdmCore.getDrainagesForFarm).not.toHaveBeenCalled()
    expect(fdmCore.getFields).not.toHaveBeenCalled()
    expect(fdmCore.getCultivationsForFarm).not.toHaveBeenCalled()
    expect(fdmCore.getGrazingForFarm).not.toHaveBeenCalled()
  })

  it("should add the catalogue details of the crops in the crop history", async () => {
    vi.mocked(fdmCore.getFieldsForFarms).mockImplementation(
      forFarms((b_id_farm) => [
        { ...fields[0], b_id: `${b_id_farm}-f1`, b_id_farm, b_centroid: [5.1, 52.1] },
      ]) as never,
    )
    vi.mocked(getSoilParameterEstimates.many).mockReturnValue([Promise.resolve(estimate)] as never)
    const inputs = await collectInputForPhosphateBalanceForFarms(
      fdm,
      principal,
      ["farm1"],
      timeframe,
      { nmiApiKey: "key" },
    )
    expect(inputs[0].fields[0].cultivation_history).toEqual([
      { year: 2024, b_lu_catalogue: "nl_256" },
    ])
    expect(inputs[0].cultivationDetails.map((c) => c.b_lu_catalogue)).toEqual(["nl_265", "nl_256"])
  })

  it("should log and leave out farms whose records cannot be read", async () => {
    vi.mocked(fdmCore.getFieldsForFarms).mockRejectedValue(new Error("Database error"))
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})

    const result = await collectInputForPhosphateBalanceForFarms(
      fdm,
      principal,
      ["farm1", "farm2"],
      timeframe,
    )

    expect(result).toEqual([])
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining("farm1"), expect.any(Error))
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining("farm2"), expect.any(Error))
    consoleError.mockRestore()
  })

  it("should fail when the principal may not read one of the farms", async () => {
    vi.mocked(fdmCore.getFieldsForFarms).mockRejectedValue(
      new Error("Principal does not have permission to perform this action"),
    )
    await expect(
      collectInputForPhosphateBalanceForFarms(fdm, principal, ["farm1", "farm2"], timeframe),
    ).rejects.toThrow("Principal does not have permission to perform this action")
  })
})
