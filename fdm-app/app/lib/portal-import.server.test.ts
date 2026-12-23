import type { ImportFarmStep, ImportStepResult } from "@nmi-agro/fdm-portal-import"
import { FdmType } from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@nmi-agro/fdm-calculator", () => ({
  addSoilParameterEstimatesToField: vi.fn(),
  getGeometryCentroid: vi.fn(() => [5, 52]),
  getSoilParameterEstimates: { many: vi.fn() },
}))
vi.mock("@nmi-agro/fdm-core", () => ({
  getCultivationsFromCatalogues: vi.fn(),
  getFarm: vi.fn(),
  getFields: vi.fn(),
  withCalculationCache: vi.fn((fn) => {
    const single = (_fdm: FdmType, input: any) => {
      return fn(input)
    }
    const many = (_fdm: FdmType, inputs: any) => {
      return inputs.map(fn)
    }
    single.many = many
    return single
  }),
}))
vi.mock("@nmi-agro/fdm-portal-import", () => ({
  applyBrpCultivations: vi.fn(),
  ClaimConflictError: class ClaimConflictError extends Error {},
  claimLegacyFarmOfUser: vi.fn(),
  importLegacyFarmOfUser: vi.fn(),
  lacksOnlyGrazingCount: (step: { warnings: string[] }) =>
    step.warnings.includes("missing_grazing_count"),
  lookupLegacyFarmOfUser: vi.fn(),
  revalidateImportSteps: vi.fn(),
  runImportSteps: vi.fn(),
}))
vi.mock("~/integrations/nmi.server", () => ({
  getNmiApiKey: vi.fn(),
}))
vi.mock("~/posthog.server", () => ({ default: vi.fn() }))
vi.mock("./config.server", () => ({ serverConfig: { integrations: {} } }))
vi.mock("./error", () => ({
  handleActionError: vi.fn(),
  handleLoaderError: vi.fn(),
}))

const calculator = await import("@nmi-agro/fdm-calculator")
const core = await import("@nmi-agro/fdm-core")
const service = await import("@nmi-agro/fdm-portal-import")
const nmi = await import("~/integrations/nmi.server")
const { default: PostHogClient } = await import("~/posthog.server")
const { serverConfig } = await import("./config.server")
const { handleActionError, handleLoaderError } = await import("./error")
const {
  assertPortalImportConfigured,
  autofixImportFarmSteps,
  captureLookup,
  countImportItems,
  finishPortalImport,
  getErrorCode,
  getLookupRefusal,
  getPortalImportInvitations,
  importLegacyFarmOfUser,
  IN_PROGRESS_MESSAGE,
  isPortalImportConfigured,
  lookupLegacyFarmOfUser,
  prepareImportSteps,
  runImportSteps,
  startPortalImport,
  summarizePortalImport,
  withFarmDetails,
} = await import("./portal-import.server")

/** Imported counts of the three fields and one lab soil analysis of the runImportSteps farm. */
const importedOfFarm = {
  fields: 3,
  cultivations: 0,
  harvests: 0,
  fertilizer_applications: 0,
  soil_analyses: 1,
  measures: 0,
  grazings: 0,
}

const fdm = {} as never
const principal_id = "user-1"

type Name = ImportFarmStep["functionName"]

/** Builds a step; only the arguments that the code under test reads are given. */
function step(
  functionName: Name,
  args: Record<string, unknown> = {},
  status: ImportFarmStep["status"] = "valid",
): ImportFarmStep {
  return { functionName, status, warnings: [], arguments: args } as unknown as ImportFarmStep
}

function imported(index: number, functionName: Name, resource_id?: string): ImportStepResult {
  return { index, functionName, outcome: "imported", resource_id }
}

/** Turns the PostHog portal-import flag on or off for the user. */
function setFlag(enabled: boolean | undefined) {
  vi.mocked(PostHogClient).mockReturnValue({
    isFeatureEnabled: vi.fn().mockResolvedValue(enabled),
  } as never)
}

beforeEach(() => {
  vi.resetAllMocks()
  serverConfig.integrations.portal_import = undefined
  setFlag(true)
})

describe("isPortalImportConfigured", () => {
  it("is false without a base URL and true with one", () => {
    expect(isPortalImportConfigured()).toBe(false)
    serverConfig.integrations.portal_import = { base_url: "http://localhost:8080" }
    expect(isPortalImportConfigured()).toBe(true)
  })

  it("throws a 404 when the import is not configured", () => {
    expect(() => assertPortalImportConfigured()).toThrow(
      expect.objectContaining({ init: expect.objectContaining({ status: 404 }) }),
    )
    serverConfig.integrations.portal_import = { base_url: "http://localhost:8080" }
    expect(() => assertPortalImportConfigured()).not.toThrow()
  })
})

