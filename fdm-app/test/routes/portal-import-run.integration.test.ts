/**
 * The NMI Portal import route (`api.portal-import.run`) streams the progress of an import as
 * NDJSON; the lookup route (`api.portal-import.lookup`) tells the pages whether to offer it. These tests run the real import steps against the database; only the legacy portal is
 * replaced: the export returns synthetic steps, and the claim of the imported farm is recorded.
 * The route of the advised farmers (`api.portal-import.advised-farmers`), with which advisors invite
 * their farmers, is tested here too, because it uses the same mock. Only this file imports the portal import
 * modules, so the mock applies to it even when the files share a worker (`isolate: false`).
 */
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router"
import { getCultivationsForFarm, getFarm, getFarms, getFields } from "@nmi-agro/fdm-core"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { PortalImportEvent } from "~/components/blocks/portal-import/run-import"
import { serverConfig } from "~/lib/config.server"
import { fdm } from "~/lib/fdm.server"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import {
  action as adviceAction,
  loader as adviceLoader,
  shouldRevalidate as adviceShouldRevalidate,
} from "~/routes/api.portal-import.advised-farmers"
import { loader as checkLoader } from "~/routes/api.portal-import.check"
import { loader as lookupLoader } from "~/routes/api.portal-import.lookup"
import { action } from "~/routes/api.portal-import.run"
import {
  nmiEstimatesBody,
  randomSquare,
  runRoute,
  type SeededUser,
  seedUserWithFarm,
  setNmiApiKey,
  TEST_ORIGIN,
} from "../helpers"
import { signInAs } from "../session"

const portal = vi.hoisted(() => ({
  lookupLegacyFarmOfUser: vi.fn(),
  importLegacyFarmOfUser: vi.fn(),
  claimLegacyFarmOfUser: vi.fn(),
  lookupAdvisedFarmersOfUser: vi.fn(),
  requestFarmerInvitationOfUser: vi.fn(),
  releaseFarmerInvitationOfUser: vi.fn(),
}))

/** The lookup result of a user with a legacy farm that was not imported yet. */
const foundFarm = {
  result: "found",
  farm: {
    b_name_farm: "Proefbedrijf Import",
    b_years_farm: [2024],
    counts: { fields: 2, cultivations: 1, measures: 0, fertilizer_applications: 0, advisors: 0 },
  },
}

const posthog = vi.hoisted(() => ({ capture: vi.fn() }))

vi.mock("~/posthog.server", () => ({
  default: () => ({ isFeatureEnabled: async () => true, capture: posthog.capture }),
}))

/** The properties of the PostHog events with this name, in order. */
function captured(event: string) {
  return posthog.capture.mock.calls
    .map(([message]) => message as { event: string; properties: Record<string, unknown> })
    .filter((message) => message.event === event)
    .map((message) => message.properties)
}

vi.mock("@nmi-agro/fdm-portal-import", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@nmi-agro/fdm-portal-import")>()
  return { ...actual, ...portal }
})

type ImportFarmStep = import("@nmi-agro/fdm-portal-import").ImportFarmStep

function step(
  functionName: ImportFarmStep["functionName"],
  args: Record<string, unknown> | null,
  status: ImportFarmStep["status"] = "valid",
): ImportFarmStep {
  return { functionName, status, warnings: [], arguments: args } as unknown as ImportFarmStep
}

const geometry = {
  type: "Polygon",
  coordinates: [
    [
      [5, 52],
      [5.001, 52],
      [5.001, 52.001],
      [5, 52],
    ],
  ],
}

function farmStep(source: string, name: string, status: ImportFarmStep["status"] = "valid") {
  return step(
    "addFarm",
    {
      b_id_farm_source: source,
      b_name_farm: name,
      b_businessid_farm: null,
      b_address_farm: null,
      b_postalcode_farm: null,
    },
    status,
  )
}

function fieldStep(farm: string, field: string, name: string) {
  return step("addField", {
    b_id_farm_source: farm,
    b_id_source: field,
    b_id_source_rvo: null,
    b_name: name,
    b_bufferstrip: false,
    b_acquiring_method: "nl_01",
    b_geometry: geometry,
    b_start: "2024-01-01T00:00:00.000+01:00",
    b_end: null,
  })
}

function cultivationStep(field: string, b_lu_catalogue: string) {
  return step("addCultivation", {
    b_lu_id_source: `lu-${field}`,
    b_id_source: field,
    b_lu_catalogue,
    b_lu_start: "2024-03-01",
    b_lu_end: "2024-09-01",
    b_lu_variety: null,
    m_cropresidue: true,
  })
}

