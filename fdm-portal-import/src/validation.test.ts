import {
  type FdmType,
  getCultivationsFromCatalogues,
  getDefaultsForHarvestParameters,
  P_APP_AMOUNT_MAX,
} from "@nmi-agro/fdm-core"
import { beforeAll, describe, expect, it, vi } from "vitest"
import type { ImportFarmStep } from "./schemas"
import {
  createFarmWithFertilizers,
  createTestFdm,
  createTestUser,
  seedCatalogues,
  TEST_MEASURES,
} from "./test-utils"
import {
  CATALOGUE_STEPS,
  type ImportCatalogues,
  REQUIRED_ESTIMATE_SOIL_PARAMETERS,
  mergeImportedCultivations,
  revalidateImportSteps,
  validateImportedCultivations,
  validateImportedFarms,
  validateImportedFertilizerApplications,
  validateImportedHarvests,
  validateImportedHerds,
  validateImportedMeasures,
  validateImportedSoilAnalyses,
  validateImportStepLinkage,
} from "./validation"

type Name = ImportFarmStep["functionName"]
type StepOf<N extends Name> = Extract<ImportFarmStep, { functionName: N }>

/** Builds a valid step; `args` overrides the default arguments. */
function step<N extends Name>(
  functionName: N,
  args: Partial<StepOf<N>["arguments"]>,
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

const farm = (args?: Partial<StepOf<"addFarm">["arguments"]>) =>
  step("addFarm", { b_id_farm_source: "farm1", ...args })
const field = (id = "field1", extra: Partial<Pick<ImportFarmStep, "status">> = {}) =>
  step("addField", { b_id_farm_source: "farm1", b_id_source: id }, extra)
const cultivation = (args: Partial<StepOf<"addCultivation">["arguments"]> = {}) =>
  step("addCultivation", {
    b_lu_id_source: "lu1",
    b_id_source: "field1",
    b_lu_catalogue: "nl_265",
    b_lu_start: "2024-03-01",
    b_lu_end: "2024-09-01",
    ...args,
  })
const harvest = (args: Partial<StepOf<"addHarvest">["arguments"]> = {}) =>
  step("addHarvest", {
    b_id_harvesting_source: "h1",
    b_lu_id_source: "lu1",
    b_lu_harvest_date: "2024-09-01",
    ...args,
  })
const application = (args: Partial<StepOf<"addFertilizerApplicationInKgHa">["arguments"]> = {}) =>
  step("addFertilizerApplicationInKgHa", {
    p_app_id_source: "app1",
    b_id_source: "field1",
    p_id_catalogue: "BAAT002",
    p_app_amount: 10,
    ...args,
  })
const measure = (
  id: string,
  catalogue: string | null,
  fieldId = "field1",
  period: { m_start?: string | null; m_end?: string | null } = {},
  extra: Partial<Pick<ImportFarmStep, "status" | "warnings">> = {},
) =>
  step(
    "addMeasure",
    {
      m_id_source: id,
      b_id_source: fieldId,
      m_id_catalogue: catalogue,
      m_start: "2024-01-01",
      m_end: "2024-12-31",
      ...period,
    },
    extra,
  )
const herd = (category = "rvo_100", id = "herd1") =>
  step("addHerd", {
    l_id_herd_source: id,
    b_id_farm_source: "farm1",
    l_id_category: category,
  })
const animalsAdded = (id = "herd1") =>
  step("addAnimalsToHerd", { l_id_herd_source: id, count: 10, l_arriving_date: "2024-05-01" })
const animalsRemoved = (id = "herd1") =>
  step("removeAnimalsFromHerd", { l_id_herd_source: id, count: 5, l_leaving_date: "2024-07-01" })
const grazing = (args: Partial<StepOf<"addGrazing">["arguments"]> = {}) =>
  step("addGrazing", {
    l_id_grazing_source: "g1",
    l_id_herd_source: "herd1",
    b_id_source: "field1",
    ...args,
  })
const soil = (args: Partial<StepOf<"addSoilAnalysis">["arguments"]> = {}) =>
  step("addSoilAnalysis", { b_id_source: "field1", a_source: "nl-other-nmi", ...args })

const completeEstimate = Object.fromEntries(
  REQUIRED_ESTIMATE_SOIL_PARAMETERS.map((p) => [p, p === "b_soiltype_agr" ? "dekzand" : 1]),
)

describe("validateImportStepLinkage", () => {
  it("should keep a complete, valid import as it is", () => {
    const steps = [
      farm(),
      field(),
      cultivation(),
      harvest(),
      application(),
      measure("m1", "bln_BM1"),
      soil(),
      herd(),
      animalsAdded(),
      grazing(),
      animalsRemoved(),
    ]

    expect(validateImportStepLinkage(steps)).toEqual(steps)
  })

  it("should not change the steps it is given", () => {
    const steps = [farm(), cultivation()]
    const copy = structuredClone(steps)

    validateImportStepLinkage(steps)

    expect(steps).toEqual(copy)
  })

  it("should invalidate a derogation whose farm comes later and keep its farm id", () => {
    const derogation = step("addDerogation", { b_id_farm_source: "farm1", b_derogation_year: 2025 })

    const [result] = validateImportStepLinkage([derogation, farm()])

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["unknown_farm"])
    expect(result.arguments).toEqual(derogation.arguments)
    expect(validateImportStepLinkage([farm(), derogation])[1]).toEqual(derogation)
  })

  it("should invalidate a field without a farm and keep its farm id", () => {
    const [result] = validateImportStepLinkage([field()])

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["unknown_farm"])
    expect((result as StepOf<"addField">).arguments.b_id_farm_source).toBe("farm1")
  })

  it("should invalidate a field of an invalid farm", () => {
    const invalidFarm = { ...farm(), status: "invalid" as const }

    const result = validateImportStepLinkage([invalidFarm, field()])

    expect(result[1].status).toBe("invalid")
    expect(result[1].warnings).toEqual(["invalid_farm"])
  })

  it.each([
    ["addCultivation", cultivation()],
    ["addFertilizerApplicationInKgHa", application()],
    ["addMeasure", measure("m1", "bln_BM1")],
    ["addSoilAnalysis", soil()],
    ["addGrazing", grazing({ l_id_herd_source: "herd1" })],
  ] as const)("should null the field id of %s without a field", (_name, child) => {
    const result = validateImportStepLinkage([farm(), herd(), child])
    const last = result[2] as ImportFarmStep & { arguments: { b_id_source: string | null } }

    expect(last.status).toBe("invalid")
    expect(last.warnings).toEqual(["unknown_field"])
    expect(last.arguments.b_id_source).toBeNull()
  })

  it("should null the field id and warn invalid_field for an invalid field", () => {
    const result = validateImportStepLinkage([
      farm(),
      field("field1", { status: "invalid" }),
      cultivation(),
    ])

    expect(result[2].status).toBe("invalid")
    expect(result[2].warnings).toEqual(["invalid_field"])
    expect((result[2] as StepOf<"addCultivation">).arguments.b_id_source).toBeNull()
  })

  it("should treat a null field id on a step that claims to be valid as unknown", () => {
    const result = validateImportStepLinkage([farm(), field(), cultivation({ b_id_source: null })])

    expect(result[2].status).toBe("invalid")
    expect(result[2].warnings).toEqual(["unknown_field"])
  })

  it("should not accept a parent that comes later in the steps", () => {
    const result = validateImportStepLinkage([farm(), cultivation(), field()])

    expect(result[1].status).toBe("invalid")
    expect(result[1].warnings).toEqual(["unknown_field"])
    expect(result[2].status).toBe("valid")
  })

  it("should invalidate a harvest without a cultivation", () => {
    const result = validateImportStepLinkage([farm(), field(), harvest()])
    const last = result[2] as StepOf<"addHarvest">

    expect(last.status).toBe("invalid")
    expect(last.warnings).toEqual(["invalid_cultivation"])
    expect(last.arguments.b_lu_id_source).toBeNull()
  })

  it("should cascade: a field without a farm invalidates its cultivation and harvest", () => {
    const result = validateImportStepLinkage([field(), cultivation(), harvest()])

    expect(result.map((s) => s.status)).toEqual(["invalid", "invalid", "invalid"])
    expect(result[1].warnings).toEqual(["invalid_field"])
    expect(result[2].warnings).toEqual(["invalid_cultivation"])
  })

  it("should invalidate a grazing without a herd and without a field, with both warnings", () => {
    const result = validateImportStepLinkage([farm(), grazing()])
    const last = result[1] as StepOf<"addGrazing">

    expect(last.status).toBe("invalid")
    expect(last.warnings).toEqual(["unknown_field", "unknown_herd"])
    expect(last.arguments.b_id_source).toBeNull()
    expect(last.arguments.l_id_herd_source).toBeNull()
  })

  it("should invalidate a herd without a farm and the grazings of an invalid herd", () => {
    const result = validateImportStepLinkage([herd(), farm(), field(), grazing()])

    expect(result[0].warnings).toEqual(["unknown_farm"])
    expect(result[3].warnings).toEqual(["invalid_herd"])
    expect((result[3] as StepOf<"addGrazing">).arguments.l_id_herd_source).toBeNull()
  })

  it.each([
    ["addAnimalsToHerd", animalsAdded()],
    ["removeAnimalsFromHerd", animalsRemoved()],
  ] as const)("should check the herd of %s and keep its herd id", (_name, change) => {
    expect(validateImportStepLinkage([farm(), herd(), change])[2]).toEqual(change)

    const [unknown] = validateImportStepLinkage([change, farm(), herd()])
    expect(unknown.status).toBe("invalid")
    expect(unknown.warnings).toEqual(["unknown_herd"])
    expect(unknown.arguments).toEqual(change.arguments)

    const invalid = validateImportStepLinkage([herd(), farm(), change])
    expect(invalid[2].status).toBe("invalid")
    expect(invalid[2].warnings).toEqual(["invalid_herd"])
    expect(validateImportStepLinkage(invalid)).toEqual(invalid)
  })

  it("should keep the existing warnings of a step and not repeat a warning", () => {
    const already = step("addCultivation", { b_id_source: "gone" }, { warnings: ["unknown_field"] })

    const [result] = validateImportStepLinkage([already])

    expect(result.warnings).toEqual(["unknown_field"])
  })

  it("should give the same result when it runs twice", () => {
    const steps = [
      farm(),
      field("field1", { status: "invalid" }),
      cultivation(),
      harvest(),
      measure("m1", "bln_BM1", "gone"),
      herd("rvo_100", "herd2"),
      grazing(),
    ]

    const once = validateImportStepLinkage(steps)
    const expected = structuredClone(once)

    expect(validateImportStepLinkage(once)).toEqual(expected)
  })

  it("should invalidate a grazing of a herd on a field of another farm and keep both ids", () => {
    const steps = [
      farm(),
      step("addFarm", { b_id_farm_source: "farm2" }),
      field(),
      step("addHerd", {
        l_id_herd_source: "herd2",
        b_id_farm_source: "farm2",
        l_id_category: "rvo_100",
      }),
      grazing({ l_id_herd_source: "herd2" }),
    ]

    const once = validateImportStepLinkage(steps)
    const last = once[4] as StepOf<"addGrazing">

    expect(once.slice(0, 4)).toEqual(steps.slice(0, 4))
    expect(last.status).toBe("invalid")
    expect(last.warnings).toEqual(["field_of_other_farm"])
    expect(last.arguments).toMatchObject({ b_id_source: "field1", l_id_herd_source: "herd2" })
    expect(validateImportStepLinkage(once)).toEqual(once)
  })

  it("should not touch the steps without parents", () => {
    const steps = [step("enableCultivationCatalogue", null as never)]

    expect(validateImportStepLinkage(steps)).toEqual(steps)
  })
})

