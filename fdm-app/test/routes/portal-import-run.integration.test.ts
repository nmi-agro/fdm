/**
 * The NMI Portal import route (`api.portal-import.run`) streams the progress of an import as
 * NDJSON. These tests run the real import steps against the database; only the legacy portal is
 * replaced: the export returns synthetic steps, and the claim of the imported farm is recorded.
 * Only this file imports the portal import modules, so the mock applies to it even when the
 * files share a worker (`isolate: false`).
 */
import type { ActionFunctionArgs } from "react-router"
import { getFarms, getFields } from "@nmi-agro/fdm-core"
import { sql } from "drizzle-orm"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { PortalImportEvent } from "~/components/blocks/portal-import/run-import"
import { serverConfig } from "~/lib/config.server"
import { fdm } from "~/lib/fdm.server"
import { action } from "~/routes/api.portal-import.run"
import { runRoute, type SeededUser, seedUserWithFarm, setNmiApiKey, TEST_ORIGIN } from "../helpers"
import { signInAs } from "../session"

const portal = vi.hoisted(() => ({
  importLegacyFarmOfUser: vi.fn(),
  claimLegacyFarmOfUser: vi.fn(),
}))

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

/** An export with two farms: only the first one is imported. */
const exportSteps = [
  farmStep("farm1", "Proefbedrijf Import"),
  farmStep("farm2", "Tweede bedrijf"),
  step("enableCultivationCatalogue", null),
  fieldStep("farm1", "f1", "Perceel 1"),
  fieldStep("farm1", "f2", "Perceel 2"),
  fieldStep("farm2", "f3", "Perceel van het tweede bedrijf"),
  cultivationStep("f1", "nl_265"),
  cultivationStep("f3", "nl_265"),
]

function exportOf(steps: ImportFarmStep[]) {
  return { stats: {}, steps, invitationSuggestions: [] }
}

function runArgs(): ActionFunctionArgs {
  const url = new URL("/api/portal-import/run", TEST_ORIGIN)
  return {
    request: new Request(url, { method: "POST" }),
    params: {},
    context: {},
  } as unknown as ActionFunctionArgs
}

/** Runs the import route and returns its events. */
async function runImport(): Promise<PortalImportEvent[]> {
  const response = await action(runArgs())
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
  // Verify the user's email
  await fdm.execute(
    sql`UPDATE "fdm-authn"."users" SET "emailVerified" = TRUE WHERE "id" = ${user.user.id}`,
  )
})

afterAll(() => {
  serverConfig.integrations.portal_import = configured.portal_import
  serverConfig.integrations.nmi = configured.nmi
})

beforeEach(() => {
  portal.importLegacyFarmOfUser.mockReset()
  portal.claimLegacyFarmOfUser.mockReset()
  portal.claimLegacyFarmOfUser.mockResolvedValue({ claim: {}, created: true })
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
    expect(last).toEqual({ type: "done", b_id_farm: expect.any(String) })
    const b_id_farm = (last as { b_id_farm: string }).b_id_farm

    // Progress over the 5 steps of the first farm, ending at the total
    const progress = events.filter((e) => e.type === "progress")
    expect(progress.length).toBeGreaterThan(0)
    expect(progress.at(-1)).toEqual({ type: "progress", completed: 5, total: 5 })

    // Only the first farm of the export is added, with its own fields
    const farmsAfter = await farmIdsOfUser()
    expect(farmsAfter.filter((id) => !farmsBefore.includes(id))).toEqual([b_id_farm])
    const fields = await getFields(fdm, user.user.id, b_id_farm)
    expect(fields.map((f) => f.b_name).sort()).toEqual(["Perceel 1", "Perceel 2"])

    expect(portal.importLegacyFarmOfUser).toHaveBeenCalledWith(fdm, user.user.id, {
      signal: expect.any(AbortSignal),
    })
    expect(portal.claimLegacyFarmOfUser).toHaveBeenCalledWith(fdm, user.user.id, b_id_farm, {
      signal: expect.any(AbortSignal),
    })
  })

  it("still finishes the import when the farm was claimed before", async () => {
    portal.importLegacyFarmOfUser.mockResolvedValue(exportOf(exportSteps.slice(0, 1)))
    const { ClaimConflictError } = await import("@nmi-agro/fdm-portal-import")
    portal.claimLegacyFarmOfUser.mockRejectedValue(new ClaimConflictError())

    const events = await runImport()

    expect(events.at(-1)).toEqual({ type: "done", b_id_farm: expect.any(String) })
  })

  it("reports a failed export without importing anything", async () => {
    portal.importLegacyFarmOfUser.mockRejectedValue(new Error("Legacy farm not found."))
    const farmsBefore = await farmIdsOfUser()

    const events = await runImport()

    expect(events).toEqual([{ type: "export" }, { type: "error", error: "Legacy farm not found." }])
    expect(await farmIdsOfUser()).toEqual(farmsBefore)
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
        fieldStep("farm1", "f1", "Perceel 1"),
        cultivationStep("f1", "nl_unknown_cultivation"),
      ]),
    )
    const farmsBefore = await farmIdsOfUser()

    const events = await runImport()

    expect(events.at(-1)).toEqual({ type: "error", error: expect.any(String) })
    expect(await farmIdsOfUser()).toEqual(farmsBefore)
    expect(portal.claimLegacyFarmOfUser).not.toHaveBeenCalled()
  })

  it("reports that the user's email address is not verified", async () => {
    const userWithUnverifiedEmail = await seedUserWithFarm("portal-noverify")
    signInAs(userWithUnverifiedEmail.user)
    const events = await runImport()

    expect(events.at(-1)).toEqual({ type: "error", error: "Uw e-mailadres is nog niet bevestigd." })
    expect(portal.importLegacyFarmOfUser).not.toHaveBeenCalled()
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