/** The catalogue steps that every export must have, or its revalidation fails. */
const catalogueSteps = [
  step("enableCultivationCatalogue", null),
  step("enableFertilizerCatalogue", null),
  step("enableMeasureCatalogue", null),
  step("enableAnimalCategoryCatalogue", null),
]

/** An export with only a farm, which can run. */
const farmOnlySteps = [farmStep("farm1", "Proefbedrijf Import"), ...catalogueSteps]

/** An export with two farms: only the first one is imported. */
const exportSteps = [
  farmStep("farm1", "Proefbedrijf Import"),
  farmStep("farm2", "Tweede bedrijf"),
  ...catalogueSteps,
  fieldStep("farm1", "f1", "Perceel 1"),
  fieldStep("farm1", "f2", "Perceel 2"),
  fieldStep("farm2", "f3", "Perceel van het tweede bedrijf"),
  cultivationStep("f1", "nl_265"),
  cultivationStep("f3", "nl_265"),
]

/** Counts of an import summary with no items of any kind. */
const noItems = {
  fields: 0,
  cultivations: 0,
  harvests: 0,
  fertilizer_applications: 0,
  soil_analyses: 0,
  measures: 0,
  grazings: 0,
}

function exportOf(steps: ImportFarmStep[], invitationSuggestions: unknown[] = []) {
  return { stats: {}, steps, invitationSuggestions }
}

/** The farm details the user confirmed, as the review page sends them. */
const details = { b_name_farm: "Proefbedrijf Import" }

/** The calendar year of the requests: the year of the synthetic fields. */
const calendar = "2024"

function runArgs(body: unknown = { details, calendar }): ActionFunctionArgs {
  const url = new URL("/api/portal-import/run", TEST_ORIGIN)
  return {
    request: new Request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    params: {},
    context: {},
  } as unknown as ActionFunctionArgs
}

/** Runs the import route and returns its events. */
async function runImport(body?: unknown): Promise<PortalImportEvent[]> {
  const response = await action(runArgs(body))
  expect(response.headers.get("Content-Type")).toBe("application/x-ndjson")
  const text = await response.text()
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as PortalImportEvent)
}

let user: SeededUser
const configured = {
  portal_import: serverConfig.integrations.portal_import,
  nmi: serverConfig.integrations.nmi,
}

beforeAll(async () => {
  serverConfig.integrations.portal_import = { base_url: "http://localhost:8080" }
  // No soil estimates: they need the NMI API.
  setNmiApiKey(undefined)
  user = await seedUserWithFarm("portal")
})

afterAll(() => {
  serverConfig.integrations.portal_import = configured.portal_import
  serverConfig.integrations.nmi = configured.nmi
})

beforeEach(() => {
  portal.lookupLegacyFarmOfUser.mockReset()
  portal.lookupLegacyFarmOfUser.mockResolvedValue(foundFarm)
  portal.importLegacyFarmOfUser.mockReset()
  portal.claimLegacyFarmOfUser.mockReset()
  portal.claimLegacyFarmOfUser.mockResolvedValue({ claim: {}, created: true })
  portal.lookupAdvisedFarmersOfUser.mockReset()
  portal.requestFarmerInvitationOfUser.mockReset()
  portal.releaseFarmerInvitationOfUser.mockReset()
  posthog.capture.mockReset()
  signInAs(user.user)
})

async function farmIdsOfUser() {
  return (await getFarms(fdm, user.user.id)).map((farm) => farm.b_id_farm)
}