describe("validateImportedFarms", () => {
  it("should keep custom farm names", () => {
    const step = farm({ b_name_farm: "Melkveebedrijf" })

    expect(validateImportedFarms([step])).toEqual([step])
  })

  it("should override the default farm name found on the portal, to be friendlier", () => {
    const step: ImportFarmStep = farm({ b_name_farm: "Farm 1" })

    expect(validateImportedFarms([step])).toEqual([
      {
        functionName: "addFarm",
        status: "corrected",
        warnings: ["default_name_overridden"],
        arguments: { ...step.arguments, b_name_farm: "Mijn Bedrijf" },
      },
    ])
  })

  it("should also trim and match default name, ignoring case", () => {
    const step: ImportFarmStep = farm({ b_name_farm: "  fARM 1 " })

    expect(validateImportedFarms([step])).toEqual([
      {
        functionName: "addFarm",
        status: "corrected",
        warnings: ["default_name_overridden"],
        arguments: { ...step.arguments, b_name_farm: "Mijn Bedrijf" },
      },
    ])
  })

  it("should not change null farm name", () => {
    const step: ImportFarmStep = farm({ b_name_farm: null })

    expect(validateImportedFarms([step])).toEqual([step])
  })
})

describe("mergeImportedCultivations", () => {
  const catalogue: ImportCatalogues["cultivations"] = [
    { b_lu_catalogue: "nl_265", b_lu_ya: null, b_lu_harvestable: "multiple" },
    { b_lu_catalogue: "nl_none", b_lu_ya: null, b_lu_harvestable: "none" },
    { b_lu_catalogue: "nl_once", b_lu_ya: null, b_lu_harvestable: "once" },
  ]
  const grass = (id: string, b_lu_start: string, b_lu_end: string | null, b_id_source = "field1") =>
    cultivation({ b_lu_id_source: id, b_id_source, b_lu_start, b_lu_end })

  it("should merge a grassland of consecutive years into the first cultivation", () => {
    const steps = [
      field(),
      grass("lu1", "2022-01-01", "2022-12-31"),
      harvest({
        b_id_harvesting_source: "h1",
        b_lu_id_source: "lu1",
        b_lu_harvest_date: "2022-06-01",
      }),
      grass("lu2", "2023-01-01", "2023-12-31"),
      harvest({
        b_id_harvesting_source: "h2",
        b_lu_id_source: "lu2",
        b_lu_harvest_date: "2023-06-01",
      }),
      grass("lu3", "2024-01-01", null),
    ]

    expect(mergeImportedCultivations(steps, catalogue)).toEqual([
      steps[0],
      {
        ...steps[1],
        status: "corrected",
        warnings: ["cultivations_merged"],
        arguments: { ...steps[1].arguments, b_lu_start: "2022-01-01", b_lu_end: null },
      },
      steps[2],
      { ...steps[4], arguments: { ...steps[4].arguments, b_lu_id_source: "lu1" } },
    ])
  })

  it("should merge across the winter when no other crop starts in between", () => {
    const steps = [
      grass("lu1", "2022-03-01", "2022-10-31"),
      grass("lu2", "2023-03-01", "2023-10-31"),
    ]

    const [merged, ...rest] = mergeImportedCultivations(steps, catalogue)
    expect(rest).toEqual([])
    expect(merged.arguments).toMatchObject({ b_lu_start: "2022-03-01", b_lu_end: "2023-10-31" })
  })

  it("should merge a cultivation without end date with the next one, also a crop that is never harvested", () => {
    const steps = [
      cultivation({
        b_lu_id_source: "lu1",
        b_lu_catalogue: "nl_none",
        b_lu_start: "2022-01-01",
        b_lu_end: null,
      }),
      cultivation({
        b_lu_id_source: "lu2",
        b_lu_catalogue: "nl_none",
        b_lu_start: "2024-05-01",
        b_lu_end: "2024-12-31",
      }),
    ]

    expect(mergeImportedCultivations(steps, catalogue)).toEqual([
      {
        ...steps[0],
        status: "corrected",
        warnings: ["cultivations_merged"],
        arguments: { ...steps[0].arguments, b_lu_end: "2024-12-31" },
      },
    ])
  })

  it("should keep the place of the first step when a later step starts earlier", () => {
    // As the generated grass of the mowings, which comes after the legacy cultivations
    const steps = [
      grass("lu2", "2023-01-01", "2023-12-31"),
      grass("lu1", "2022-01-01", "2022-12-31"),
    ]

    expect(mergeImportedCultivations(steps, catalogue)).toEqual([
      {
        ...steps[0],
        status: "corrected",
        warnings: ["cultivations_merged"],
        arguments: { ...steps[1].arguments, b_lu_id_source: "lu2", b_lu_end: "2023-12-31" },
      },
    ])
  })

  it("should not merge when another crop starts between them or a year is skipped", () => {
    const steps = [
      grass("lu1", "2022-03-01", "2022-10-31"),
      cultivation({
        b_lu_id_source: "lu2",
        b_lu_catalogue: "nl_once",
        b_lu_start: "2022-11-01",
        b_lu_end: "2023-02-01",
      }),
      grass("lu3", "2023-03-01", "2023-10-31"),
      grass("lu4", "2025-03-01", "2025-10-31"),
    ]

    expect(mergeImportedCultivations(steps, catalogue)).toEqual(steps)
  })

  it("should not merge the same crop on other fields or of another code", () => {
    const steps = [
      grass("lu1", "2022-01-01", "2022-12-31"),
      grass("lu2", "2023-01-01", "2023-12-31", "field2"),
      cultivation({
        b_lu_id_source: "lu3",
        b_lu_catalogue: "nl_none",
        b_lu_start: "2023-01-01",
        b_lu_end: null,
      }),
    ]

    expect(mergeImportedCultivations(steps, catalogue)).toEqual(steps)
  })

  it("should keep a crop that is harvested once per year, but merge its duplicates", () => {
    const once = (id: string, b_lu_start: string, b_lu_end: string) =>
      cultivation({ b_lu_id_source: id, b_lu_catalogue: "nl_once", b_lu_start, b_lu_end })
    const yearly = [
      once("lu1", "2022-01-01", "2022-12-31"),
      once("lu2", "2023-01-01", "2023-12-31"),
    ]
    expect(mergeImportedCultivations(yearly, catalogue)).toEqual(yearly)

    const duplicates = [
      once("lu1", "2022-03-01", "2022-08-01"),
      once("lu2", "2022-03-01", "2022-09-01"),
      harvest({ b_lu_id_source: "lu2", b_lu_harvest_date: "2022-09-01" }),
    ]
    expect(mergeImportedCultivations(duplicates, catalogue)).toEqual([
      {
        ...duplicates[0],
        status: "corrected",
        warnings: ["cultivations_merged"],
        arguments: { ...duplicates[0].arguments, b_lu_end: "2022-09-01" },
      },
      { ...duplicates[2], arguments: { ...duplicates[2].arguments, b_lu_id_source: "lu1" } },
    ])
  })

  it("should leave invalid, unknown and undated cultivations as they are", () => {
    const steps = [
      grass("lu1", "2022-01-01", "2022-12-31"),
      { ...grass("lu2", "2023-01-01", "2023-12-31"), status: "invalid" as const },
      cultivation({
        b_lu_id_source: "lu3",
        b_lu_catalogue: "nl_unknown",
        b_lu_start: "2023-01-01",
      }),
      grass("lu4", "2023-05-01", "2023-05-01"),
      cultivation({ b_lu_id_source: "lu5", b_lu_start: null }),
    ]

    expect(mergeImportedCultivations(steps, catalogue)).toEqual(steps)
  })

  it("should not mutate its input", () => {
    const steps = [
      grass("lu1", "2022-01-01", "2022-12-31"),
      grass("lu2", "2023-01-01", "2023-12-31"),
    ]
    const copy = structuredClone(steps)

    mergeImportedCultivations(steps, catalogue)
    expect(steps).toEqual(copy)
  })
})