describe("portal-import feature flag", () => {
  it("refuses lookup and import when the flag is off, but still claims an imported farm", async () => {
    setFlag(false)
    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({ result: "not_enabled" })
    expect(await importLegacyFarmOfUser(fdm, principal_id)).toMatchObject({ result: "error" })

    vi.mocked(service.runImportSteps).mockResolvedValue({
      results: [],
      b_id_farms: ["farm-1"],
    } as never)
    await runImportSteps(fdm, principal_id, [])
    expect(service.lookupLegacyFarmOfUser).not.toHaveBeenCalled()
    expect(service.importLegacyFarmOfUser).not.toHaveBeenCalled()
    expect(service.claimLegacyFarmOfUser).toHaveBeenCalledWith(fdm, principal_id, "farm-1", {
      signal: expect.any(AbortSignal),
    })
  })

  it("allows lookup and import without PostHog or when the flag is not set", async () => {
    vi.mocked(service.lookupLegacyFarmOfUser).mockResolvedValue({ result: "none" } as never)
    vi.mocked(service.importLegacyFarmOfUser).mockResolvedValue({} as never)

    setFlag(undefined)
    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({ result: "none" })
    expect(await importLegacyFarmOfUser(fdm, principal_id)).toMatchObject({ result: "success" })

    vi.mocked(PostHogClient).mockReturnValue(null)
    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({ result: "none" })
    expect(await importLegacyFarmOfUser(fdm, principal_id)).toMatchObject({ result: "success" })
  })
})

describe("lookupLegacyFarmOfUser", () => {
  it("passes on a found farm and a lookup without a farm", async () => {
    const found = { result: "found", farm: { b_name_farm: "Proefbedrijf" } }
    vi.mocked(service.lookupLegacyFarmOfUser).mockResolvedValueOnce(found as never)
    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual(found)

    vi.mocked(service.lookupLegacyFarmOfUser).mockResolvedValueOnce({ result: "none" } as never)
    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({ result: "none" })

    expect(service.lookupLegacyFarmOfUser).toHaveBeenCalledWith(fdm, principal_id, {
      signal: expect.any(AbortSignal),
    })
  })

  it("adds the FDM farm of a farm that was imported before", async () => {
    vi.mocked(service.lookupLegacyFarmOfUser).mockResolvedValue({
      result: "already_imported",
      b_id_farm: "farm-1",
    } as never)
    vi.mocked(core.getFarm).mockResolvedValue({ b_id_farm: "farm-1", b_name_farm: "A" } as never)

    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({
      result: "already_imported",
      farm: { b_id_farm: "farm-1", b_name_farm: "A" },
    })
    expect(core.getFarm).toHaveBeenCalledWith(fdm, principal_id, "farm-1")
  })

  it("returns no farm when the imported farm can't be read, such as without access", async () => {
    vi.mocked(service.lookupLegacyFarmOfUser).mockResolvedValue({
      result: "already_imported",
      b_id_farm: "farm-1",
    } as never)
    vi.mocked(core.getFarm).mockRejectedValue(new Error("Principal does not have permission"))

    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({
      result: "already_imported",
      farm: null,
    })
  })

  it("returns a Dutch message of a failed lookup and reports it", async () => {
    const error = Object.assign(new Error("Too Many Requests"), { code: "too_many_requests" })
    vi.mocked(service.lookupLegacyFarmOfUser).mockRejectedValue(error)

    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({
      result: "error",
      error: "NMI Portal is op dit moment te druk. Probeer het later opnieuw.",
    })
    expect(handleLoaderError).toHaveBeenCalledWith(error)
  })

  it("does not show the English message of an error without a known code", async () => {
    vi.mocked(service.lookupLegacyFarmOfUser).mockRejectedValue(new Error("Service unavailable"))

    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({
      result: "error",
      error: "De oorzaak is onbekend.",
    })
  })

  it("explains a timeout and an error that is not an Error", async () => {
    vi.mocked(service.lookupLegacyFarmOfUser).mockRejectedValueOnce(
      new DOMException("The operation timed out.", "TimeoutError"),
    )
    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({
      result: "error",
      error: "NMI Portal gaf niet op tijd antwoord.",
    })

    vi.mocked(service.lookupLegacyFarmOfUser).mockRejectedValueOnce("boom")
    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({
      result: "error",
      error: "De oorzaak is onbekend.",
    })
  })
})