describe("NMI Portal import route", () => {
  it("imports the farm of the export, streams its progress and claims it", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(exportOf(exportSteps))
    const farmsBefore = await farmIdsOfUser()

    const events = await runImport()

    expect(events[0]).toEqual({ type: "export" })
    const last = events.at(-1)
    // The summary counts the first farm only, not the field of the second. The cultivation of the
    // export is ignored, and without an NMI API key there are no BRP crops.
    expect(last).toEqual({
      type: "done",
      b_id_farm: expect.any(String),
      summary: {
        imported: { ...noItems, fields: 2 },
        skipped: noItems,
        failedFields: 2,
      },
      invitations: [],
    })
    const b_id_farm = (last as { b_id_farm: string }).b_id_farm

    // Progress over the 7 steps of the first farm (with the 4 catalogue steps), ending at the total
    const progress = events.filter((e) => e.type === "progress")
    const importProgress = progress.filter((e) => e.phase === "import")
    expect(importProgress.length).toBeGreaterThan(0)
    expect(importProgress.at(-1)).toEqual({
      type: "progress",
      phase: "import",
      completed: 7,
      total: 7,
    })

    expect(captured("portal_import_started")).toEqual([
      { calendar, has_kvk: false, has_address: false, has_postalcode: false },
    ])
    expect(captured("portal_import_completed")).toEqual([
      expect.objectContaining({
        b_id_farm,
        calendar,
        duration_ms: expect.any(Number),
        imported_fields: 2,
        imported_cultivations: 0,
        skipped_fields: 0,
        crops_failed: 2,
        invitation_suggestions: 0,
        name_changed: false,
        $groups: { farm: b_id_farm },
      }),
    ])
    expect(captured("portal_import_failed")).toEqual([])

    // Only the first farm of the export is added, with its own fields
    const farmsAfter = await farmIdsOfUser()
    expect(farmsAfter.filter((id) => !farmsBefore.includes(id))).toEqual([b_id_farm])
    const fields = await getFields(fdm, user.user.id, b_id_farm)
    expect(fields.map((f) => f.b_name).sort()).toEqual(["Perceel 1", "Perceel 2"])

    expect(portal.lookupLegacyFarmOfUser).toHaveBeenCalledWith(fdm, user.user.id, {
      signal: expect.any(AbortSignal),
    })
    expect(portal.importLegacyFarmOfUser).toHaveBeenCalledWith(fdm, user.user.id, {
      signal: expect.any(AbortSignal),
    })
    expect(portal.claimLegacyFarmOfUser).toHaveBeenCalledWith(fdm, user.user.id, b_id_farm, {
      signal: expect.any(AbortSignal),
    })
  })

  it("gives the farm the details the user confirmed and passes the advisors on", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(
      exportOf(
        [
          step("addFarm", {
            b_id_farm_source: "farm1",
            b_name_farm: "Naam uit het portaal",
            b_businessid_farm: "87654321",
            b_address_farm: "Portaalweg 1",
            b_postalcode_farm: "9999ZZ",
          }),
          ...catalogueSteps,
        ],
        [
          { type: "user", lookup: "adviseur@example.com", role: "advisor" },
          { type: "user", lookup: user.user.email, role: "owner" },
          { type: "organization", lookup: "adviesbureau", role: "advisor" },
        ],
      ),
    )
    const confirmed = {
      b_name_farm: " Proefbedrijf Nieuw ",
      b_businessid_farm: "12345678",
      b_address_farm: "",
      b_postalcode_farm: "1234 AB",
    }

    const events = await runImport({ details: confirmed, calendar })

    const last = events.at(-1)
    expect(last).toMatchObject({
      type: "done",
      invitations: [{ email: "adviseur@example.com", role: "advisor" }],
    })
    const farm = await getFarm(fdm, user.user.id, (last as { b_id_farm: string }).b_id_farm)
    expect(farm).toMatchObject({
      b_name_farm: "Proefbedrijf Nieuw",
      b_businessid_farm: "12345678",
      b_address_farm: null,
      b_postalcode_farm: "1234 AB",
    })
    expect(captured("portal_import_completed")).toEqual([
      expect.objectContaining({
        has_kvk: true,
        has_address: false,
        name_changed: true,
        invitation_suggestions: 1,
      }),
    ])
    // No email addresses in the events
    expect(JSON.stringify(posthog.capture.mock.calls)).not.toContain("@example.com")
  })

  it("refuses invalid farm details without importing anything", async () => {
    const farmsBefore = await farmIdsOfUser()

    const events = await runImport({ details: { b_name_farm: "AB" }, calendar })

    expect(events).toEqual([
      { type: "export" },
      {
        type: "error",
        error: "De bedrijfsgegevens zijn niet geldig. Controleer ze en probeer het opnieuw.",
      },
    ])
    expect(portal.importLegacyFarmOfUser).not.toHaveBeenCalled()
    expect(await farmIdsOfUser()).toEqual(farmsBefore)
    expect(captured("portal_import_failed")).toEqual([
      { stage: "invalid_request", error_code: "invalid_request" },
    ])
  })

  it("refuses a request without a body", async () => {
    const response = await action({
      request: new Request(new URL("/api/portal-import/run", TEST_ORIGIN), { method: "POST" }),
      params: {},
      context: {},
    } as unknown as ActionFunctionArgs)

    expect(await response.text()).toContain('"type":"error"')
    expect(portal.importLegacyFarmOfUser).not.toHaveBeenCalled()
  })

  it("still finishes the import when the farm was claimed before", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(exportOf(farmOnlySteps))
    const { ClaimConflictError } = await import("@nmi-agro/fdm-portal-import")
    portal.claimLegacyFarmOfUser.mockRejectedValue(new ClaimConflictError())

    const events = await runImport()

    expect(events.at(-1)).toMatchObject({ type: "done", b_id_farm: expect.any(String) })
  })

  it("refuses a second import while the first one runs", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(exportOf(farmOnlySteps))
    // The first import waits for the export until the second request has been answered
    let releaseExport = () => {}
    portal.importLegacyFarmOfUser.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseExport = () => resolve(exportOf(farmOnlySteps))
        }),
    )

    const first = action(runArgs()).then((response) => response.text())
    await vi.waitFor(() => expect(portal.importLegacyFarmOfUser).toHaveBeenCalledTimes(1))

    const second = await runImport()
    expect(second.at(-1)).toEqual({
      type: "error",
      error: expect.stringContaining("al geïmporteerd"),
    })
    expect(portal.importLegacyFarmOfUser).toHaveBeenCalledTimes(1)

    releaseExport()
    expect(await first).toContain('"type":"done"')
    // Once finished, the user is no longer held up
    expect((await runImport()).at(-1)).toMatchObject({ type: "done" })
  })

  it("reports a failed export without importing anything", async () => {
    portal.importLegacyFarmOfUser.mockRejectedValue(
      Object.assign(new Error("Legacy farm not found."), { code: "legacy_farm_not_found" }),
    )
    const farmsBefore = await farmIdsOfUser()

    const events = await runImport()

    expect(events).toEqual([
      { type: "export" },
      { type: "error", error: "Er is geen bedrijf in NMI Portal gevonden bij uw e-mailadres." },
    ])
    expect(await farmIdsOfUser()).toEqual(farmsBefore)
    expect(captured("portal_import_failed")).toEqual([
      { stage: "export", error_code: "legacy_farm_not_found" },
    ])
  })

  it("reports an export without a valid farm", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(
      exportOf([farmStep("farm1", "Ongeldig bedrijf", "invalid"), fieldStep("farm1", "f1", "P")]),
    )

    const events = await runImport()

    expect(events).toEqual([
      { type: "export" },
      { type: "error", error: "Er is geen bedrijf gevonden om te importeren." },
    ])
    expect(portal.claimLegacyFarmOfUser).not.toHaveBeenCalled()
  })

  it("rolls the whole import back when a step fails", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(
      exportOf([
        farmStep("farm1", "Bedrijf met fout"),
        ...catalogueSteps,
        fieldStep("farm1", "f1", "Perceel 1"),
        // Validation keeps this field; fdm-core refuses it because it ends before it starts, so
        // addField fails after the farm was added.
        {
          ...fieldStep("farm1", "f2", "Perceel dat eindigt voor het begint"),
          arguments: {
            ...fieldStep("farm1", "f2", "").arguments,
            b_name: "Perceel dat eindigt voor het begint",
            b_end: "2023-06-01T00:00:00.000+02:00",
          },
        } as ImportFarmStep,
      ]),
    )
    const farmsBefore = await farmIdsOfUser()

    const events = await runImport()

    expect(portal.importLegacyFarmOfUser).toHaveBeenCalled()
    expect(events.some((e) => e.type === "progress")).toBe(true)
    expect(events.at(-1)).toEqual({ type: "error", error: expect.any(String) })
    expect(await farmIdsOfUser()).toEqual(farmsBefore)
    expect(portal.claimLegacyFarmOfUser).not.toHaveBeenCalled()
  })

  it("does not exist when the import is not configured", async () => {
    serverConfig.integrations.portal_import = undefined
    try {
      const { status } = await runRoute(() => action(runArgs()))
      expect(status).toBe(404)
    } finally {
      serverConfig.integrations.portal_import = { base_url: "http://localhost:8080" }
    }
    expect(portal.importLegacyFarmOfUser).not.toHaveBeenCalled()
  })

  it("refuses a request without a session", async () => {
    signInAs(null)

    const { status } = await runRoute(() => action(runArgs()))

    expect(status).toBe(401)
    expect(portal.importLegacyFarmOfUser).not.toHaveBeenCalled()
  })
})