describe("validateImportedCultivations", () => {
  const catalogue: ImportCatalogues["cultivations"] = [
    { b_lu_catalogue: "nl_265", b_lu_ya: [2023, 2024], b_lu_harvestable: "multiple" },
    { b_lu_catalogue: "nl_any", b_lu_ya: null, b_lu_harvestable: "multiple" },
    { b_lu_catalogue: "nl_empty", b_lu_ya: [], b_lu_harvestable: "multiple" },
  ]

  it("should keep a cultivation of a known crop in an available year", () => {
    const steps = [cultivation()]

    expect(validateImportedCultivations(steps, catalogue)).toEqual(steps)
  })

  it("should invalidate an unknown crop code", () => {
    const [result] = validateImportedCultivations(
      [cultivation({ b_lu_catalogue: "nl_0" })],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["unknown_cultivation"])
  })

  it("should invalidate a cultivation without crop code", () => {
    const [result] = validateImportedCultivations(
      [cultivation({ b_lu_catalogue: null })],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["unknown_cultivation"])
  })

  it("should invalidate a cultivation in a year the crop is not available", () => {
    const [result] = validateImportedCultivations(
      [cultivation({ b_lu_start: "2025-03-01", b_lu_end: "2025-09-01" })],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["cultivation_not_valid_in_year"])
  })

  it("should require every year of a multi-year cultivation to be available", () => {
    const [ok, bad] = validateImportedCultivations(
      [
        cultivation({ b_lu_start: "2023-10-01", b_lu_end: "2024-05-01" }),
        cultivation({ b_lu_start: "2024-10-01", b_lu_end: "2025-05-01" }),
      ],
      catalogue,
    )

    expect(ok.status).toBe("valid")
    expect(bad.warnings).toEqual(["cultivation_not_valid_in_year"])
  })

  it("should use the start year of a cultivation without end date", () => {
    const [available, unavailable] = validateImportedCultivations(
      [
        cultivation({ b_lu_start: "2024-03-01", b_lu_end: null }),
        cultivation({ b_lu_start: "2022-03-01", b_lu_end: null }),
      ],
      catalogue,
    )

    expect(available.status).toBe("valid")
    expect(unavailable.status).toBe("invalid")
  })

  it("should accept any year when the catalogue entry has no or an empty list of years", () => {
    const steps = [
      cultivation({ b_lu_catalogue: "nl_any", b_lu_start: "1999-01-01", b_lu_end: null }),
      cultivation({ b_lu_catalogue: "nl_empty", b_lu_start: "1999-01-01", b_lu_end: null }),
    ]

    expect(validateImportedCultivations(steps, catalogue)).toEqual(steps)
  })

  it.each([
    ["before", "2024-03-01"],
    ["on", "2024-09-01"],
  ])("should invalidate an end date %s the start date", (_when, b_lu_end) => {
    const [result] = validateImportedCultivations(
      [cultivation({ b_lu_start: "2024-09-01", b_lu_end })],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["invalid_end_date"])
  })

  it("should check the years of a very long cultivation against an explicit list", () => {
    const [result] = validateImportedCultivations(
      [cultivation({ b_lu_start: "1800-03-01", b_lu_end: "2024-09-01" })],
      catalogue,
    )

    expect(result.warnings).toEqual(["cultivation_not_valid_in_year"])
  })

  it("should accept a very long cultivation of an entry without a list of years", () => {
    const steps = [
      cultivation({ b_lu_catalogue: "nl_any", b_lu_start: "1800-03-01", b_lu_end: "2024-09-01" }),
    ]

    expect(validateImportedCultivations(steps, catalogue)).toEqual(steps)
  })

  it("should not mix up other steps", () => {
    const steps = [farm(), field(), application()]

    expect(validateImportedCultivations(steps, [])).toEqual(steps)
  })
})

