import {
  type FdmType,
  getAnimalsForHerd,
  getCultivations,
  getEnabledAnimalCategoryCatalogues,
  getEnabledCultivationCatalogues,
  getEnabledFertilizerCatalogues,
  getEnabledMeasureCatalogues,
  getFarm,
  getFarms,
  getFertilizerApplications,
  getFertilizers,
  getFertilizersFromCatalogue,
  getFields,
  getGrazingForHerd,
  getHarvests,
  getHerdsForFarm,
  getMeasures,
  getSoilAnalyses,
  isMeasureAvailableInYear,
  listDerogations,
} from "@nmi-agro/fdm-core"
import { beforeAll, describe, expect, it, vi } from "vitest"
import type { ImportFarmStep } from "./schemas"
import { runImportSteps } from "./import"
import { createTestFdm, createTestUser, seedCatalogues, TEST_MEASURES } from "./test-utils"
import { CATALOGUE_STEPS, revalidateImportSteps } from "./validation"

let fdm: FdmType
let principal_id: string

beforeAll(async () => {
  fdm = createTestFdm()
  await seedCatalogues(fdm)
  principal_id = (await createTestUser(fdm)).principal_id
  // The first sync of the crop protection catalogue takes a few seconds
}, 60_000)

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
const application = (args: Partial<StepOf<"addFertilizerApplicationInKgHa">["arguments"]> = {}) =>
  step("addFertilizerApplicationInKgHa", {
    p_app_id_source: "app1",
    b_id_source: "field1",
    p_id_catalogue: "fert1",
    p_app_amount: 10,
    p_app_method: "broadcasting",
    p_app_date: "2024-04-01",
    ...args,
  })

/** Harvest properties of potatoes, the harvest category of nl_2025. */
const potatoHarvest = {
  b_lu_yield_bruto: 50000,
  b_lu_tarra: 5,
  b_lu_uww: 400,
  b_lu_n_harvestable: 3.5,
} as never

const harvestStep = (args: Partial<StepOf<"addHarvest">["arguments"]> = {}) =>
  step("addHarvest", {
    b_id_harvesting_source: "h1",
    b_lu_id_source: "lu1",
    b_lu_harvest_date: "2024-08-15",
    properties: { b_lu_yield: 12000, b_lu_cp: 180 } as never,
    ...args,
  })

/** The four catalogue steps that every import must contain. */
const catalogueSteps = [
  step("enableCultivationCatalogue", null),
  step("enableFertilizerCatalogue", null),
  step("enableMeasureCatalogue", null),
  step("enableAnimalCategoryCatalogue", null),
]

/**
 * Runs the steps with the catalogue steps appended, so the indices of the given steps stay the
 * same. Their results come after those of the given steps.
 */
function importSteps(
  principal_id: string,
  steps: ImportFarmStep[],
  onProgress?: Parameters<typeof runImportSteps>[3],
) {
  return runImportSteps(fdm, principal_id, [...steps, ...catalogueSteps], onProgress)
}

/** The cultivations of all fields of the farm. */
async function cultivationsOf(b_id_farm: string) {
  const fields = await getFields(fdm, principal_id, b_id_farm)
  return (await Promise.all(fields.map((f) => getCultivations(fdm, principal_id, f.b_id)))).flat()
}

