import type { FdmType } from "@nmi-agro/fdm-core"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import z from "zod"
import { endpoint, legacyExportServiceClient } from "./legacy-service-client"
import { ExportFarmResponseSchema, importLegacyFarmOfUser } from "./legacy-service-import"
import { createTestFdm, createTestOrganization, createTestUser } from "./test-utils"

vi.mock("./legacy-service-client", async (importActual) => {
  return {
    ...(await importActual()),
    legacyExportServiceClient: { request: vi.fn() },
  }
})

let fdm: FdmType
let user: Awaited<ReturnType<typeof createTestUser>>
let organization_id: string

beforeAll(async () => {
  fdm = createTestFdm()
  user = await createTestUser(fdm)
  organization_id = await createTestOrganization(fdm)
})

const mockExportData: z.infer<typeof ExportFarmResponseSchema> = {
  stats: {
    numFields: 2,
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
    {
      functionName: "addField",
      status: "valid",
      warnings: [],
      arguments: {
        b_id_farm_source: "0123456789abfarm",
        b_id_source: "0123456789field1",
        b_id_source_rvo: null,
        b_name: "Field 1",
        b_start: "2024-01-01T00:00:00.000+01:00",
        b_acquiring_method: "nl_01" as const,
        b_end: null,
        b_bufferstrip: true,
        b_geometry: {
          type: "Polygon" as const,
          coordinates: [
            [
              [5.291756988, 52.281290091],
              [5.291134715, 52.282473191],
              [5.291244686, 52.282606103],
              [5.294120014, 52.282579848],
              [5.294911265, 52.280988158],
              [5.292459726, 52.281134202],
              [5.291756988, 52.281290091],
            ],
          ],
        },
      },
    },
    {
      functionName: "addField",
      status: "valid",
      warnings: [],
      arguments: {
        b_id_farm_source: "0123456789abfarm",
        b_id_source: "0123456789field2",
        b_id_source_rvo: null,
        b_name: "Field 2",
        b_start: "2024-01-01T00:00:00.000+01:00",
        b_acquiring_method: "nl_01" as const,
        b_end: null,
        b_bufferstrip: true,
        b_geometry: {
          type: "Polygon" as const,
          coordinates: [
            [
              [5.296291262, 52.279078874],
              [5.294504911, 52.279252002],
              [5.294490159, 52.279274976],
              [5.294516981, 52.279279899],
              [5.294495523, 52.279277437],
              [5.293776691, 52.28090447],
              [5.295449048, 52.28080191],
              [5.296304673, 52.279082977],
              [5.296291262, 52.279078874],
            ],
          ],
        },
      },
    },
  ],
  invitationSuggestions: [],
}

describe("importLegacyFarmOfUser", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should call the endpoint with the user's email address and principal_id", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockExportData),
    )

    await expect(importLegacyFarmOfUser(fdm, user.principal_id)).resolves.toEqual(mockExportData)
    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/farms/export"),
      expect.anything(),
    )
    const formData = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1]?.body as FormData
    expect(formData).toBeInstanceOf(FormData)
    expect(formData.get("email")).toBe(user.email)
    expect(formData.get("principal_id")).toBe(user.principal_id)
  })

  it("should throw principal_not_found and not call the endpoint for an unknown principal", async () => {
    await expect(importLegacyFarmOfUser(fdm, "unknown-principal")).rejects.toMatchObject({
      code: "principal_not_found",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw organization_not_allowed and not call the endpoint for an organization", async () => {
    await expect(importLegacyFarmOfUser(fdm, organization_id)).rejects.toMatchObject({
      code: "organization_not_allowed",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should wrap a failing principal lookup", async () => {
    // A lookup has no constraint to violate, so the database itself fails.
    const transaction = vi.spyOn(fdm, "transaction").mockRejectedValueOnce(new Error("db down"))

    await expect(importLegacyFarmOfUser(fdm, user.principal_id)).rejects.toMatchObject({
      message: "Exception for importLegacyFarmOfUser",
      code: "unknown_error",
    })
    transaction.mockRestore()
  })

  it("should send the bearer token", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "secret-token")
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockExportData),
    )

    await importLegacyFarmOfUser(fdm, user.principal_id)

    const init = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1] as RequestInit
    expect(init.headers).toMatchObject({ Authorization: "Bearer secret-token" })
    vi.unstubAllEnvs()
  })

  it("should not send an authorization header if the bearer token is unavailable", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockExportData),
    )

    await importLegacyFarmOfUser(fdm, user.principal_id)

    const init = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1] as RequestInit
    expect(Object.keys(init.headers ?? {}).some((k) => k.toLowerCase() === "authorization")).toBe(
      false,
    )
  })

  it("should return an export without steps", async () => {
    const empty = { ...mockExportData, steps: [], invitationSuggestions: [] }
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(Response.json(empty))

    await expect(importLegacyFarmOfUser(fdm, user.principal_id)).resolves.toEqual(empty)
  })

  it("should throw legacy_farm_not_found on a 404 response", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 404 }),
    )

    await expect(importLegacyFarmOfUser(fdm, user.principal_id)).rejects.toMatchObject({
      code: "legacy_farm_not_found",
      status: 400,
    })
  })

  it.each([
    [400, "bad_request"],
    [401, "unauthorized"],
    [403, "forbidden"],
    [429, "too_many_requests"],
    [500, "unknown_error"],
    [503, "unknown_error"],
  ])("should map a %i response to the error code %s", async (status, code) => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status }),
    )

    await expect(importLegacyFarmOfUser(fdm, user.principal_id)).rejects.toMatchObject({
      code,
      status,
    })
  })

  it("should throw invalid_backend_response when the content type is not JSON", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response("<html></html>", { headers: { "Content-Type": "text/html" } }),
    )

    await expect(importLegacyFarmOfUser(fdm, user.principal_id)).rejects.toMatchObject({
      code: "invalid_backend_response",
      status: 500,
    })
  })

  it("should throw invalid_backend_response when the body is not valid JSON", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response("{not json", { headers: { "Content-Type": "application/json" } }),
    )

    await expect(importLegacyFarmOfUser(fdm, user.principal_id)).rejects.toMatchObject({
      code: "invalid_backend_response",
    })
  })

  it("should throw invalid_backend_response when the body does not match the schema", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json({ ...mockExportData, steps: [{ functionName: "dropEverything" }] }),
    )

    await expect(importLegacyFarmOfUser(fdm, user.principal_id)).rejects.toMatchObject({
      code: "invalid_backend_response",
    })
  })

  it("should wrap a network failure and keep the cause", async () => {
    const networkError = new TypeError("fetch failed")
    vi.mocked(legacyExportServiceClient.request).mockRejectedValueOnce(networkError)

    await expect(importLegacyFarmOfUser(fdm, user.principal_id)).rejects.toMatchObject({
      message: "Exception for importLegacyFarmOfUser",
      code: "unknown_error",
      status: 500,
      cause: networkError,
    })
  })
})