describe("validateImportedHarvests", () => {
  const catalogue: ImportCatalogues["cultivations"] = [
    { b_lu_catalogue: "nl_once", b_lu_ya: null, b_lu_harvestable: "once" },
    { b_lu_catalogue: "nl_multiple", b_lu_ya: null, b_lu_harvestable: "multiple" },
  ]
  const once = (args: Partial<StepOf<"addCultivation">["arguments"]> = {}) =>
    cultivation({ b_lu_catalogue: "nl_once", ...args })
  const endOf = (s: ImportFarmStep) => (s as StepOf<"addCultivation">).arguments.b_lu_end
  const august = { b_lu_harvest_date: "2024-08-15" }

  it("should keep a once-harvested cultivation that ends on the date of its harvest", () => {
    const steps = [farm(), field(), once(), harvest()]

    expect(validateImportedHarvests(steps, catalogue)).toEqual(steps)
  })

  it("should correct the end date to a harvest on another date", () => {
    const steps = [once(), harvest(august)]

    const result = validateImportedHarvests(steps, catalogue)

    expect(endOf(result[0])).toBe("2024-08-15")
    expect(result[0].status).toBe("corrected")
    expect(result[0].warnings).toEqual(["cultivation_ended_by_harvest"])
    expect(result[1]).toEqual(steps[1])
  })

  it("should set the end date of a once-harvested cultivation without end date", () => {
    const [result] = validateImportedHarvests([once({ b_lu_end: null }), harvest()], catalogue)

    expect(endOf(result)).toBe("2024-09-01")
    expect(result.warnings).toEqual(["cultivation_ended_by_harvest"])
  })

  it("should keep the end date of a cultivation that is harvested multiple times", () => {
    const steps = [cultivation({ b_lu_catalogue: "nl_multiple" }), harvest(august)]

    expect(validateImportedHarvests(steps, catalogue)).toEqual(steps)
  })

  it("should keep the end date of a once-harvested cultivation without harvest step", () => {
    const steps = [once(), harvest({ ...august, b_lu_id_source: "lu2" })]

    expect(validateImportedHarvests(steps, catalogue)).toEqual(steps)
  })

  it("should keep the end date when the harvest will not be imported", () => {
    const steps = [
      once(),
      harvest({ b_lu_harvest_date: null }),
      { ...harvest(august), status: "invalid" as const, warnings: ["invalid_harvest_date"] },
    ]

    expect(validateImportedHarvests(steps, catalogue)).toEqual(steps)
  })

  it("should keep the end date when the harvest comes before the cultivation", () => {
    const steps = [harvest(august), once()]

    expect(validateImportedHarvests(steps, catalogue)).toEqual(steps)
  })

  it("should leave cultivations with an unknown catalogue code as they are", () => {
    const steps = [cultivation({ b_lu_catalogue: "nl_0" }), harvest(august)]

    expect(validateImportedHarvests(steps, catalogue)).toEqual(steps)
  })

  it("should match a harvest to its own cultivation", () => {
    const result = validateImportedHarvests(
      [once(), once({ b_lu_id_source: "lu2" }), harvest({ ...august, b_lu_id_source: "lu2" })],
      catalogue,
    )

    expect(endOf(result[0])).toBe("2024-09-01")
    expect(endOf(result[1])).toBe("2024-08-15")
  })

  it("should not change the steps it is given when it corrects an end date", () => {
    const steps = [once(), harvest(august)]
    const copy = structuredClone(steps)

    const result = validateImportedHarvests(steps, catalogue)

    expect(endOf(result[0])).toBe("2024-08-15")
    expect(steps).toEqual(copy)
    expect(endOf(steps[0])).toBe("2024-09-01")
  })

  it("should invalidate a harvest before the start of its cultivation and keep the end date", () => {
    const steps = [once(), harvest({ b_lu_harvest_date: "2024-02-01" })]

    const result = validateImportedHarvests(steps, catalogue)

    expect(result[0]).toEqual(steps[0])
    expect(result[1].status).toBe("invalid")
    expect(result[1].warnings).toEqual(["invalid_harvest_date"])
  })

  it("should invalidate an early harvest of a cultivation harvested multiple times", () => {
    const [, result] = validateImportedHarvests(
      [
        cultivation({ b_lu_catalogue: "nl_multiple" }),
        harvest({ b_lu_harvest_date: "2024-02-01" }),
      ],
      catalogue,
    )

    expect(result.warnings).toEqual(["invalid_harvest_date"])
  })

  it("should end the cultivation on the last harvest that is not too early", () => {
    const [result] = validateImportedHarvests(
      [
        once(),
        harvest(august),
        harvest({ b_id_harvesting_source: "h2", b_lu_harvest_date: "2024-01-01" }),
      ],
      catalogue,
    )

    expect(endOf(result)).toBe("2024-08-15")
  })

  it("should end the cultivation on the date of its last harvest step, not its latest date", () => {
    const [result] = validateImportedHarvests(
      [once(), harvest({ b_id_harvesting_source: "h2" }), harvest(august)],
      catalogue,
    )

    expect(endOf(result)).toBe("2024-08-15")
    expect(result.status).toBe("corrected")
  })
})