describe("getLookupRefusal", () => {
  it("allows the import of a farm that was found", () => {
    expect(getLookupRefusal({ result: "found" } as never)).toBeUndefined()
  })

  it("refuses a farm that was already imported, one that is not found and a failed lookup", () => {
    expect(getLookupRefusal({ result: "already_imported", farm: null })).toContain(
      "één keer importeren",
    )
    expect(getLookupRefusal({ result: "none" })).toBe(
      "Er is geen bedrijf in NMI Portal gevonden bij uw e-mailadres.",
    )
    expect(
      getLookupRefusal({ result: "error", error: "NMI Portal gaf niet op tijd antwoord." }),
    ).toBe("NMI Portal gaf niet op tijd antwoord.")
  })

  it("refuses when the import is off for the user or already running", () => {
    expect(getLookupRefusal({ result: "not_enabled" })).toContain("nog niet beschikbaar")
    expect(getLookupRefusal({ result: "in_progress" })).toBe(IN_PROGRESS_MESSAGE)
  })
})

describe("running imports", () => {
  it("lets one import of a user run at a time and reports it in the lookup", async () => {
    vi.mocked(service.lookupLegacyFarmOfUser).mockResolvedValue({ result: "none" } as never)

    expect(startPortalImport(principal_id)).toBe(true)
    expect(startPortalImport(principal_id)).toBe(false)
    // Another user is not held up
    expect(startPortalImport("user-2")).toBe(true)
    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({ result: "in_progress" })
    expect(service.lookupLegacyFarmOfUser).not.toHaveBeenCalled()

    finishPortalImport(principal_id)
    finishPortalImport("user-2")
    expect(await lookupLegacyFarmOfUser(fdm, principal_id)).toEqual({ result: "none" })
    expect(startPortalImport(principal_id)).toBe(true)
    finishPortalImport(principal_id)
  })
})

describe("countImportItems and summarizePortalImport", () => {
  const exportSteps = [
    step("addFarm", { b_id_farm_source: "farm1" }),
    step("addFarm", { b_id_farm_source: "farm2" }),
    step("addField", { b_id_farm_source: "farm1", b_id_source: "f1" }),
    step("addField", { b_id_farm_source: "farm1", b_id_source: "f2" }, "invalid"),
    step("addField", { b_id_farm_source: "farm2", b_id_source: "f3" }),
    step("addCultivation", { b_id_source: "f1", b_lu_id_source: "lu1" }),
    step("addCultivation", { b_id_source: "f2", b_lu_id_source: "lu2" }),
    step("addCultivation", { b_id_source: "f3", b_lu_id_source: "lu3" }),
    step("addHarvest", { b_lu_id_source: "lu1" }),
    step("addFertilizerApplicationInKgHa", { b_id_source: "f1" }, "invalid"),
    step("addSoilAnalysis", { b_id_source: "f1", a_source: "nl-other-nmi" }),
    step("addSoilAnalysis", { b_id_source: "f1", a_source: "nl-rva-l122" }),
    step("addMeasure", { b_id_source: "f1" }),
    step("addHerd", { b_id_farm_source: "farm1", l_id_herd_source: "h1" }),
    step("addGrazing", { b_id_source: "f1", l_id_herd_source: "h1" }),
  ]

  it("counts the items per kind, without NMI soil estimates", () => {
    expect(countImportItems(exportSteps)).toEqual({
      fields: 3,
      cultivations: 3,
      harvests: 1,
      fertilizer_applications: 1,
      soil_analyses: 1,
      measures: 1,
      grazings: 1,
    })
  })

  it("counts a grazing without a herd as left out", () => {
    const steps = [
      ...exportSteps,
      step("addGrazing", { b_id_source: "f1", l_id_herd_source: null }, "invalid"),
      step("addGrazing", { b_id_source: "f3", l_id_herd_source: null }, "invalid"),
    ]
    const imported = { ...importedOfFarm, grazings: 1 }

    expect(summarizePortalImport("farm1", steps, imported).skipped.grazings).toBe(1)
  })

  it("counts as left out the items of the farm that were not imported, not those of other farms", () => {
    const imported = {
      fields: 1,
      cultivations: 1,
      harvests: 1,
      fertilizer_applications: 0,
      soil_analyses: 1,
      measures: 0,
      grazings: 0,
    }
    expect(summarizePortalImport("farm1", exportSteps, imported)).toEqual({
      imported,
      // f2 and the application were invalid; the measure and the grazing were skipped. The
      // cultivations of NMI Portal are replaced, so they never count as left out.
      skipped: {
        fields: 1,
        cultivations: 0,
        harvests: 0,
        fertilizer_applications: 1,
        soil_analyses: 0,
        measures: 1,
        grazings: 1,
      },
    })
  })
})

