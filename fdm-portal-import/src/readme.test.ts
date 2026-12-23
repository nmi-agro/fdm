import type { FdmType } from "@nmi-agro/fdm-core"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import * as api from "./index"
import { legacyExportServiceClient } from "./legacy-service-client"
import { createTestFdm, createTestUser } from "./test-utils"

vi.mock("./legacy-service-client", async (importActual) => ({
  ...(await importActual<typeof import("./legacy-service-client")>()),
  legacyExportServiceClient: { request: vi.fn() },
}))

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
  ...args: string[]
) => (...args: unknown[]) => Promise<unknown>

/** Runs a README example as the body of an async function, with the package's exports in scope. */
async function runExample(code: string, fdm: FdmType, principal_id: string) {
  const names = Object.keys(api)
  const run = new AsyncFunction("fdm", "principal_id", ...names, code)
  return run(fdm, principal_id, ...names.map((name) => api[name as keyof typeof api]))
}

let fdm: FdmType
let principal_id: string

beforeAll(async () => {
  fdm = createTestFdm()
  principal_id = (await createTestUser(fdm)).principal_id
})

describe("examples in README.md", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  describe("looking up the user's legacy farm", () => {
    // Keep in sync with the README example
    const example = () => `try {
  const lookupResult = await lookupLegacyFarmOfUser(fdm, principal_id)

  if (lookupResult.result === "none") {
    return new Response("This user has no legacy farm.", { status: 404 })
  }

  // ...
} catch (err) {
  return new Response(err.message, { status: err.status })
}`

    it("only uses functions the package exports", () => {
      expect(example()).toContain("lookupLegacyFarmOfUser")
      expect(api.lookupLegacyFarmOfUser).toBeTypeOf("function")
    })

    it("falls through for a user with a legacy farm", async () => {
      vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
        Response.json({
          result: "found",
          farm: {
            b_name_farm: "Farm",
            b_years_farm: [2024],
            counts: {
              fields: 1,
              cultivations: 1,
              measures: 0,
              fertilizer_applications: 0,
              advisors: 0,
            },
          },
        }),
      )

      await expect(runExample(example(), fdm, principal_id)).resolves.toBeUndefined()
    })

    it("returns a 404 response for a user without a legacy farm", async () => {
      vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
        Response.json({ result: "none" }),
      )

      const response = (await runExample(example(), fdm, principal_id)) as Response
      expect(response).toBeInstanceOf(Response)
      expect(response.status).toBe(404)
      expect(await response.text()).toBe("This user has no legacy farm.")
    })

    it("returns the error response when the service responds 404", async () => {
      vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
        new Response(null, { status: 404 }),
      )

      const response = (await runExample(example(), fdm, principal_id)) as Response
      expect(response).toBeInstanceOf(Response)
      // The package reports a missing legacy farm as 400, so that no not-found page is shown.
      expect(response.status).toBe(400)
      expect(await response.text()).toBe("Legacy farm not found.")
    })

    it("returns the error response for an unknown principal", async () => {
      const response = (await runExample(example(), fdm, "unknown-principal")) as Response
      expect(response).toBeInstanceOf(Response)
      expect(response.status).toBe(400)
      expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
    })
  })

  describe("fetching exported legacy farm data", () => {
    // Keep in sync with the README example
    const example = () => `try {
  const exportData = await importLegacyFarmOfUser(fdm, principal_id)

  const steps = await revalidateImportSteps(fdm, principal_id, exportData.steps)

  // Do something with the import steps
} catch (err) {
  return new Response(err.message, { status: err.status })
}`

    const exportData = {
      stats: {
        numFields: 0,
        numWarnings: {
          merged_fields: 0,
          merged_zones: 0,
          invalid_geometry: 0,
          unknown_cultivation: 0,
          unknown_fertilizer: 0,
          unknown_measure: 0,
          unknown_cattle_type: 0,
        },
        numInvalid: {
          farm: 0,
          field: 0,
          zone: 0,
          cultivation: 0,
          harvest: 0,
          fertilizerApplication: 0,
          soilAnalysis: 0,
          measure: 0,
          grazing: 0,
        },
      },
      steps: [
        {
          functionName: "addFarm",
          status: "valid",
          warnings: [],
          arguments: {
            b_id_farm_source: "0123456789abfarm",
            b_name_farm: "Farm",
            b_businessid_farm: "rvofarm",
            b_address_farm: "Oude Kanaalweg 5",
            b_postalcode_farm: "1234XY",
          },
        },
        ...[
          "enableCultivationCatalogue",
          "enableFertilizerCatalogue",
          "enableMeasureCatalogue",
          "enableAnimalCategoryCatalogue",
        ].map((functionName) => ({ functionName, status: "valid", warnings: [], arguments: null })),
      ],
      invitationSuggestions: [],
    }

    it("only uses functions the package exports", () => {
      expect(example()).toContain("importLegacyFarmOfUser")
      expect(example()).toContain("revalidateImportSteps(fdm, principal_id, exportData.steps)")
      expect(api.importLegacyFarmOfUser).toBeTypeOf("function")
      expect(api.revalidateImportSteps).toBeTypeOf("function")
    })

    it("exports and revalidates the steps", async () => {
      vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(Response.json(exportData))

      await expect(runExample(example(), fdm, principal_id)).resolves.toBeUndefined()
      expect(legacyExportServiceClient.request).toHaveBeenCalledTimes(1)
    })

    it("returns the error response when the export fails", async () => {
      vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
        new Response(null, { status: 500 }),
      )

      const response = (await runExample(example(), fdm, principal_id)) as Response
      expect(response).toBeInstanceOf(Response)
      expect(response.status).toBe(500)
    })
  })

  describe("advisors inviting their farmers", () => {
    // Keep in sync with the README example
    const example = () => `try {
  const farmers = await lookupAdvisedFarmersOfUser(fdm, principal_id)

  for (const farmer of farmers) {
    if (!farmer.can_invite || farmer.lookup_reference === null) continue

    const request = await requestFarmerInvitationOfUser(fdm, principal_id, farmer.lookup_reference)

    // Send the invitation to request.email, on the server only
  }
} catch (err) {
  return new Response(err.message, { status: err.status })
}`

    const farmer = (lookup_reference: string | null) => ({
      name: "Farmer",
      b_name_farm: "Farm",
      status: lookup_reference ? "not_invited" : "imported",
      b_id_farm: lookup_reference ? null : "fdm-farm",
      invited_at: null,
      can_invite: lookup_reference !== null,
      invite_limit: null,
      next_invite_at: null,
      lookup_reference,
      looked_up_at: "2026-12-18T10:00:00.000Z",
    })

    it("only uses functions the package exports", () => {
      expect(example()).toContain("lookupAdvisedFarmersOfUser")
      expect(example()).toContain("requestFarmerInvitationOfUser")
      expect(api.lookupAdvisedFarmersOfUser).toBeTypeOf("function")
      expect(api.requestFarmerInvitationOfUser).toBeTypeOf("function")
    })

    it("requests an invitation for each farmer with a lookup reference", async () => {
      vi.mocked(legacyExportServiceClient.request)
        .mockResolvedValueOnce(Response.json([farmer("ref-1"), farmer(null)]))
        .mockResolvedValueOnce(
          Response.json(
            {
              result: "success",
              request_id: "request-1",
              looked_up_at: "2026-12-18T10:00:00.000Z",
              email: "farmer@example.com",
              b_name_farm: "Farm",
            },
            { status: 201 },
          ),
        )

      await expect(runExample(example(), fdm, principal_id)).resolves.toBeUndefined()
      expect(legacyExportServiceClient.request).toHaveBeenCalledTimes(2)
    })

    it("returns the error response when the lookup reference expired", async () => {
      vi.mocked(legacyExportServiceClient.request)
        .mockResolvedValueOnce(Response.json([farmer("ref-1")]))
        .mockResolvedValueOnce(new Response(null, { status: 404 }))

      const response = (await runExample(example(), fdm, principal_id)) as Response
      expect(response).toBeInstanceOf(Response)
      expect(response.status).toBe(400)
      expect(await response.text()).toBe("The lookup reference is not valid or has expired.")
    })
  })
})