describe("validateImportedFertilizerApplications", () => {
  const catalogue: ImportCatalogues["fertilizers"] = [
    { p_id_catalogue: "fert_a" },
    { p_id_catalogue: "fert_b" },
  ]

  it("should keep an application of a known fertilizer", () => {
    const steps = [
      application({ p_id_catalogue: "fert_a", p_app_amount: 50 }),
      application({ p_id_catalogue: "fert_b", p_app_amount: 30 }),
    ]

    expect(validateImportedFertilizerApplications(steps, catalogue)).toEqual(steps)
  })

  it("should accept exactly 100000 kg/ha", () => {
    const steps = [application({ p_id_catalogue: "fert_a", p_app_amount: 100000 })]

    expect(validateImportedFertilizerApplications(steps, catalogue)).toEqual(steps)
  })

  it("should invalidate an unknown fertilizer", () => {
    const [result] = validateImportedFertilizerApplications(
      [application({ p_id_catalogue: "nope" })],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["unknown_fertilizer"])
  })

  it("should invalidate an application without a fertilizer", () => {
    const [result] = validateImportedFertilizerApplications(
      [application({ p_id_catalogue: null })],
      catalogue,
    )

    expect(result.warnings).toEqual(["unknown_fertilizer"])
  })

  it.each([[0], [-5], [null], [Number.NaN], [Number.POSITIVE_INFINITY]])(
    "should invalidate the amount %s",
    (amount) => {
      const [result] = validateImportedFertilizerApplications(
        [application({ p_id_catalogue: "fert_a", p_app_amount: amount })],
        catalogue,
      )

      expect(result.status).toBe("invalid")
      expect(result.warnings).toEqual(["invalid_amount"])
    },
  )

  it.each([100000.001, 100001, 250000])("should cap the amount %s at 100000 kg/ha", (amount) => {
    const [result] = validateImportedFertilizerApplications(
      [application({ p_id_catalogue: "fert_a", p_app_amount: amount })],
      catalogue,
    )

    expect(result.status).toBe("corrected")
    expect(result.warnings).toEqual(["amount_too_high"])
    expect((result as StepOf<"addFertilizerApplicationInKgHa">).arguments.p_app_amount).toBe(
      P_APP_AMOUNT_MAX,
    )
  })

  it("should be idempotent for a corrected amount", () => {
    const once = validateImportedFertilizerApplications(
      [application({ p_id_catalogue: "fert_a", p_app_amount: 123456.789 })],
      catalogue,
    )

    expect(once[0].status).toBe("corrected")

    const twice = validateImportedFertilizerApplications(once, catalogue)

    expect(twice).toEqual(once)
  })

  it("should not turn an invalid step back into a corrected step", () => {
    const [result] = validateImportedFertilizerApplications(
      [
        step(
          "addFertilizerApplicationInKgHa",
          { p_id_catalogue: "fert_a", p_app_amount: 200000 },
          { status: "invalid", warnings: ["missing_date"] },
        ),
      ],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["missing_date", "amount_too_high"])
  })
})