describe("prepareImportSteps", () => {
  const steps = [
    step("addFarm", { b_id_farm_source: "farm1" }),
    step("addFarm", { b_id_farm_source: "farm2" }),
    step("addField", { b_id_farm_source: "farm1", b_id_source: "f1", b_geometry: {} }),
    step("addField", { b_id_farm_source: "farm1", b_id_source: "f2", b_geometry: {} }),
    step("addField", { b_id_farm_source: "farm2", b_id_source: "f3", b_geometry: {} }),
  ]
  const ofFarm = [steps[0], steps[2], steps[3]]

  beforeEach(() => {
    vi.mocked(calculator.getGeometryCentroid).mockReturnValue([5, 52])
    vi.mocked(core.getCultivationsFromCatalogues).mockResolvedValue([])
    vi.mocked(service.applyBrpCultivations).mockImplementation((input) => ({
      steps: input.steps,
      conflicts: [],
    }))
    vi.mocked(service.revalidateImportSteps).mockImplementation(async (_fdm, _id, all) => all)
  })

  it("looks up the BRP crops of the chosen farm and reports a failing API once", async () => {
    vi.mocked(nmi.getNmiApiKey).mockReturnValue("key")
    vi.mocked(calculator.getSoilParameterEstimates.many).mockReturnValue([
      Promise.resolve({ cultivations: [{ year: 2024, b_lu_brp: 265 }] } as never),
      Promise.reject(new Error("API down")),
    ])
    const onProgress = vi.fn()

    const prepared = await prepareImportSteps(fdm, principal_id, "farm1", steps, 2024, {
      onProgress,
    })

    expect(prepared).toEqual({
      steps: ofFarm,
      conflicts: [],
      failedFields: 1,
      grazingsWithoutCount: { count: 0, years: [] },
    })
    expect(service.applyBrpCultivations).toHaveBeenCalledWith(
      expect.objectContaining({
        steps: ofFarm,
        crops: new Map([["f1", [{ year: 2024, b_lu_catalogue: "nl_265" }]]]),
        calendar: 2024,
      }),
    )
    expect(onProgress).toHaveBeenLastCalledWith({ phase: "crops", completed: 2, total: 2 })
    expect(handleActionError).toHaveBeenCalledTimes(1)
  })

  it("prepares the farm without crops when there is no NMI API key", async () => {
    vi.mocked(nmi.getNmiApiKey).mockReturnValue(undefined)

    const prepared = await prepareImportSteps(fdm, principal_id, "farm1", steps, 2024)

    // Both fields of the farm, so the user is told
    expect(prepared.failedFields).toBe(2)
    expect(calculator.getSoilParameterEstimates.many).not.toHaveBeenCalled()
    expect(service.applyBrpCultivations).toHaveBeenCalledWith(
      expect.objectContaining({ crops: new Map() }),
    )
  })
})

describe("importLegacyFarmOfUser", () => {
  it("wraps the export of the service", async () => {
    const exported = { stats: {}, steps: [], invitationSuggestions: [] }
    vi.mocked(service.importLegacyFarmOfUser).mockResolvedValue(exported as never)

    expect(await importLegacyFarmOfUser(fdm, principal_id)).toEqual({
      result: "success",
      data: exported,
    })
  })

  it("returns the message of a failed export and reports it", async () => {
    const error = Object.assign(new Error("Legacy farm not found."), {
      code: "legacy_farm_not_found",
    })
    vi.mocked(service.importLegacyFarmOfUser).mockRejectedValue(error)

    expect(await importLegacyFarmOfUser(fdm, principal_id)).toEqual({
      result: "error",
      error: "Er is geen bedrijf in NMI Portal gevonden bij uw e-mailadres.",
      code: "legacy_farm_not_found",
    })
    expect(handleActionError).toHaveBeenCalledWith(error)
  })
})