describe("NMI Portal import route, main cultivations", () => {
  const NMI_ORIGIN = "https://api.nmi-agro.nl"
  const realFetch = globalThis.fetch
  /** The crop at every location in 2023; grassland in 2024. */
  let brpOf2023 = 265
  let nmiFails = false

  beforeEach(() => {
    brpOf2023 = 265
    nmiFails = false
  })

  beforeAll(() => {
    setNmiApiKey("test-key")
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      if (url.origin !== NMI_ORIGIN) return realFetch(input, init)
      if (url.pathname !== "/estimates") return new Response("Not stubbed", { status: 404 })
      if (nmiFails) return new Response("Bad request", { status: 400 })
      return Response.json(
        nmiEstimatesBody([
          { year: 2023, b_lu_brp: brpOf2023 },
          { year: 2024, b_lu_brp: 265 },
        ]),
      )
    })
  })

  afterAll(() => {
    vi.unstubAllGlobals()
    setNmiApiKey(undefined)
  })

  /** A field at a new location, so no estimate of an earlier run is cached. */
  function newField() {
    const field = fieldStep("farm1", "f1", "Perceel 1")
    return {
      ...field,
      arguments: {
        ...field.arguments,
        b_geometry: randomSquare(),
        b_start: "2023-01-01T00:00:00.000+01:00",
      },
    } as ImportFarmStep
  }

  /** An export with a field that was mown and grazed in 2023, on a grassland of NMI Portal. */
  function grassExport() {
    return exportOf([
      farmStep("farm1", "Proefbedrijf Import"),
      ...catalogueSteps,
      newField(),
      step("addCultivation", {
        b_lu_id_source: "lu1",
        b_id_source: "f1",
        b_lu_catalogue: "nl_265",
        b_lu_start: "2023-01-01",
        b_lu_end: "2023-12-31",
        b_lu_variety: null,
        m_cropresidue: false,
      }),
      step("addHarvest", {
        b_id_harvesting_source: "m1",
        b_lu_id_source: "lu1",
        b_lu_harvest_date: "2023-06-01",
        properties: {},
      }),
      step("addHerd", {
        b_id_farm_source: "farm1",
        l_id_herd_source: "h1",
        l_herd_name: "Koeien",
        l_id_category: "rvo_100",
        l_start: "2023-01-01",
      }),
      step("addGrazing", {
        l_id_grazing_source: "g1",
        l_id_herd_source: "h1",
        b_id_source: "f1",
        l_grazing_start: "2023-07-01",
        l_grazing_end: "2023-07-10",
      }),
    ])
  }

  function checkFarm(year = calendar) {
    const url = new URL(`/api/portal-import/check?calendar=${year}`, TEST_ORIGIN)
    return checkLoader({
      request: new Request(url),
      params: {},
      context: {},
    } as unknown as LoaderFunctionArgs)
  }

  async function importedCultivations(b_id_farm: string) {
    return [...(await getCultivationsForFarm(fdm, user.user.id, b_id_farm)).values()].flat()
  }

  it("takes the crops from the BRP, as one cultivation for a grassland of several years", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(
      exportOf([
        farmStep("farm1", "Proefbedrijf Import"),
        ...catalogueSteps,
        newField(),
        cultivationStep("f1", "nl_233"),
      ]),
    )

    const events = await runImport()

    const last = events.at(-1) as Extract<PortalImportEvent, { type: "done" }>
    expect(last.type).toBe("done")
    expect(last.summary).toEqual({
      imported: { ...noItems, fields: 1, cultivations: 1 },
      skipped: noItems,
      failedFields: 0,
    })
    const cultivations = await importedCultivations(last.b_id_farm)
    expect(cultivations).toEqual([
      expect.objectContaining({
        b_lu_catalogue: "nl_265",
        b_lu_start: new Date("2022-10-15"),
        b_lu_end: null,
      }),
    ])
    for (const year of ["2023", "2024"]) {
      expect(getMainCultivation(cultivations, year)?.b_lu_catalogue).toBe("nl_265")
    }
    // The crops are looked up before the steps run
    const progress = events.filter((e) => e.type === "progress")
    expect(progress[0]).toEqual({ type: "progress", phase: "crops", completed: 1, total: 1 })
    expect(captured("portal_import_completed")).toEqual([
      expect.objectContaining({ crops_failed: 0, grassland_conflicts: 0 }),
    ])
  })

  it("adds mowings and grazings to the BRP grassland", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(grassExport())

    const last = (await runImport()).at(-1)

    expect(last).toMatchObject({
      type: "done",
      summary: {
        imported: { ...noItems, fields: 1, cultivations: 1, harvests: 1, grazings: 1 },
        skipped: noItems,
      },
    })
  })

  it("leaves out mowings and grazings on a crop that is not grassland, and keeps the import", async () => {
    brpOf2023 = 259
    portal.importLegacyFarmOfUser.mockResolvedValue(grassExport())

    const last = (await runImport()).at(-1)

    expect(last).toMatchObject({
      type: "done",
      summary: {
        imported: { ...noItems, fields: 1, cultivations: 2 },
        skipped: { ...noItems, harvests: 1, grazings: 1 },
      },
    })
    expect(captured("portal_import_completed")).toEqual([
      expect.objectContaining({ grassland_conflicts: 1 }),
    ])
  })

  it("asks about grassland before the import and uses the answer", async () => {
    brpOf2023 = 259
    const exported = grassExport()
    portal.importLegacyFarmOfUser.mockResolvedValue(exported)

    const checked = await checkFarm()

    expect(checked).toEqual({
      result: "checked",
      failedFields: 0,
      grazingsWithoutCount: { count: 0, years: [] },
      conflicts: [
        {
          key: expect.any(String),
          b_name: "Perceel 1",
          year: 2023,
          b_lu_name: expect.any(String),
          mowings: 1,
          grazings: 1,
        },
      ],
    })
    // Nothing is imported or claimed yet
    expect(portal.claimLegacyFarmOfUser).not.toHaveBeenCalled()
    const key = checked.result === "checked" ? checked.conflicts[0].key : ""

    // The import exports the farm again, with other ids
    const steps = JSON.parse(
      JSON.stringify(exported.steps).replaceAll('"f1"', '"f9"'),
    ) as ImportFarmStep[]
    portal.importLegacyFarmOfUser.mockResolvedValue(exportOf(steps))
    const last = (await runImport({ details, calendar, grassland: [key] })).at(-1)

    expect(last).toMatchObject({
      type: "done",
      summary: {
        // Grassland in 2023 and 2024 is one cultivation
        imported: { ...noItems, fields: 1, cultivations: 1, harvests: 1, grazings: 1 },
        skipped: noItems,
      },
    })
    expect(captured("portal_import_completed")).toEqual([
      expect.objectContaining({ grassland_conflicts: 1, grassland_confirmed: 1 }),
    ])
  })

  it("asks for the number of animals and about the grassland of a grazing without a number", async () => {
    brpOf2023 = 259
    const exported = grassExport()
    const steps = exported.steps.map((s: ImportFarmStep): ImportFarmStep =>
      s.functionName === "addGrazing"
        ? {
            ...s,
            status: "invalid",
            warnings: ["missing_grazing_count"],
            arguments: { ...s.arguments, l_id_herd_source: null },
          }
        : s,
    )
    portal.importLegacyFarmOfUser.mockResolvedValue(exportOf(steps))

    expect(await checkFarm()).toMatchObject({
      result: "checked",
      grazingsWithoutCount: { count: 1, years: [2023] },
      conflicts: [{ year: 2023, mowings: 1, grazings: 1 }],
    })

    // Without a number, the grazing is left out and the import goes on
    const last = (await runImport({ details, calendar, grassland: [] })).at(-1)
    expect(last).toMatchObject({ type: "done", summary: { skipped: { grazings: 1 } } })
  })

  it("passes the number of animals on to the export and refuses an invalid one", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(grassExport())

    const refused = await runImport({ details, calendar, grassland: [], grazingCount: 0 })
    expect(refused.at(-1)).toMatchObject({ type: "error" })
    expect(portal.importLegacyFarmOfUser).not.toHaveBeenCalled()

    await runImport({ details, calendar, grassland: [], grazingCount: 80 })
    expect(portal.importLegacyFarmOfUser).toHaveBeenCalledWith(
      fdm,
      user.user.id,
      expect.objectContaining({ default_grazing_count: 80 }),
    )
  })

  it("has nothing to ask when the BRP has grassland, and says why a farm can't be checked", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(grassExport())
    expect(await checkFarm()).toEqual({
      result: "checked",
      conflicts: [],
      failedFields: 0,
      grazingsWithoutCount: { count: 0, years: [] },
    })
    expect(await checkFarm("1800")).toEqual({ result: "error", error: "Ongeldig jaar" })

    portal.importLegacyFarmOfUser.mockRejectedValue(new Error("synthetic failure"))
    expect(await checkFarm()).toEqual({ result: "error", error: expect.any(String) })
  })

  it("imports the farm without crops when the NMI API fails", async () => {
    nmiFails = true
    portal.importLegacyFarmOfUser.mockResolvedValue(
      exportOf([farmStep("farm1", "Proefbedrijf Import"), ...catalogueSteps, newField()]),
    )

    const last = (await runImport()).at(-1)

    expect(last).toMatchObject({
      type: "done",
      summary: { imported: { ...noItems, fields: 1 }, failedFields: 1 },
    })
    expect(captured("portal_import_completed")).toEqual([
      expect.objectContaining({ crops_failed: 1 }),
    ])
  })
})