describe("validateImportedMeasures", () => {
  const always = { m_available_start: null, m_available_end: null }
  const catalogue: ImportCatalogues["measures"] = [
    { m_id: "bln_BM1", m_conflicts: ["bln_BM2"], ...always },
    { m_id: "bln_BM2", m_conflicts: null, ...always },
    { m_id: "bln_BM3", m_conflicts: [], ...always },
    { m_id: "bln_BM4", m_conflicts: ["bln_BM1"], ...always },
    // Available from 1 July 2023 up to and including 30 June 2025.
    {
      m_id: "bln_TEST1",
      m_conflicts: null,
      m_available_start: "2023-07-01",
      m_available_end: "2025-06-30",
    },
    // Withdrawn: its availability ended before 1980.
    {
      m_id: "bln_TEST2",
      m_conflicts: null,
      m_available_start: "1970-01-01",
      m_available_end: "1970-01-02",
    },
    // Available up to and including 1 January 2024 only.
    {
      m_id: "bln_TEST3",
      m_conflicts: null,
      m_available_start: null,
      m_available_end: "2024-01-01",
    },
  ]

  it("should keep measures that do not conflict", () => {
    const steps = [measure("a", "bln_BM1"), measure("b", "bln_BM3")]

    expect(validateImportedMeasures(steps, catalogue)).toEqual(steps)
  })

  it("should invalidate an unknown measure", () => {
    const [result] = validateImportedMeasures([measure("a", "bln_BM99")], catalogue)

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["unknown_measure"])
  })

  it("should invalidate a measure without catalogue id", () => {
    const [result] = validateImportedMeasures([measure("a", null)], catalogue)

    expect(result.warnings).toEqual(["unknown_measure"])
  })

  it("should invalidate a measure without start date", () => {
    const [result] = validateImportedMeasures(
      [measure("a", "bln_BM1", "field1", { m_start: null })],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["missing_start_date"])
  })

  it("should invalidate a measure that ends before it starts", () => {
    const [result] = validateImportedMeasures(
      [measure("a", "bln_BM1", "field1", { m_start: "2024-06-01", m_end: "2024-05-31" })],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["invalid_end_date"])
  })

  it("should accept a measure that starts and ends on the same day", () => {
    const steps = [
      measure("a", "bln_BM1", "field1", { m_start: "2024-06-01", m_end: "2024-06-01" }),
    ]

    expect(validateImportedMeasures(steps, catalogue)).toEqual(steps)
  })

  it("should accept a measure without end date", () => {
    const steps = [measure("a", "bln_BM1", "field1", { m_end: null })]

    expect(validateImportedMeasures(steps, catalogue)).toEqual(steps)
  })

  it("should not treat conflicting measures in different years as a conflict", () => {
    const steps = [
      measure("a", "bln_BM1", "field1", { m_start: "2023-01-01", m_end: "2023-12-31" }),
      measure("b", "bln_BM2", "field1", { m_start: "2024-01-01", m_end: "2024-12-31" }),
    ]

    expect(validateImportedMeasures(steps, catalogue)).toEqual(steps)
  })

  it("should treat conflicting measures that share one day as a conflict", () => {
    const result = validateImportedMeasures(
      [
        measure("a", "bln_BM1", "field1", { m_start: "2023-01-01", m_end: "2024-06-01" }),
        measure("b", "bln_BM2", "field1", { m_start: "2024-06-01", m_end: "2024-12-31" }),
      ],
      catalogue,
    )

    expect(result.map((s) => s.status)).toEqual(["invalid", "invalid"])
  })

  it("should read an end date on 1 January as the last day of the year before", () => {
    const steps = [
      measure("a", "bln_BM1", "field1", { m_start: "2023-01-01", m_end: "2024-01-01" }),
      measure("b", "bln_BM2", "field1", { m_start: "2024-01-01", m_end: "2024-12-31" }),
    ]

    expect(validateImportedMeasures(steps, catalogue)).toEqual(steps)
  })

  it("should invalidate a measure that starts and ends on 1 January", () => {
    const [result] = validateImportedMeasures(
      [measure("a", "bln_BM1", "field1", { m_start: "2024-01-01", m_end: "2024-01-01" })],
      catalogue,
    )

    expect(result.warnings).toEqual(["invalid_end_date"])
  })

  it("should treat a measure without end date as applied until the end of time", () => {
    const result = validateImportedMeasures(
      [
        measure("a", "bln_BM1", "field1", { m_start: "2020-01-01", m_end: null }),
        measure("b", "bln_BM2", "field1", { m_start: "2030-01-01", m_end: "2030-12-31" }),
      ],
      catalogue,
    )

    expect(result.map((s) => s.warnings)).toEqual([
      ["conflicting_measure"],
      ["conflicting_measure"],
    ])
  })

  it("should mark both measures invalid when one lists the other as conflicting", () => {
    // BM1 lists BM2, BM2 does not list BM1: the conflict is symmetric.
    const result = validateImportedMeasures(
      [measure("a", "bln_BM1"), measure("b", "bln_BM2")],
      catalogue,
    )

    expect(result.map((s) => s.status)).toEqual(["invalid", "invalid"])
    expect(result.map((s) => s.warnings)).toEqual([
      ["conflicting_measure"],
      ["conflicting_measure"],
    ])
  })

  it("should find a conflict when only the later measure lists the earlier one", () => {
    const result = validateImportedMeasures(
      [measure("a", "bln_BM2"), measure("b", "bln_BM1")],
      catalogue,
    )

    expect(result.map((s) => s.status)).toEqual(["invalid", "invalid"])
  })

  it("should only compare measures on the same field", () => {
    const steps = [measure("a", "bln_BM1", "field1"), measure("b", "bln_BM2", "field2")]

    expect(validateImportedMeasures(steps, catalogue)).toEqual(steps)
  })

  it("should invalidate all measures of a conflict involving three measures", () => {
    const result = validateImportedMeasures(
      // BM1 conflicts with BM2 (listed by BM1) and with BM4 (listed by BM4).
      [measure("a", "bln_BM1"), measure("b", "bln_BM2"), measure("c", "bln_BM4")],
      catalogue,
    )

    expect(result.map((s) => s.status)).toEqual(["invalid", "invalid", "invalid"])
  })

  it("should not let an already invalid measure conflict", () => {
    const invalid = measure(
      "b",
      "bln_BM2",
      "field1",
      {},
      { status: "invalid", warnings: ["unknown_field"] },
    )

    const result = validateImportedMeasures([measure("a", "bln_BM1"), invalid], catalogue)

    expect(result[0].status).toBe("valid")
    expect(result[1].warnings).toEqual(["unknown_field"])
  })

  it("should invalidate the same measure twice on a field in overlapping periods", () => {
    const result = validateImportedMeasures(
      [measure("a", "bln_BM3"), measure("b", "bln_BM3")],
      catalogue,
    )

    expect(result.map((s) => s.warnings)).toEqual([
      ["conflicting_measure"],
      ["conflicting_measure"],
    ])
  })

  it("should keep a measure within its availability period", () => {
    const steps = [
      measure("a", "bln_TEST1", "field1", { m_start: "2023-07-01", m_end: "2025-06-30" }),
    ]

    expect(validateImportedMeasures(steps, catalogue)).toEqual(steps)
  })

  it.each([
    ["before", { m_start: "2022-01-01", m_end: "2023-06-30" }],
    ["after", { m_start: "2025-07-01", m_end: null }],
  ])("should invalidate a measure %s its availability period", (_label, period) => {
    const [result] = validateImportedMeasures(
      [measure("a", "bln_TEST1", "field1", period)],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["measure_not_valid_in_time_period"])
    expect(result.arguments).toEqual(measure("a", "bln_TEST1", "field1", period).arguments)
  })

  it.each([
    [
      "the start",
      { m_start: "2023-01-01", m_end: "2023-12-31" },
      { m_start: "2023-07-01", m_end: "2023-12-31" },
    ],
    [
      "the end",
      { m_start: "2025-01-01", m_end: "2025-12-31" },
      { m_start: "2025-01-01", m_end: "2025-06-30" },
    ],
    [
      "both ends",
      { m_start: "2023-01-01", m_end: "2026-01-01" },
      { m_start: "2023-07-01", m_end: "2025-06-30" },
    ],
    [
      "an open end",
      { m_start: "2024-01-01", m_end: null },
      { m_start: "2024-01-01", m_end: "2025-06-30" },
    ],
  ])("should clip %s of a measure to its availability period", (_label, period, clipped) => {
    const input = measure("a", "bln_TEST1", "field1", period)
    const [result] = validateImportedMeasures([input], catalogue)

    expect(result.status).toBe("corrected")
    expect(result.warnings).toEqual(["measure_time_period_clipped"])
    expect(result.arguments).toMatchObject(clipped)
    // The input is not mutated.
    expect(input.arguments).toMatchObject(period)
  })

  it("should not clip an end date on 1 January just after the availability period", () => {
    // Ends on 1 January 2025 is read as 31 December 2024, within the availability.
    const steps = [
      measure("a", "bln_TEST1", "field1", { m_start: "2024-01-01", m_end: "2025-01-01" }),
    ]

    expect(validateImportedMeasures(steps, catalogue)).toEqual(steps)
  })

  it("should invalidate a measure whose only available day is a 1 January it can't end on", () => {
    const [result] = validateImportedMeasures(
      [measure("a", "bln_TEST3", "field1", { m_start: "2024-01-01", m_end: "2024-06-30" })],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["measure_not_valid_in_time_period"])
  })

  it("should invalidate a withdrawn measure as unknown, whatever its period", () => {
    const result = validateImportedMeasures(
      [
        measure("a", "bln_TEST2", "field1", { m_start: "1970-01-01", m_end: "1970-01-02" }),
        measure("b", "bln_TEST2", "field2", { m_start: "2024-01-01", m_end: null }),
      ],
      catalogue,
    )

    expect(result.map((s) => s.status)).toEqual(["invalid", "invalid"])
    expect(result.map((s) => s.warnings)).toEqual([["unknown_measure"], ["unknown_measure"]])
  })

  it("should not check the availability of a measure that ends before it starts", () => {
    const [result] = validateImportedMeasures(
      [measure("a", "bln_TEST1", "field1", { m_start: "2030-06-01", m_end: "2030-05-31" })],
      catalogue,
    )

    expect(result.warnings).toEqual(["invalid_end_date"])
  })

  it("should check conflicts with the clipped period", () => {
    // Clipped to end on 30 June 2025, so it no longer overlaps the second one.
    const result = validateImportedMeasures(
      [
        measure("a", "bln_TEST1", "field1", { m_start: "2024-01-01", m_end: null }),
        measure("b", "bln_TEST1", "field1", { m_start: "2025-07-01", m_end: null }),
      ],
      catalogue,
    )

    expect(result.map((s) => s.warnings)).toEqual([
      ["measure_time_period_clipped"],
      ["measure_not_valid_in_time_period"],
    ])
  })

  it("should be idempotent for a clipped measure", () => {
    const once = validateImportedMeasures(
      [measure("a", "bln_TEST1", "field1", { m_start: "2023-01-01", m_end: null })],
      catalogue,
    )

    expect(validateImportedMeasures(once, catalogue)).toEqual(once)
  })

  it("should not turn an invalid measure back into a corrected one", () => {
    const [result] = validateImportedMeasures(
      [
        measure(
          "a",
          "bln_TEST1",
          "field1",
          { m_start: "2023-01-01", m_end: "2023-12-31" },
          { status: "invalid", warnings: ["unknown_field"] },
        ),
      ],
      catalogue,
    )

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["unknown_field", "measure_time_period_clipped"])
  })

  it("should keep the same measure on a field in periods that don't overlap", () => {
    const steps = [
      measure("a", "bln_BM3", "field1", { m_start: "2023-01-01", m_end: "2024-01-01" }),
      measure("b", "bln_BM3", "field1", { m_start: "2024-01-01", m_end: null }),
      measure("c", "bln_BM3", "field2"),
    ]

    expect(validateImportedMeasures(steps, catalogue)).toEqual(steps)
  })
})