describe("runImportSteps: harvests", () => {
  it("should replace the harvest on the end date of a once-harvested cultivation", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field(),
      cultivation({ b_lu_catalogue: "nl_2025" }),
      harvestStep({ properties: potatoHarvest }),
    ])

    const [lu] = await cultivationsOf(result.b_id_farms[0])
    const harvests = await getHarvests(fdm, principal_id, lu.b_lu)
    expect(harvests).toHaveLength(1)
    expect(harvests[0].b_lu_harvest_date).toEqual(new Date("2024-08-15"))
    expect(lu.b_lu_end).toEqual(new Date("2024-08-15"))
    expect(result.results[3].outcome).toBe("imported")
  })

  it("should add a harvest to a once-harvested cultivation without an end date", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field(),
      cultivation({ b_lu_catalogue: "nl_2025", b_lu_end: null }),
      harvestStep({ properties: potatoHarvest }),
    ])

    const [lu] = await cultivationsOf(result.b_id_farms[0])
    expect(await getHarvests(fdm, principal_id, lu.b_lu)).toHaveLength(1)
  })

  it("should keep the harvests of a cultivation that is harvested multiple times", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field(),
      cultivation(),
      harvestStep({ b_lu_harvest_date: "2024-06-15" }),
      harvestStep({ b_id_harvesting_source: "h2", b_lu_harvest_date: "2024-08-15" }),
    ])

    const [lu] = await cultivationsOf(result.b_id_farms[0])
    expect(await getHarvests(fdm, principal_id, lu.b_lu)).toHaveLength(2)
  })

  it("should abort and roll back when fdm-core rejects the harvest", async () => {
    const user = await createTestUser(fdm)

    // A harvest before the cultivation starts is rejected by fdm-core.
    await expect(
      importSteps(user.principal_id, [
        farm(),
        field(),
        cultivation({ b_lu_catalogue: "nl_2025" }),
        harvestStep({ b_lu_harvest_date: "2023-01-01", properties: potatoHarvest }),
      ]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: step 3 (addHarvest) failed, nothing was imported",
    })

    expect(await getFarms(fdm, user.principal_id)).toEqual([])
  })
})