function lookupArgs(): LoaderFunctionArgs {
  const url = new URL("/api/portal-import/lookup", TEST_ORIGIN)
  return { request: new Request(url), params: {}, context: {} } as unknown as LoaderFunctionArgs
}

describe("NMI Portal lookup route", () => {
  it("returns only the summary of a farm that can be imported", async () => {
    const lookup = await lookupLoader(lookupArgs())

    // Without the advisors or anything else of the legacy farm
    expect(lookup).toEqual({
      result: "found",
      farm: {
        b_name_farm: "Proefbedrijf Import",
        b_years_farm: [2024],
        counts: { fields: 2, cultivations: 1, fertilizer_applications: 0, measures: 0 },
      },
    })
    // Counts only, without the name of the farm
    expect(captured("portal_import_lookup")).toEqual([
      {
        source: "offer",
        result: "found",
        years: 1,
        fields: 2,
        cultivations: 1,
        fertilizer_applications: 0,
        measures: 0,
        advisors: 0,
      },
    ])
  })

  it("returns a failed lookup without its message", async () => {
    portal.lookupLegacyFarmOfUser.mockRejectedValue(new Error("legacy service down"))

    expect(await lookupLoader(lookupArgs())).toEqual({ result: "error" })
  })

  it("requires a session", async () => {
    signInAs(null)

    const { status } = await runRoute(() => lookupLoader(lookupArgs()))

    expect(status).toBe(302)
    expect(portal.lookupLegacyFarmOfUser).not.toHaveBeenCalled()
  })
})