describe("validateImportedHerds", () => {
  const catalogue: ImportCatalogues["animalCategories"] = [
    { l_id_category: "rvo_100" },
    { l_id_category: "rvo_200" },
  ]

  it("should keep herds of a known category", () => {
    const steps = [herd("rvo_100"), herd("rvo_200", "herd2")]

    expect(validateImportedHerds(steps, catalogue)).toEqual(steps)
  })

  it("should invalidate a herd of an unknown category", () => {
    const [result] = validateImportedHerds([herd("rvo_999")], catalogue)

    expect(result.status).toBe("invalid")
    expect(result.warnings).toEqual(["unknown_cattle_type"])
  })

  it("should invalidate the animal changes and grazings of that herd once the linkage is validated", () => {
    const steps = validateImportedHerds(
      [farm(), field(), herd("rvo_999"), animalsAdded(), grazing(), animalsRemoved()],
      catalogue,
    )

    const result = validateImportStepLinkage(steps)

    for (const changed of result.slice(3)) {
      expect(changed.status).toBe("invalid")
      expect(changed.warnings).toEqual(["invalid_herd"])
    }
  })
})

describe("validateImportedSoilAnalyses", () => {
  it("should keep a complete estimate", () => {
    const steps = [soil(completeEstimate)]

    expect(validateImportedSoilAnalyses(steps)).toEqual(steps)
  })

  it.each(REQUIRED_ESTIMATE_SOIL_PARAMETERS)(
    "should invalidate an estimate without %s",
    (parameter) => {
      const [result] = validateImportedSoilAnalyses([
        soil({ ...completeEstimate, [parameter]: null }),
      ])

      expect(result.status).toBe("invalid")
      expect(result.warnings).toEqual(["missing_soil_parameter"])
    },
  )

  it("should treat a missing parameter like a null one", () => {
    const [result] = validateImportedSoilAnalyses([soil({})])

    expect(result.warnings).toEqual(["missing_soil_parameter"])
  })

  it("should not require the estimate parameters of an analysis from another source", () => {
    const steps = [soil({ a_source: "other" }), soil({ a_source: "nl-rva-l648", a_p_al: 30 })]

    expect(validateImportedSoilAnalyses(steps)).toEqual(steps)
  })
})