describe("runImportSteps", () => {
  const geometry = { type: "Polygon", coordinates: [] }

  /** A farm with three fields: one with an NMI soil analysis, one with another analysis, one without. */
  const steps = [
    step("addFarm", { b_id_farm_source: "farm1" }),
    step("addField", { b_id_source: "f1" }),
    step("addField", { b_id_source: "f2" }),
    step("addField", { b_id_source: "f3" }),
    step("addSoilAnalysis", { b_id_source: "f1", a_source: "nl-other-nmi" }),
    step("addSoilAnalysis", { b_id_source: "f2", a_source: "nl-rva-l122" }),
    step("addCultivation", { b_id_source: "f1" }, "invalid"),
  ]
  const results: ImportStepResult[] = [
    imported(0, "addFarm", "farm-1"),
    imported(1, "addField", "b1"),
    imported(2, "addField", "b2"),
    imported(3, "addField", "b3"),
    imported(4, "addSoilAnalysis", "a1"),
    imported(5, "addSoilAnalysis", "a2"),
    { index: 6, functionName: "addCultivation", outcome: "skipped", reason: "invalid" },
  ]

  function mockImport(stepResults = results) {
    vi.mocked(service.runImportSteps).mockImplementation(async (_fdm, _p, s, onProgress) => {
      const total = s.filter((x) => x.status !== "invalid").length
      for (let completed = 1; completed <= total; completed++) onProgress?.({ completed, total })
      return { b_id_farms: ["farm-1"], results: stepResults }
    })
    vi.mocked(core.getFields).mockResolvedValue([
      { b_id: "b1", b_geometry: geometry },
      { b_id: "b2", b_geometry: geometry },
      { b_id: "b3", b_geometry: geometry },
    ] as never)
    vi.mocked(calculator.addSoilParameterEstimatesToField).mockResolvedValue("a-new")
  }

  it("imports the steps and claims the farm, without estimates when there is no NMI API key", async () => {
    mockImport()
    const onProgress = vi.fn()

    expect(await runImportSteps(fdm, principal_id, steps, onProgress)).toEqual({
      result: "success",
      b_id_farm: "farm-1",
      imported: importedOfFarm,
    })

    expect(service.claimLegacyFarmOfUser).toHaveBeenCalledWith(fdm, principal_id, "farm-1", {
      signal: expect.any(AbortSignal),
    })
    expect(calculator.addSoilParameterEstimatesToField).not.toHaveBeenCalled()
    expect(onProgress).toHaveBeenCalledTimes(6)
    expect(onProgress).toHaveBeenLastCalledWith({ phase: "import", completed: 6, total: 6 })
  })

  it("adds estimates to the fields without an NMI soil analysis and reports one total", async () => {
    vi.mocked(nmi.getNmiApiKey).mockReturnValue("test-key")
    mockImport()
    const onProgress = vi.fn()

    await runImportSteps(fdm, principal_id, steps, onProgress)

    // f2 has a soil analysis of another lab, f3 none: both get estimates; f1 has an NMI analysis.
    expect(calculator.addSoilParameterEstimatesToField).toHaveBeenCalledTimes(2)
    const fieldsWithEstimates = vi
      .mocked(calculator.addSoilParameterEstimatesToField)
      .mock.calls.map((call) => call[2])
    expect(fieldsWithEstimates.sort()).toEqual(["b2", "b3"])
    expect(calculator.addSoilParameterEstimatesToField).toHaveBeenCalledWith(
      fdm,
      principal_id,
      "b3",
      geometry,
      "test-key",
    )

    expect(onProgress.mock.calls.map(([p]) => p)).toEqual([
      ...[1, 2, 3, 4, 5, 6].map((completed) => ({ phase: "import", completed, total: 8 })),
      { phase: "estimates", completed: 7, total: 8 },
      { phase: "estimates", completed: 8, total: 8 },
    ])
  })

  it("adds no estimates to fields that were skipped or have no geometry", async () => {
    vi.mocked(nmi.getNmiApiKey).mockReturnValue("test-key")
    mockImport([
      ...results.slice(0, 2),
      { index: 2, functionName: "addField", outcome: "skipped", reason: "missing_parent" },
      ...results.slice(3),
    ])
    vi.mocked(core.getFields).mockResolvedValue([
      { b_id: "b1", b_geometry: geometry },
      { b_id: "b3", b_geometry: null },
    ] as never)
    const onProgress = vi.fn()

    await runImportSteps(fdm, principal_id, steps, onProgress)

    expect(calculator.addSoilParameterEstimatesToField).not.toHaveBeenCalled()
    // The field without geometry still counts, so the progress reaches its total.
    expect(onProgress).toHaveBeenLastCalledWith({ phase: "estimates", completed: 7, total: 7 })
  })

  it("keeps the import when an estimate fails, and still adds the other estimates", async () => {
    vi.mocked(nmi.getNmiApiKey).mockReturnValue("test-key")
    mockImport()
    const error = new Error("NMI API unavailable")
    vi.mocked(calculator.addSoilParameterEstimatesToField)
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce("a-new")

    expect(await runImportSteps(fdm, principal_id, steps)).toEqual({
      result: "success",
      b_id_farm: "farm-1",
      imported: importedOfFarm,
    })
    expect(calculator.addSoilParameterEstimatesToField).toHaveBeenCalledTimes(2)
    expect(handleActionError).toHaveBeenCalledWith(error)
  })

  it("keeps the committed import when the fields for the estimates can't be read", async () => {
    vi.mocked(nmi.getNmiApiKey).mockReturnValue("test-key")
    mockImport()
    const error = new Error("db down")
    vi.mocked(core.getFields).mockRejectedValue(error)

    expect(await runImportSteps(fdm, principal_id, steps)).toEqual({
      result: "success",
      b_id_farm: "farm-1",
      imported: importedOfFarm,
    })
    expect(calculator.addSoilParameterEstimatesToField).not.toHaveBeenCalled()
    expect(handleActionError).toHaveBeenCalledWith(error)
  })

  it("adds the estimates in batches of 50 fields", async () => {
    vi.mocked(nmi.getNmiApiKey).mockReturnValue("test-key")
    const fieldCount = 120
    const manySteps = [
      step("addFarm", { b_id_farm_source: "farm1" }),
      ...Array.from({ length: fieldCount }, (_, i) => step("addField", { b_id_source: `f${i}` })),
    ]
    const manyResults = [
      imported(0, "addFarm", "farm-1"),
      ...Array.from({ length: fieldCount }, (_, i) => imported(i + 1, "addField", `b${i}`)),
    ]
    mockImport(manyResults)
    vi.mocked(core.getFields).mockResolvedValue(
      Array.from({ length: fieldCount }, (_, i) => ({
        b_id: `b${i}`,
        b_geometry: geometry,
      })) as never,
    )

    let running = 0
    let maxRunning = 0
    vi.mocked(calculator.addSoilParameterEstimatesToField).mockImplementation(async () => {
      running++
      maxRunning = Math.max(maxRunning, running)
      await new Promise((resolve) => setTimeout(resolve, 0))
      running--
      return "a-new"
    })

    await runImportSteps(fdm, principal_id, manySteps)

    expect(calculator.addSoilParameterEstimatesToField).toHaveBeenCalledTimes(fieldCount)
    expect(maxRunning).toBe(50)
  })

  it("ignores a claim conflict, which a duplicate import expects", async () => {
    mockImport()
    vi.mocked(service.claimLegacyFarmOfUser).mockRejectedValue(new service.ClaimConflictError())

    expect(await runImportSteps(fdm, principal_id, steps)).toMatchObject({ result: "success" })
    expect(handleActionError).not.toHaveBeenCalled()
  })

  it("reports a failed claim but keeps the committed import", async () => {
    mockImport()
    const error = new Error("Legacy service unavailable")
    vi.mocked(service.claimLegacyFarmOfUser).mockRejectedValue(error)

    expect(await runImportSteps(fdm, principal_id, steps)).toMatchObject({ result: "success" })
    expect(handleActionError).toHaveBeenCalledWith(error)
  })

  it("returns the error of a failed import without claiming the farm", async () => {
    vi.mocked(service.runImportSteps).mockRejectedValue(new Error("Step 3 failed"))

    expect(await runImportSteps(fdm, principal_id, steps)).toEqual({
      result: "error",
      error: "De oorzaak is onbekend.",
      code: "unknown",
    })
    expect(service.claimLegacyFarmOfUser).not.toHaveBeenCalled()
  })
})