describe("NMI Portal advised farmers", () => {
  const advicePath = "/api/portal-import/advised-farmers"

  /** A farmer whom the user advised, as the service returns it. */
  function advisedFarmer(overrides: Record<string, unknown> = {}) {
    return {
      name: "Jan Testboer",
      b_name_farm: "Proefbedrijf Advies",
      status: "not_invited",
      b_id_farm: null,
      invited_at: null,
      can_invite: true,
      invite_limit: null,
      next_invite_at: null,
      lookup_reference: "ref-1",
      looked_up_at: new Date().toISOString(),
      ...overrides,
    }
  }

  /** A request recorded by the service, with the synthetic address to send to. */
  const recorded = {
    result: "success",
    request_id: "request-1",
    looked_up_at: new Date().toISOString(),
    email: "boer@example.com",
    b_name_farm: "Proefbedrijf Advies",
  }

  /** Posts the advice form; `lookup_reference` may repeat. */
  function postAdvice(fields: [string, string][]) {
    const url = new URL(advicePath, TEST_ORIGIN)
    return adviceAction({
      request: new Request(url, { method: "POST", body: new URLSearchParams(fields) }),
      url,
      params: {},
      context: {},
      unstable_pattern: "",
    } as unknown as ActionFunctionArgs)
  }

  beforeEach(() => {
    // Sends no real email: the app logs it instead.
    vi.stubEnv("ENABLE_LOCAL_EMAIL_LOGGING", "true")
    vi.stubEnv("POSTMARK_API_KEY", "")
    vi.spyOn(console, "log").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.mocked(console.log).mockRestore()
  })

  it("lists the advised farmers of the user, without email addresses", async () => {
    // The user has access to the first imported farm, but not to the one of another user
    const other = await seedUserWithFarm()
    const [b_id_farm] = await farmIdsOfUser()
    const { b_name_farm } = await getFarm(fdm, user.user.id, b_id_farm)
    portal.lookupAdvisedFarmersOfUser.mockResolvedValue([
      advisedFarmer(),
      advisedFarmer({
        name: "Piet Testboer",
        status: "imported",
        b_id_farm,
        lookup_reference: null,
      }),
      advisedFarmer({
        name: "Truus Testboer",
        status: "imported",
        b_id_farm: other.ids.farm,
        lookup_reference: null,
      }),
      advisedFarmer({
        name: "Kees Testboer",
        status: "invited",
        invited_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        can_invite: false,
        invite_limit: "farm_week",
        next_invite_at: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        lookup_reference: "ref-3",
      }),
    ])

    const { status, data } = await runRoute(() =>
      adviceLoader({
        request: new Request(new URL(advicePath, TEST_ORIGIN)),
        params: {},
        context: {},
      } as unknown as LoaderFunctionArgs),
    )

    expect(status).toBe(200)
    const lookup = data as { result: string; farmers: Record<string, unknown>[] }
    expect(lookup.result).toBe("found")
    expect(lookup.farmers.map((farmer) => [farmer.name, farmer.blocked])).toEqual([
      ["Jan Testboer", null],
      ["Piet Testboer", "imported"],
      ["Truus Testboer", "imported"],
      ["Kees Testboer", "limited"],
    ])
    // A farmer under an invitation limit keeps no reference, so they can't be invited from the page.
    expect(lookup.farmers[3].lookup_reference).toBeNull()
    expect(lookup.farmers.map((farmer) => farmer.farm)).toEqual([
      null,
      { b_id_farm, b_name_farm },
      null,
      null,
    ])
    expect(JSON.stringify(lookup)).not.toContain(other.ids.farm)
    expect(JSON.stringify(lookup)).not.toContain("@")
    expect(captured("portal_advisor_lookup")).toEqual([
      {
        result: "found",
        farmers: 4,
        not_invited: 1,
        invited: 1,
        imported: 2,
        with_access: 1,
        can_invite: 1,
        no_address: 0,
      },
    ])
    expect(portal.lookupAdvisedFarmersOfUser).toHaveBeenCalledWith(
      fdm,
      user.user.id,
      expect.anything(),
    )
  })

  it("is not found when the import is not configured", async () => {
    serverConfig.integrations.portal_import = undefined
    try {
      const { status } = await runRoute(() =>
        adviceLoader({
          request: new Request(new URL(advicePath, TEST_ORIGIN)),
          params: {},
          context: {},
        } as unknown as LoaderFunctionArgs),
      )
      expect(status).toBe(404)
      expect(portal.lookupAdvisedFarmersOfUser).not.toHaveBeenCalled()
    } finally {
      serverConfig.integrations.portal_import = { base_url: "http://localhost:8080" }
    }
  })

  it("records each invitation, sends it and reports the outcome per farmer", async () => {
    portal.requestFarmerInvitationOfUser
      .mockResolvedValueOnce(recorded)
      .mockRejectedValueOnce(
        Object.assign(new Error("expired"), { code: "lookup_reference_expired" }),
      )

    const { status, data } = await runRoute(() =>
      postAdvice([
        ["intent", "invite"],
        ["method", "selection"],
        ["lookup_reference", "ref-1"],
        ["lookup_reference", "ref-2"],
      ]),
    )

    expect(status).toBe(200)
    expect(data).toEqual({
      results: [
        { lookup_reference: "ref-1", outcome: "sent" },
        {
          lookup_reference: "ref-2",
          outcome: "refused",
          error: "De lijst is verlopen. Laad de pagina opnieuw en probeer het nog eens.",
          expired: true,
        },
      ],
    })
    expect(portal.requestFarmerInvitationOfUser).toHaveBeenCalledWith(
      fdm,
      user.user.id,
      "ref-1",
      expect.anything(),
    )
    // An email was sent, but neither the log nor the response holds the address of the service.
    expect(console.log).toHaveBeenCalledWith("To:      [hidden]")
    expect(JSON.stringify(vi.mocked(console.log).mock.calls)).not.toContain("boer@example.com")
    expect(JSON.stringify(data)).not.toContain("boer@example.com")
    expect(captured("portal_advisor_requests")).toMatchObject([
      { method: "selection", requested: 2, sent: 1, refused: 1, undeliverable: 0, failed: 0 },
    ])
  })

  it("refuses an invitation without lookup references", async () => {
    const { status } = await runRoute(() =>
      postAdvice([
        ["intent", "invite"],
        ["method", "all"],
      ]),
    )

    expect(status).toBe(400)
    expect(portal.requestFarmerInvitationOfUser).not.toHaveBeenCalled()
  })

  it("opens a pre-filled helpdesk ticket about a farmer", async () => {
    const { status, location } = await runRoute(() =>
      postAdvice([
        ["intent", "support"],
        ["reason", "no_address"],
        ["name", "Jan Testboer"],
        ["b_name_farm", "Proefbedrijf Advies"],
      ]),
    )

    expect(status).toBe(302)
    const target = new URL(location ?? "", TEST_ORIGIN)
    expect(target.pathname).toBe("/support/new")
    const message = target.searchParams.get("message") ?? ""
    expect(message).toContain("Jan Testboer, bedrijf Proefbedrijf Advies")
    expect(message).toContain("geen e-mailadres bekend")
    expect(captured("portal_advisor_support_requested")).toEqual([{ reason: "no_address" }])
    expect(portal.requestFarmerInvitationOfUser).not.toHaveBeenCalled()
  })

  it("keeps the list after invitations, so the outcomes stay on their rows", () => {
    expect(adviceShouldRevalidate()).toBe(false)
  })
})