describe("revalidateImportSteps", () => {
  // Real fdm-core on the test database. Real catalogue codes: nl_265 is harvested several times,
  // nl_2025 once (no availability years), nl_2014 once (available 2015-2026), BAAT002 is a
  // fertilizer in kg/ha, rvo_100 an animal category. The bln measures are synthetic.
  let fdm: FdmType
  let principal_id: string

  beforeAll(async () => {
    fdm = createTestFdm()
    await seedCatalogues(fdm)
    principal_id = (await createTestUser(fdm)).principal_id
    await createFarmWithFertilizers(fdm, principal_id)
  })

  const catalogueSteps = CATALOGUE_STEPS.map((name) => step(name, null as never))

  /**
   * Revalidates the steps with the catalogue steps appended, which every import must contain,
   * and returns the results of the given steps.
   */
  async function revalidate(principal_id: string, steps: ImportFarmStep[]) {
    const result = await revalidateImportSteps(fdm, principal_id, [...steps, ...catalogueSteps])
    expect(result.slice(steps.length)).toEqual(catalogueSteps)
    return result.slice(0, steps.length)
  }

  it("should make a copy of the steps array", async () => {
    const steps = [farm(), ...catalogueSteps]
    expect(await revalidateImportSteps(fdm, principal_id, steps)).not.toBe(steps)
  })

  it.each(CATALOGUE_STEPS)("should throw when %s is missing", async (missing) => {
    await expect(
      revalidateImportSteps(fdm, principal_id, [
        farm(),
        ...catalogueSteps.filter((s) => s.functionName !== missing),
      ]),
    ).rejects.toMatchObject({
      code: "invalid_backend_response",
      status: 500,
      message: `The import steps do not enable every catalogue, missing: ${missing}.`,
    })
  })

  it("should throw when a catalogue step is invalid", async () => {
    await expect(
      revalidateImportSteps(fdm, principal_id, [
        farm(),
        ...catalogueSteps.map((s, i) => (i === 0 ? { ...s, status: "invalid" as const } : s)),
      ]),
    ).rejects.toMatchObject({
      code: "invalid_backend_response",
      message: `The import steps do not enable every catalogue, missing: ${CATALOGUE_STEPS[0]}.`,
    })
  })

  it("should load the catalogues and keep a valid import as it is", async () => {
    const steps = [
      farm(),
      field(),
      cultivation(),
      harvest({ properties: { b_lu_yield: 12000, b_lu_cp: 180 } as never }),
      application({ p_id_catalogue: "BAAT002" }),
      measure("m1", TEST_MEASURES[2].m_id),
      soil(completeEstimate),
      herd(),
      grazing(),
    ]

    await expect(revalidate(principal_id, steps)).resolves.toEqual(steps)
  })

  it("should know the baat fertilizers for a principal without a farm", async () => {
    const { principal_id: other } = await createTestUser(fdm)
    const steps = [farm(), field(), application({ p_id_catalogue: "BAAT002" })]

    await expect(revalidate(other, steps)).resolves.toEqual(steps)
  })

  it("should still invalidate an unknown fertilizer for a principal without a farm", async () => {
    const { principal_id: other } = await createTestUser(fdm)

    const [, , result] = await revalidate(other, [
      farm(),
      field(),
      application({ p_id_catalogue: "nope" }),
    ])

    expect(result.warnings).toEqual(["unknown_fertilizer"])
  })

  it("should not let a measure of a field that comes later conflict", async () => {
    const steps = [
      farm(),
      measure("m1", TEST_MEASURES[0].m_id),
      field(),
      measure("m2", TEST_MEASURES[1].m_id),
    ]

    const result = await revalidate(principal_id, steps)

    expect(result[1].warnings).toEqual(["unknown_field"])
    expect(result[3]).toEqual(steps[3])
  })

  it("should invalidate the harvests of a cultivation that fails the catalogue check", async () => {
    const steps = [farm(), field(), cultivation({ b_lu_catalogue: "nl_0" }), harvest()]

    const result = await revalidate(principal_id, steps)

    expect(result[2].warnings).toEqual(["unknown_cultivation"])
    expect(result[3].status).toBe("invalid")
    expect(result[3].warnings).toEqual(["invalid_cultivation"])
  })

  it("should end a once-harvested cultivation on its harvest date before checking it", async () => {
    const steps = [
      farm(),
      field(),
      cultivation({ b_lu_catalogue: "nl_2014", b_lu_end: "2024-09-01" }),
      harvest({ b_lu_harvest_date: "2027-01-15" }),
    ]

    const result = await revalidate(principal_id, steps)

    expect((result[2] as StepOf<"addCultivation">).arguments.b_lu_end).toBe("2027-01-15")
    expect(result[2].warnings).toEqual([
      "cultivation_ended_by_harvest",
      "cultivation_not_valid_in_year",
    ])
    expect(result[3].warnings).toEqual(["invalid_cultivation"])
  })

  it("should fill in missing harvest parameters with the defaults of the catalogue", async () => {
    const steps = [
      farm(),
      field(),
      cultivation(),
      harvest({ properties: { b_lu_yield: null, b_lu_cp: 180 } as never }),
    ]

    const result = await revalidate(principal_id, steps)

    const defaults = getDefaultsForHarvestParameters(
      "nl_265",
      await getCultivationsFromCatalogues(fdm, ["brp"]),
    )
    expect(defaults).toHaveProperty("b_lu_yield", expect.any(Number))
    expect(result[3]).toEqual({
      ...steps[3],
      arguments: { ...steps[3].arguments, properties: { ...defaults, b_lu_cp: 180 } },
    })
  })

  it("should not fill in the harvest parameters of a harvest that won't be imported", async () => {
    const steps = [
      farm(),
      field(),
      cultivation({ b_lu_catalogue: "nl_0" }),
      harvest({ properties: { b_lu_yield: null } as never }),
    ]

    const result = await revalidate(principal_id, steps)

    expect((result[3] as StepOf<"addHarvest">).arguments.properties).toEqual({ b_lu_yield: null })
  })

  it("should flag measures that conflict according to the catalogue", async () => {
    const steps = [
      farm(),
      field(),
      measure("m1", TEST_MEASURES[0].m_id),
      measure("m2", TEST_MEASURES[1].m_id),
    ]

    const result = await revalidate(principal_id, steps)

    expect(result.slice(2).map((s) => s.warnings)).toEqual([
      ["conflicting_measure"],
      ["conflicting_measure"],
    ])
  })

  it("should combine the checks and keep the order of the steps", async () => {
    const steps = [
      farm(),
      field(),
      application({ p_id_catalogue: "nope" }),
      herd("rvo_999"),
      grazing(),
      soil({}),
    ]

    const result = await revalidate(principal_id, steps)

    expect(result.map((s) => s.functionName)).toEqual(steps.map((s) => s.functionName))
    expect(result.map((s) => s.status)).toEqual([
      "valid",
      "valid",
      "invalid",
      "invalid",
      "invalid",
      "invalid",
    ])
  })

  it("should wrap a failing catalogue lookup", async () => {
    // A lookup has no constraint to violate, so the database itself fails.
    const dbError = new Error("db down")
    const select = vi.spyOn(fdm, "select").mockImplementation(() => {
      throw dbError
    })

    try {
      await expect(revalidate(principal_id, [farm()])).rejects.toMatchObject({
        message: "Exception for revalidateImportSteps",
        code: "unknown_error",
      })
    } finally {
      select.mockRestore()
    }
  })
})

describe("validators: shared guarantees", () => {
  // The third entry is a step that the validator rewrites, the fourth the warning it then adds;
  // `null` for the harvest and linkage validators, whose rewrites have their own tests above.
  const validators: [
    string,
    (steps: ImportFarmStep[]) => ImportFarmStep[],
    ImportFarmStep,
    string | null,
  ][] = [
    [
      "validateImportedFarms",
      (steps) => validateImportedFarms(steps),
      farm({ b_name_farm: "farm 1" }),
      "default_name_overridden",
    ],
    [
      "validateImportedCultivations",
      (steps) =>
        validateImportedCultivations(steps, [
          { b_lu_catalogue: "nl_265", b_lu_ya: null, b_lu_harvestable: "once" },
        ]),
      cultivation({ b_lu_catalogue: "nl_0" }),
      "unknown_cultivation",
    ],
    [
      "validateImportedFertilizerApplications",
      (steps) => validateImportedFertilizerApplications(steps, [{ p_id_catalogue: "BAAT002" }]),
      application({ p_app_amount: 200000 }),
      "amount_too_high",
    ],
    [
      "validateImportedHarvests",
      (steps) =>
        validateImportedHarvests(steps, [
          { b_lu_catalogue: "nl_265", b_lu_ya: null, b_lu_harvestable: "once" },
        ]),
      cultivation(),
      null,
    ],
    [
      "validateImportedMeasures",
      (steps) => validateImportedMeasures(steps, [{ m_id: "bln_BM1", m_conflicts: null }]),
      measure("m", "bln_BM99"),
      "unknown_measure",
    ],
    [
      "validateImportedHerds",
      (steps) => validateImportedHerds(steps, [{ l_id_category: "rvo_100" }]),
      herd("rvo_999"),
      "unknown_cattle_type",
    ],
    [
      "validateImportedSoilAnalyses",
      validateImportedSoilAnalyses,
      soil({}),
      "missing_soil_parameter",
    ],
    ["validateImportStepLinkage", validateImportStepLinkage, cultivation(), null],
  ]

  it.each(validators)(
    "%s should not change the steps it is given",
    (_name, validate, bad, warning) => {
      const steps = [farm(), field(), bad]
      const copy = structuredClone(steps)

      const result = validate(steps)

      if (warning !== null) {
        expect(result[2].status).not.toBe("valid")
        expect(result[2].warnings).toEqual([warning])
      }
      expect(steps).toEqual(copy)
    },
  )

  it.each(validators)(
    "%s should keep a step that is already invalid invalid",
    (_name, validate, bad) => {
      const [result] = validate([{ ...bad, status: "invalid", warnings: ["earlier"] }])

      expect(result.status).toBe("invalid")
      expect(result.warnings[0]).toBe("earlier")
    },
  )

  it.each(validators)("%s should leave unrelated steps untouched", (_name, validate) => {
    const steps = [step("enableCultivationCatalogue", null as never), farm()]

    expect(validate(steps)).toEqual(steps)
  })
})