describe("autofixImportFarmSteps", () => {
  const catalogueSteps = [
    step("enableFertilizerCatalogue"),
    step("enableCultivationCatalogue"),
    step("enableMeasureCatalogue"),
    step("enableAnimalCategoryCatalogue"),
  ]

  /** The functionName and the main id of each step, to compare results easily. */
  function summary(steps: ImportFarmStep[]) {
    return steps.map((s) => {
      const a = (s.arguments ?? {}) as Record<string, string | undefined>
      return `${s.functionName}:${a.b_lu_id_source ?? a.l_id_herd_source ?? a.b_id_source ?? a.b_id_farm_source ?? ""}`
    })
  }

  it("keeps a farm that was corrected, for example because its default name was replaced", () => {
    const result = autofixImportFarmSteps("farm1", [
      step("addFarm", { b_id_farm_source: "farm1", b_name_farm: "Mijn Bedrijf" }, "corrected"),
      step("addField", { b_id_farm_source: "farm1", b_id_source: "f1" }),
    ])
    expect(summary(result)).toEqual(["addFarm:farm1", "addField:f1"])
  })

  it("keeps the chosen farm only, without the fields, herds and derogations of another farm", () => {
    const result = autofixImportFarmSteps("farm1", [
      step("addFarm", { b_id_farm_source: "farm1" }),
      step("addFarm", { b_id_farm_source: "farm2" }),
      step("addField", { b_id_farm_source: "farm1", b_id_source: "f1" }),
      step("addField", { b_id_farm_source: "farm2", b_id_source: "f2" }),
      step("addCultivation", { b_id_source: "f2", b_lu_id_source: "lu2" }),
      step("addDerogation", { b_id_farm_source: "farm2" }),
      step("addHerd", { b_id_farm_source: "farm2", l_id_herd_source: "h2" }),
      step("addAnimalsToHerd", { l_id_herd_source: "h2" }),
      step("addGrazing", { b_id_source: "f1", l_id_herd_source: "h2" }),
    ])
    expect(summary(result)).toEqual(["addFarm:farm1", "addField:f1"])
  })

  it("drops invalid steps and the steps of an invalid field", () => {
    const result = autofixImportFarmSteps("farm1", [
      step("addFarm", { b_id_farm_source: "farm1" }, "invalid"),
      step("addField", { b_id_farm_source: "farm1", b_id_source: "f1" }, "invalid"),
      step("addSoilAnalysis", { b_id_source: "f1" }),
    ])
    expect(result).toEqual([])
  })

  it("keeps the valid catalogue steps", () => {
    const result = autofixImportFarmSteps("farm1", [
      ...catalogueSteps,
      step("enableMeasureCatalogue", {}, "invalid"),
    ])
    expect(result).toEqual(catalogueSteps)
  })

  it("drops the steps of a field that was not exported", () => {
    const result = autofixImportFarmSteps("farm1", [
      step("addFarm", { b_id_farm_source: "farm1" }),
      step("addField", { b_id_farm_source: "farm1", b_id_source: "f1" }),
      step("addCultivation", { b_id_source: "f1", b_lu_id_source: "lu1" }),
      step("addCultivation", { b_id_source: "unknown", b_lu_id_source: "lu2" }),
      step("addFertilizerApplicationInKgHa", { b_id_source: "f1" }),
      step("addFertilizerApplicationInKgHa", { b_id_source: "unknown" }),
      step("addMeasure", { b_id_source: "unknown" }),
      step("addSoilAnalysis", { b_id_source: "f1" }),
      step("addSoilAnalysis", { b_id_source: null }),
    ])
    expect(summary(result)).toEqual([
      "addFarm:farm1",
      "addField:f1",
      "addCultivation:lu1",
      "addFertilizerApplicationInKgHa:f1",
      "addSoilAnalysis:f1",
    ])
  })

  it("drops harvests of a cultivation that was dropped or invalid", () => {
    const result = autofixImportFarmSteps("farm1", [
      step("addField", { b_id_farm_source: "farm1", b_id_source: "f1" }),
      step("addCultivation", { b_id_source: "f1", b_lu_id_source: "lu1" }),
      step("addCultivation", { b_id_source: "f1", b_lu_id_source: "lu2" }, "invalid"),
      step("addHarvest", { b_lu_id_source: "lu1" }),
      step("addHarvest", { b_lu_id_source: "lu2" }),
      step("addHarvest", { b_lu_id_source: "lu1" }, "invalid"),
    ])
    expect(summary(result)).toEqual(["addField:f1", "addCultivation:lu1", "addHarvest:lu1"])
  })

  it("keeps the herds and derogations of the farm and the grazings of its herds and fields", () => {
    const result = autofixImportFarmSteps("farm1", [
      step("addField", { b_id_farm_source: "farm1", b_id_source: "f1" }),
      step("addDerogation", { b_id_farm_source: "farm1" }),
      step("addDerogation", { b_id_farm_source: "farm1" }, "invalid"),
      step("addHerd", { b_id_farm_source: "farm1", l_id_herd_source: "h1" }),
      step("addHerd", { b_id_farm_source: "farm1", l_id_herd_source: "h2" }, "invalid"),
      step("addAnimalsToHerd", { l_id_herd_source: "h1" }),
      step("addAnimalsToHerd", { l_id_herd_source: "h2" }),
      step("addGrazing", { b_id_source: "f1", l_id_herd_source: "h1" }),
      step("addGrazing", { b_id_source: "f1", l_id_herd_source: "h2" }),
      step("addGrazing", { b_id_source: "unknown", l_id_herd_source: "h1" }),
      step("addGrazing", { b_id_source: "f1", l_id_herd_source: "h1" }, "invalid"),
      step("removeAnimalsFromHerd", { l_id_herd_source: "h1" }),
      step("removeAnimalsFromHerd", { l_id_herd_source: "h2" }),
      step("removeAnimalsFromHerd", { l_id_herd_source: "h1" }, "invalid"),
    ])
    expect(summary(result)).toEqual([
      "addField:f1",
      "addDerogation:farm1",
      "addHerd:h1",
      "addAnimalsToHerd:h1",
      "addGrazing:h1",
      "removeAnimalsFromHerd:h1",
    ])
  })

  it("keeps a grazing and an animal change only after its herd", () => {
    const result = autofixImportFarmSteps("farm1", [
      step("addField", { b_id_farm_source: "farm1", b_id_source: "f1" }),
      step("addAnimalsToHerd", { l_id_herd_source: "h1" }),
      step("addGrazing", { b_id_source: "f1", l_id_herd_source: "h1" }),
      step("addHerd", { b_id_farm_source: "farm1", l_id_herd_source: "h1" }),
    ])
    expect(summary(result)).toEqual(["addField:f1", "addHerd:h1"])
  })
})

