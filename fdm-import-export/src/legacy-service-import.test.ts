import { FdmType, getPrincipals } from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import z from "zod"
import { endpoint, legacyExportServiceClient } from "./legacy-service-client"
import {
  ExportFarmResponseSchema,
  importLegacyFarmByEmail,
  importLegacyFarmOfUser,
} from "./legacy-service-import"

vi.mock("./legacy-service-client", async (importActual) => {
  return {
    ...(await importActual()),
    legacyExportServiceClient: { request: vi.fn() },
  }
})

vi.mock("@nmi-agro/fdm-core", () => {
  return {
    getPrincipals: vi.fn(),
  }
})

const mockFdm = {} as FdmType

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

  it("should call the endpoint with the user's email address", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockExportData),
    )

    vi.mocked(getPrincipals).mockResolvedValueOnce(
      new Map([["user-1", { id: "user-1", type: "user", email: "test@example.com" }]]) as any,
    )

    await expect(importLegacyFarmOfUser(mockFdm, "user-1")).resolves.toEqual(mockExportData)
    expect(getPrincipals).toHaveBeenCalledWith(mockFdm, ["user-1"])
    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/farms/export"),
      expect.anything(),
    )
    const formData = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1]?.body as FormData
    expect(formData).toBeInstanceOf(FormData)
    expect(formData.get("email")).toBe("test@example.com")
  })

  it("should throw principal_not_found and not call the endpoint for an unknown principal", async () => {
    vi.mocked(getPrincipals).mockResolvedValueOnce(new Map())

    await expect(importLegacyFarmOfUser(mockFdm, "user-1")).rejects.toMatchObject({
      code: "principal_not_found",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw organization_not_allowed and not call the endpoint for an organization", async () => {
    vi.mocked(getPrincipals).mockResolvedValueOnce(
      new Map([["org-1", { id: "org-1", type: "organization" }]]) as any,
    )

    await expect(importLegacyFarmOfUser(mockFdm, "org-1")).rejects.toMatchObject({
      code: "organization_not_allowed",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should wrap a failing principal lookup", async () => {
    const dbError = new Error("db down")
    vi.mocked(getPrincipals).mockRejectedValueOnce(dbError)

    await expect(importLegacyFarmOfUser(mockFdm, "user-1")).rejects.toMatchObject({
      message: "Exception for importLegacyFarmOfUser",
      code: "unknown_error",
      cause: dbError,
    })
  })
})

describe("importLegacyFarmByEmail", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should post the email address to /farms/export without looking up the principal", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockExportData),
    )

    await expect(importLegacyFarmByEmail("test@example.com")).resolves.toEqual(mockExportData)

    expect(getPrincipals).not.toHaveBeenCalled()
    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/farms/export"),
      expect.objectContaining({ method: "POST" }),
    )
    const formData = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1]?.body as FormData
    expect(formData.get("email")).toBe("test@example.com")
  })

  it("should send the bearer token", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "secret-token")
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockExportData),
    )

    await importLegacyFarmByEmail("test@example.com")

    const init = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1] as RequestInit
    expect(init.headers).toMatchObject({ Authorization: "Bearer secret-token" })
    vi.unstubAllEnvs()
  })

  it("should not send an authorization header if the bearer token is unavailable", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockExportData),
    )

    await importLegacyFarmByEmail("test@example.com")

    const init = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1] as RequestInit
    expect(Object.keys(init.headers ?? {}).every((k) => k.toLowerCase() === "authorization")).toBe(
      true,
    )
  })

  it("should return an export without steps", async () => {
    const empty = { ...mockExportData, steps: [], invitationSuggestions: [] }
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(Response.json(empty))

    await expect(importLegacyFarmByEmail("test@example.com")).resolves.toEqual(empty)
  })

  it("should throw legacy_farm_not_found on a 404 response", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 404 }),
    )

    await expect(importLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code: "legacy_farm_not_found",
      status: 400,
    })
  })

  it.each([
    [400, "bad_request"],
    [401, "unauthorized"],
    [403, "forbidden"],
    [421, "rate_limit_exceeded"],
    [500, "unknown_error"],
    [503, "unknown_error"],
  ])("should map a %i response to the error code %s", async (status, code) => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status }),
    )

    await expect(importLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code,
      status,
    })
  })

  it("should throw invalid_backend_response when the content type is not JSON", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response("<html></html>", { headers: { "Content-Type": "text/html" } }),
    )

    await expect(importLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code: "invalid_backend_response",
      status: 500,
    })
  })

  it("should throw invalid_backend_response when the body is not valid JSON", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response("{not json", { headers: { "Content-Type": "application/json" } }),
    )

    await expect(importLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code: "invalid_backend_response",
    })
  })

  it("should throw invalid_backend_response when the body does not match the schema", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json({ ...mockExportData, steps: [{ functionName: "dropEverything" }] }),
    )

    await expect(importLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code: "invalid_backend_response",
    })
  })

  it("should wrap a network failure and keep the cause", async () => {
    const networkError = new TypeError("fetch failed")
    vi.mocked(legacyExportServiceClient.request).mockRejectedValueOnce(networkError)

    await expect(importLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      message: "Exception for importLegacyFarmByEmail",
      code: "unknown_error",
      status: 500,
      cause: networkError,
    })
  })
})