describe("runImportSteps", () => {
  it("should add the farm for the user and return its id", async () => {
    const result = await importSteps(principal_id, [farm()])

    expect(result.b_id_farms).toEqual([expect.any(String)])
    expect(result.results[0]).toEqual({
      index: 0,
      functionName: "addFarm",
      outcome: "imported",
      resource_id: result.b_id_farms[0],
    })
    expect(await getFarm(fdm, principal_id, result.b_id_farms[0])).toMatchObject({
      b_name_farm: "Farm",
      b_businessid_farm: "kvk",
      b_address_farm: "Weg 1",
      b_postalcode_farm: "1234XY",
    })
  })

  it("should report progress for every step that runs, also when it is skipped", async () => {
    const onProgress = vi.fn()

    await importSteps(
      principal_id,
      [
        farm(),
        field("field1", { status: "invalid" }),
        // Skipped because its field was invalid.
        cultivation(),
        field("field2"),
      ],
      onProgress,
    )

    // 8 steps, of which the invalid field doesn't count; the 4 catalogue steps do.
    const total = 7
    expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual(
      Array.from({ length: total }, (_, i) => ({ completed: i + 1, total })),
    )
  })

  it("should run the steps in order and link them through the created ids", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field(),
      cultivation(),
      step("addHarvest", {
        b_id_harvesting_source: "h1",
        b_lu_id_source: "lu1",
        b_lu_harvest_date: "2024-08-15",
        properties: { b_lu_yield: 12000, b_lu_cp: 180 } as never,
      }),
    ])

    expect(result.results.every((r) => r.outcome === "imported")).toBe(true)
    const fields = await getFields(fdm, principal_id, result.b_id_farms[0])
    expect(fields).toHaveLength(1)
    expect(fields[0]).toMatchObject({
      b_name: "Field",
      b_id_source: "rvo-1",
      b_acquiring_method: "nl_01",
      b_bufferstrip: false,
      b_start: new Date("2024-01-01T00:00:00.000+01:00"),
    })
    const [lu] = await getCultivations(fdm, principal_id, fields[0].b_id)
    expect(lu).toMatchObject({
      b_lu_catalogue: "nl_265",
      b_lu_start: new Date("2024-03-01"),
      b_lu_end: new Date("2024-09-01"),
    })
    const [harvest] = await getHarvests(fdm, principal_id, lu.b_lu)
    expect(harvest.b_lu_harvest_date).toEqual(new Date("2024-08-15"))
    expect(harvest.harvestable.harvestable_analyses[0]).toMatchObject({
      b_lu_yield: 12000,
      b_lu_cp: 180,
    })
  })

  it("should pass the end date of a field", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      step("addField", { ...field().arguments, b_end: "2025-01-01T00:00:00.000+01:00" }),
      cultivation({ b_lu_end: null }),
    ])

    const fields = await getFields(fdm, principal_id, result.b_id_farms[0])
    expect(fields.length).toBeGreaterThanOrEqual(1)
    const f = fields[0]
    // fdm-core ends a field 1 ms before the given end of the year
    expect(f.b_end).toEqual(new Date("2024-12-31T22:59:59.999Z"))
    expect(await cultivationsOf(result.b_id_farms[0])).toHaveLength(1)
  })

  it("should add the derogation to the farm", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      step("addDerogation", { b_id_farm_source: "farm1", b_derogation_year: 2024 }),
    ])

    expect(await listDerogations(fdm, principal_id, result.b_id_farms[0])).toMatchObject([
      { b_derogation_year: 2024 },
    ])
  })

  it("should enable the catalogues on the farm", async () => {
    const result = await runImportSteps(fdm, principal_id, [farm(), ...catalogueSteps])

    const [b_id_farm] = result.b_id_farms
    expect(await getEnabledCultivationCatalogues(fdm, principal_id, b_id_farm)).toContain("brp")
    expect(await getEnabledFertilizerCatalogues(fdm, principal_id, b_id_farm)).toContain("baat")
    expect(await getEnabledMeasureCatalogues(fdm, principal_id, b_id_farm)).toContain("bln")
    expect(await getEnabledAnimalCategoryCatalogues(fdm, principal_id, b_id_farm)).toContain("rvo")
  })

  it("should import several farms and run the catalogue steps for each of them once", async () => {
    const farm2 = step("addFarm", {
      b_id_farm_source: "farm2",
      b_name_farm: "Farm 2",
      b_businessid_farm: null,
      b_address_farm: null,
      b_postalcode_farm: null,
    })
    const result = await runImportSteps(fdm, principal_id, [
      farm(),
      step("enableCultivationCatalogue", null),
      farm2,
      ...catalogueSteps,
    ])

    expect(result.b_id_farms).toHaveLength(2)
    expect(result.results.every((r) => r.outcome === "imported")).toBe(true)
    for (const b_id_farm of result.b_id_farms) {
      expect(await getEnabledCultivationCatalogues(fdm, principal_id, b_id_farm)).toContain("brp")
      expect(await getEnabledFertilizerCatalogues(fdm, principal_id, b_id_farm)).toContain("baat")
    }
  })

  it("should apply a catalogue step that comes before the farm to that farm", async () => {
    const result = await runImportSteps(fdm, principal_id, [...catalogueSteps, farm()])

    expect(result.results[0]).toMatchObject({ outcome: "imported" })
    expect(
      await getEnabledCultivationCatalogues(fdm, principal_id, result.b_id_farms[0]),
    ).toContain("brp")
  })

  it.each(catalogueSteps.map((s) => s.functionName))(
    "should import nothing when %s is missing",
    async (missing) => {
      const user = await createTestUser(fdm)

      await expect(
        runImportSteps(fdm, user.principal_id, [
          farm(),
          ...catalogueSteps.filter((s) => s.functionName !== missing),
        ]),
      ).rejects.toMatchObject({
        code: "invalid_backend_response",
        status: 500,
        message: `The import steps do not enable every catalogue, missing: ${missing}.`,
      })
      expect(await getFarms(fdm, user.principal_id)).toEqual([])
    },
  )

  it("should import nothing when a catalogue step is invalid, and name every missing step", async () => {
    const user = await createTestUser(fdm)

    await expect(
      runImportSteps(fdm, user.principal_id, [
        farm(),
        step("enableCultivationCatalogue", null),
        step("enableFertilizerCatalogue", null, { status: "invalid" }),
      ]),
    ).rejects.toMatchObject({
      code: "invalid_backend_response",
      message:
        "The import steps do not enable every catalogue, missing: enableFertilizerCatalogue, enableMeasureCatalogue, enableAnimalCategoryCatalogue.",
    })
    await expect(runImportSteps(fdm, user.principal_id, [farm()])).rejects.toMatchObject({
      message:
        "The import steps do not enable every catalogue, missing: enableCultivationCatalogue, enableFertilizerCatalogue, enableMeasureCatalogue, enableAnimalCategoryCatalogue.",
    })
    expect(await getFarms(fdm, user.principal_id)).toEqual([])
  })

  it("should add every fertilizer of the enabled catalogues to each farm", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      step("addFarm", { ...farm().arguments, b_id_farm_source: "farm2" }),
      step("enableFertilizerCatalogue", null),
    ])

    for (const b_id_farm of result.b_id_farms) {
      const catalogue = await getFertilizersFromCatalogue(fdm, principal_id, b_id_farm)
      const fertilizers = await getFertilizers(fdm, principal_id, b_id_farm)
      expect(catalogue.length).toBeGreaterThan(0)
      expect(fertilizers.map((f) => f.p_id_catalogue).sort()).toEqual(
        catalogue.map((f) => f.p_id_catalogue).sort(),
      )
    }
  })

  it("should apply the farm's fertilizer of the catalogue code without adding it again", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      step("enableFertilizerCatalogue", null),
      field(),
      application({ p_app_id_source: "a1", p_id_catalogue: "BAAT002" }),
      application({ p_app_id_source: "a2", p_id_catalogue: "BAAT002", p_app_amount: 20 }),
      application({ p_app_id_source: "a3", p_id_catalogue: "BAAT003" }),
    ])

    const fertilizers = await getFertilizers(fdm, principal_id, result.b_id_farms[0])
    const codes = fertilizers.map((f) => f.p_id_catalogue)
    expect(new Set(codes).size).toBe(codes.length)
    const p_id_of = (code: string) => fertilizers.find((f) => f.p_id_catalogue === code)?.p_id
    const [f] = await getFields(fdm, principal_id, result.b_id_farms[0])
    const applications = await getFertilizerApplications(fdm, principal_id, f.b_id)
    expect(applications).toHaveLength(3)
    expect(applications.map((a) => a.p_id).sort()).toEqual(
      [p_id_of("BAAT002"), p_id_of("BAAT002"), p_id_of("BAAT003")].sort(),
    )
    expect(applications.map((a) => a.p_app_amount)).toContain(20)
    expect(applications[0].p_app_method).toBe("broadcasting")
  })

  it("should pick a fertilizer for each farm and apply the pick of the field's own farm", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      step("addFarm", { ...farm().arguments, b_id_farm_source: "farm2" }),
      step("enableFertilizerCatalogue", null),
      field("field1"),
      step("addField", { ...field("field2").arguments, b_id_farm_source: "farm2" }),
      application({ p_app_id_source: "a1", p_id_catalogue: "BAAT002" }),
      application({ p_app_id_source: "a2", b_id_source: "field2", p_id_catalogue: "BAAT002" }),
    ])

    const picks = await Promise.all(
      result.b_id_farms.map(async (b_id_farm) => {
        const fertilizer = (await getFertilizers(fdm, principal_id, b_id_farm)).find(
          (f) => f.p_id_catalogue === "BAAT002",
        )!
        const [f] = await getFields(fdm, principal_id, b_id_farm)
        const [app] = await getFertilizerApplications(fdm, principal_id, f.b_id)
        return { p_id: fertilizer.p_id, applied: app.p_id }
      }),
    )
    expect(picks[0].p_id).not.toBe(picks[1].p_id)
    for (const pick of picks) expect(pick.applied).toBe(pick.p_id)
  })

  it("should enable a catalogue before steps that need it, wherever its step is placed", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field(),
      step("addMeasure", {
        m_id_source: "m1",
        b_id_source: "field1",
        m_id_catalogue: TEST_MEASURES[0].m_id,
        m_start: "2024-01-01",
        m_end: null,
      }),
      step("enableMeasureCatalogue", null),
      step("enableMeasureCatalogue", null),
    ])

    expect(result.results.every((r) => r.outcome === "imported")).toBe(true)
    const [f] = await getFields(fdm, principal_id, result.b_id_farms[0])
    expect(await getMeasures(fdm, principal_id, f.b_id)).toHaveLength(1)
  })

  it("should add measures with the start and end date of the measure", async () => {
    const measure = (id: string, catalogue: string, m_start: string, m_end: string | null) =>
      step("addMeasure", {
        m_id_source: id,
        b_id_source: "field1",
        m_id_catalogue: catalogue,
        m_start,
        m_end,
      })

    const result = await importSteps(principal_id, [
      farm(),
      step("enableMeasureCatalogue", null),
      field(),
      measure("m1", TEST_MEASURES[0].m_id, "2023-01-01", "2023-12-31"),
      measure("m2", TEST_MEASURES[2].m_id, "2024-01-01", null),
    ])

    const [f] = await getFields(fdm, principal_id, result.b_id_farms[0])
    const measures = await getMeasures(fdm, principal_id, f.b_id)
    expect(measures).toHaveLength(2)
    expect(measures.find((m) => m.m_id === TEST_MEASURES[0].m_id)).toMatchObject({
      m_start: new Date("2023-01-01"),
      m_end: new Date("2023-12-31"),
    })
    expect(measures.find((m) => m.m_id === TEST_MEASURES[2].m_id)?.m_end).toBeNull()
  })

  it("should import a field of several parts with its largest part", async () => {
    const small = [
      [
        [5.2, 52],
        [5.21, 52],
        [5.21, 52.01],
        [5.2, 52],
      ],
    ]
    const steps = await revalidateImportSteps(fdm, principal_id, [
      ...CATALOGUE_STEPS.map((name) => step(name, null)),
      farm(),
      step("addField", {
        ...field().arguments,
        b_geometry: { type: "MultiPolygon", coordinates: [small, geometry.coordinates] },
      }),
    ])

    const result = await runImportSteps(fdm, principal_id, steps)

    const [f] = await getFields(fdm, principal_id, result.b_id_farms[0])
    expect(f.b_geometry).toEqual(geometry)
  })

  it("should import a withdrawn measure as history", async () => {
    const steps = await revalidateImportSteps(fdm, principal_id, [
      ...CATALOGUE_STEPS.map((name) => step(name, null)),
      farm(),
      field(),
      step("addMeasure", {
        m_id_source: "m1",
        b_id_source: "field1",
        m_id_catalogue: TEST_MEASURES[3].m_id,
        m_start: "2023-01-01",
        m_end: "2023-12-31",
      }),
    ])

    const result = await runImportSteps(fdm, principal_id, steps)

    const [f] = await getFields(fdm, principal_id, result.b_id_farms[0])
    const measures = await getMeasures(fdm, principal_id, f.b_id)
    expect(measures.map((m) => m.m_id)).toEqual([TEST_MEASURES[3].m_id])
    expect(isMeasureAvailableInYear(measures[0], 2023)).toBe(false)
  })

  it("should abort on a measure without start date", async () => {
    const user = await createTestUser(fdm)

    await expect(
      importSteps(user.principal_id, [
        farm(),
        step("enableMeasureCatalogue", null),
        field(),
        step("addMeasure", {
          m_id_source: "m1",
          b_id_source: "field1",
          m_id_catalogue: TEST_MEASURES[0].m_id,
          m_start: null,
          m_end: null,
        }),
      ]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: step 3 (addMeasure) failed, nothing was imported",
      cause: expect.objectContaining({ message: "Argument m_start is missing." }),
    })
    expect(await getFarms(fdm, user.principal_id)).toEqual([])
  })

  it("should add soil analyses without the parameters that are null", async () => {
    const result = await importSteps(principal_id, [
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

    const [f] = await getFields(fdm, principal_id, result.b_id_farms[0])
    const [analysis] = await getSoilAnalyses(fdm, principal_id, f.b_id)
    expect(analysis).toMatchObject({
      a_source: "nl-other-nmi",
      a_depth_lower: 30,
      a_som_loi: 3.2,
      a_clay_mi: null,
      b_soiltype_agr: "dekzand",
    })
  })

  it("should create herds, change their animals and graze fields with them", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      step("enableAnimalCategoryCatalogue", null),
      field(),
      // A field is grazed only on days with grassland: permanent grassland through both grazings
      cultivation(),
      step("addHerd", {
        l_id_herd_source: "herd1",
        b_id_farm_source: "farm1",
        l_herd_name: "Koeien",
        l_id_category: "rvo_100",
        l_start: "2024-05-01",
      }),
      step("addAnimalsToHerd", {
        l_id_herd_source: "herd1",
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
      step("removeAnimalsFromHerd", {
        l_id_herd_source: "herd1",
        count: 40,
        l_leaving_date: "2024-07-01",
      }),
      step("addGrazing", {
        l_id_grazing_source: "g2",
        l_id_herd_source: "herd1",
        b_id_source: "field1",
        l_grazing_start: "2024-07-01",
        l_grazing_end: "2024-08-01",
      }),
    ])

    expect(result.results.every((r) => r.outcome === "imported")).toBe(true)
    expect(result.results[5].resource_id).toBeUndefined()
    const herds = await getHerdsForFarm(fdm, principal_id, result.b_id_farms[0])
    expect(herds).toHaveLength(1)
    expect(herds[0]).toMatchObject({ l_herd_name: "Koeien", l_id_category: "rvo_100" })
    // 100 animals arrived, 40 of them left before the second grazing.
    expect(await getAnimalsForHerd(fdm, principal_id, herds[0].l_id_herd)).toHaveLength(60)
    const [f] = await getFields(fdm, principal_id, result.b_id_farms[0])
    const grazings = await getGrazingForHerd(fdm, principal_id, herds[0].l_id_herd)
    expect(grazings).toHaveLength(2)
    expect(grazings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          b_id: f.b_id,
          l_id_herd: herds[0].l_id_herd,
          l_grazing_start: new Date("2024-05-01"),
          l_grazing_end: new Date("2024-06-01"),
        }),
        expect.objectContaining({
          l_grazing_start: new Date("2024-07-01"),
          l_grazing_end: new Date("2024-08-01"),
        }),
      ]),
    )
  })

  it("should skip the animal changes of a herd that was not imported", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      step(
        "addHerd",
        {
          l_id_herd_source: "herd1",
          b_id_farm_source: "farm1",
          l_herd_name: "Koeien",
          l_id_category: "rvo_100",
          l_start: "2024-05-01",
        },
        { status: "invalid", warnings: ["unknown_cattle_type"] },
      ),
      step("addAnimalsToHerd", {
        l_id_herd_source: "herd1",
        count: 10,
        l_arriving_date: "2024-05-01",
      }),
      step("removeAnimalsFromHerd", {
        l_id_herd_source: "herd1",
        count: 5,
        l_leaving_date: "2024-07-01",
      }),
    ])

    expect(result.results.slice(1, 4).map((r) => [r.outcome, r.reason])).toEqual([
      ["skipped", "invalid"],
      ["skipped", "missing_parent"],
      ["skipped", "missing_parent"],
    ])
    expect(await getHerdsForFarm(fdm, principal_id, result.b_id_farms[0])).toEqual([])
  })

  it("should skip invalid steps and not import them", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field(),
      cultivation({}, { status: "invalid" }),
    ])

    expect(await cultivationsOf(result.b_id_farms[0])).toEqual([])
    expect(result.results[2]).toEqual({
      index: 2,
      functionName: "addCultivation",
      outcome: "skipped",
      reason: "invalid",
    })
  })

  it("should import corrected steps", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field(),
      cultivation({}, { status: "corrected", warnings: ["invalid_end_date"] }),
    ])

    expect(await cultivationsOf(result.b_id_farms[0])).toHaveLength(1)
    expect(result.results[2].outcome).toBe("imported")
  })

  it("should skip the children of a step that was not imported", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field("field1", { status: "invalid" }),
      cultivation(),
      application(),
    ])

    expect(await getFields(fdm, principal_id, result.b_id_farms[0])).toEqual([])
    expect(result.results.slice(0, 4).map((r) => [r.outcome, r.reason])).toEqual([
      ["imported", undefined],
      ["skipped", "invalid"],
      ["skipped", "missing_parent"],
      ["skipped", "missing_parent"],
    ])
  })

  it("should skip a fertilizer application whose fertilizer the farm doesn't have", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field(),
      application({ p_id_catalogue: "not_in_baat" }),
    ])

    expect(result.results[2]).toMatchObject({ outcome: "skipped", reason: "missing_parent" })
    const fertilizers = await getFertilizers(fdm, principal_id, result.b_id_farms[0])
    expect(fertilizers.map((f) => f.p_id_catalogue)).not.toContain("not_in_baat")
    const [f] = await getFields(fdm, principal_id, result.b_id_farms[0])
    expect(await getFertilizerApplications(fdm, principal_id, f.b_id)).toEqual([])
  })

  it("should roll everything back when a later step is rejected by fdm-core", async () => {
    const user = await createTestUser(fdm)

    // The cultivation catalogue does not contain this code, which fdm-core rejects.
    await expect(
      importSteps(user.principal_id, [
        farm(),
        field("field1"),
        cultivation({ b_lu_catalogue: "nl_0" }),
      ]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: step 2 (addCultivation) failed, nothing was imported",
      code: "unknown_error",
      status: 500,
    })

    expect(await getFarms(fdm, user.principal_id)).toEqual([])
  })

  it("should abort on a step whose required argument is null", async () => {
    const user = await createTestUser(fdm)

    await expect(
      importSteps(user.principal_id, [farm(), field(), cultivation({ b_lu_start: null })]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: step 2 (addCultivation) failed, nothing was imported",
      cause: expect.objectContaining({ message: "Argument b_lu_start is missing." }),
    })
    expect(await getFarms(fdm, user.principal_id)).toEqual([])
  })

  it("should skip a step with a null link, which a corrected step can have after editing", async () => {
    const result = await importSteps(principal_id, [
      farm(),
      field(),
      cultivation({ b_id_source: null }),
    ])

    expect(result.results[2]).toMatchObject({ outcome: "skipped", reason: "missing_parent" })
    expect(await cultivationsOf(result.b_id_farms[0])).toEqual([])
  })

  it("should make the importing user the owner, so other users cannot see the farm", async () => {
    const user = await createTestUser(fdm)
    const {
      b_id_farms: [b_id_farm],
    } = await importSteps(user.principal_id, [farm()])

    expect((await getFarms(fdm, user.principal_id)).map((f) => f.b_id_farm)).toEqual([b_id_farm])
    expect((await getFarms(fdm, principal_id)).map((f) => f.b_id_farm)).not.toContain(b_id_farm)
  })

  it("should throw when the database fails, and not import anything", async () => {
    // Nothing in the steps can make the connection fail, so the database itself is mocked.
    const user = await createTestUser(fdm)
    const transaction = vi.spyOn(fdm, "transaction").mockRejectedValueOnce(new Error("db down"))

    try {
      await expect(importSteps(user.principal_id, [farm()])).rejects.toMatchObject({
        message: "Exception for runImportSteps",
        code: "unknown_error",
      })
    } finally {
      transaction.mockRestore()
    }
    expect(await getFarms(fdm, user.principal_id)).toEqual([])
  })

  it("should throw when no farm was imported", async () => {
    const user = await createTestUser(fdm)

    await expect(
      importSteps(user.principal_id, [farm({ status: "invalid" })]),
    ).rejects.toMatchObject({
      message: "Exception for runImportSteps: no farm was imported",
    })
    await expect(importSteps(user.principal_id, [])).rejects.toMatchObject({
      message: "Exception for runImportSteps: no farm was imported",
    })
    expect(await getFarms(fdm, user.principal_id)).toEqual([])
  })
})