describe("withFarmDetails", () => {
  const portalFarm = (source: string) =>
    step("addFarm", {
      b_id_farm_source: source,
      b_name_farm: "Naam uit het portaal",
      b_businessid_farm: "87654321",
      b_address_farm: "Portaalweg 1",
      b_postalcode_farm: "9999ZZ",
    })
  const details = {
    b_name_farm: "Proefbedrijf",
    b_businessid_farm: "12345678",
    b_address_farm: null,
    b_postalcode_farm: null,
  }

  it("replaces the farm details of the farm with those the user confirmed", () => {
    const steps = [portalFarm("farm1"), step("addField", { b_id_farm_source: "farm1" })]

    const result = withFarmDetails(steps, "farm1", details)

    expect(result[0].arguments).toEqual({ b_id_farm_source: "farm1", ...details })
    expect(result[1]).toBe(steps[1])
    // The input is not changed
    expect(steps[0].arguments).toMatchObject({ b_name_farm: "Naam uit het portaal" })
  })

  it("leaves another farm as it is", () => {
    const other = portalFarm("farm2")
    expect(withFarmDetails([other], "farm1", details)).toEqual([other])
  })
})

describe("getPortalImportInvitations", () => {
  it("returns each user once by email, without organizations or the user themselves", () => {
    expect(
      getPortalImportInvitations(
        [
          { type: "user", lookup: " Adviseur@Example.com ", role: "advisor" },
          { type: "user", lookup: "adviseur@example.com", role: "owner" },
          { type: "organization", lookup: "adviesbureau", role: "advisor" },
          { type: "user", lookup: "boer@example.com", role: "advisor" },
          { type: "user", lookup: "geen e-mailadres", role: "advisor" },
          { type: "user", lookup: "onderzoeker@example.com", role: "researcher" },
          { type: "user", lookup: "mede-eigenaar@example.com", role: "owner" },
        ],
        "Boer@example.com",
      ),
    ).toEqual([
      { email: "adviseur@example.com", role: "advisor" },
      { email: "onderzoeker@example.com", role: "researcher" },
      // An owner in NMI Portal is invited as advisor unless the user chooses otherwise
      { email: "mede-eigenaar@example.com", role: "advisor" },
    ])
  })
})

describe("getErrorCode", () => {
  it("gives the code of an error, a timeout or unknown", () => {
    expect(getErrorCode(Object.assign(new Error("x"), { code: "claim_conflict" }))).toBe(
      "claim_conflict",
    )
    expect(
      getErrorCode(new Error("wrapped", { cause: new DOMException("t", "TimeoutError") })),
    ).toBe("timeout")
    expect(getErrorCode(new Error("no code"))).toBe("unknown")
    // A code that is not a plain identifier could carry data
    expect(getErrorCode(Object.assign(new Error("x"), { code: "user@example.com" }))).toBe(
      "unknown",
    )
  })
})

describe("captureLookup", () => {
  it("sends the result and the counts of a found farm, without its name", () => {
    const capture = vi.fn()
    vi.mocked(PostHogClient).mockReturnValue({ capture } as never)

    captureLookup(principal_id, "page", {
      result: "found",
      farm: {
        b_name_farm: "Proefbedrijf",
        b_years_farm: [2023, 2024],
        counts: {
          fields: 3,
          cultivations: 4,
          measures: 1,
          fertilizer_applications: 5,
          advisors: 2,
        },
      },
    })
    captureLookup(principal_id, "offer", { result: "none" })

    expect(capture).toHaveBeenNthCalledWith(1, {
      distinctId: principal_id,
      event: "portal_import_lookup",
      properties: {
        source: "page",
        result: "found",
        years: 2,
        fields: 3,
        cultivations: 4,
        fertilizer_applications: 5,
        measures: 1,
        advisors: 2,
      },
    })
    expect(capture).toHaveBeenNthCalledWith(2, {
      distinctId: principal_id,
      event: "portal_import_lookup",
      properties: { source: "offer", result: "none" },
    })
  })
})
