import { FdmType, getPrincipals } from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import z from "zod"
import { endpoint, legacyExportServiceClient } from "./legacy-service-client"
import {
  LegacyFarmSummarySchema,
  lookupLegacyFarmByEmail,
  lookupLegacyFarmOfUser,
  LookupResultSchema,
} from "./legacy-service-lookup"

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

const mockSummary: z.infer<typeof LegacyFarmSummarySchema> = {
  b_name_farm: "Farm",
  b_years_farm: [2023, 2024],
  counts: {
    fields: 2,
    cultivations: 4,
    measures: 1,
    fertilizer_applications: 6,
    advisors: 1,
  },
}

const mockLookupFound: z.infer<typeof LookupResultSchema> = {
  result: "found",
  farm: mockSummary,
}

function mockUser(id = "user-1", email = "test@example.com") {
  vi.mocked(getPrincipals).mockResolvedValueOnce(
    new Map([[id, { id, type: "user", email }]]) as any,
  )
}

function requestFormData() {
  return vi.mocked(legacyExportServiceClient.request).mock.calls[0][1]?.body as FormData
}

describe("lookupLegacyFarmByEmail", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should post the email address to /lookups and return the summary", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockLookupFound),
    )

    await expect(lookupLegacyFarmByEmail("test@example.com")).resolves.toEqual(mockLookupFound)

    expect(legacyExportServiceClient.request).toHaveBeenCalledTimes(1)
    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/lookups"),
      expect.objectContaining({ method: "POST" }),
    )
    expect(requestFormData()).toBeInstanceOf(FormData)
    expect(requestFormData().get("email")).toBe("test@example.com")
    expect(getPrincipals).not.toHaveBeenCalled()
  })

  it("should send the bearer token", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "secret-token")
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockLookupFound),
    )

    await lookupLegacyFarmByEmail("test@example.com")

    const init = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1] as RequestInit
    expect(init.headers).toMatchObject({ Authorization: "Bearer secret-token" })
    vi.unstubAllEnvs()
  })

  it("should not send an authorization header if the bearer token is unavailable", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockLookupFound),
    )

    await lookupLegacyFarmByEmail("test@example.com")

    const init = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1] as RequestInit
    expect(Object.keys(init.headers ?? {}).every((k) => k.toLowerCase() === "authorization")).toBe(
      true,
    )
  })

  it("should accept a farm without name and without years", async () => {
    const summary = {
      result: "found",
      farm: { ...mockSummary, b_name_farm: null, b_years_farm: [] },
    }
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(Response.json(summary))

    await expect(lookupLegacyFarmByEmail("test@example.com")).resolves.toEqual(summary)
  })

  it("should throw legacy_farm_not_found on a 404 response", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 404 }),
    )

    await expect(lookupLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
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

    await expect(lookupLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code,
      status,
    })
  })

  it("should throw invalid_backend_response when the content type is not JSON", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response("<html></html>", { headers: { "Content-Type": "text/html" } }),
    )

    await expect(lookupLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code: "invalid_backend_response",
      status: 500,
    })
  })

  it("should throw invalid_backend_response when the body is not valid JSON", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response("{not json", { headers: { "Content-Type": "application/json" } }),
    )

    await expect(lookupLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code: "invalid_backend_response",
    })
  })

  it("should throw invalid_backend_response when the body does not match the schema", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json({ ...mockLookupFound, farm: { ...mockSummary, counts: { fields: "two" } } }),
    )

    await expect(lookupLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code: "invalid_backend_response",
    })
  })

  it("should wrap a network failure and keep the cause", async () => {
    const networkError = new TypeError("fetch failed")
    vi.mocked(legacyExportServiceClient.request).mockRejectedValueOnce(networkError)

    await expect(lookupLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      message: "Exception for lookupLegacyFarmByEmail",
      code: "unknown_error",
      status: 500,
      cause: networkError,
    })
  })
})

describe("lookupLegacyFarmOfUser", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should look up the user's email address and call the endpoint with it", async () => {
    mockUser()
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockLookupFound),
    )

    await expect(lookupLegacyFarmOfUser(mockFdm, "user-1")).resolves.toEqual(mockLookupFound)

    expect(getPrincipals).toHaveBeenCalledWith(mockFdm, ["user-1"])
    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/lookups"),
      expect.anything(),
    )
    expect(requestFormData().get("email")).toBe("test@example.com")
  })

  it("should throw principal_not_found and not call the endpoint for an unknown principal", async () => {
    vi.mocked(getPrincipals).mockResolvedValueOnce(new Map())

    await expect(lookupLegacyFarmOfUser(mockFdm, "user-1")).rejects.toMatchObject({
      code: "principal_not_found",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw organization_not_allowed and not call the endpoint for an organization", async () => {
    vi.mocked(getPrincipals).mockResolvedValueOnce(
      new Map([["org-1", { id: "org-1", type: "organization" }]]) as any,
    )

    await expect(lookupLegacyFarmOfUser(mockFdm, "org-1")).rejects.toMatchObject({
      code: "organization_not_allowed",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw legacy_farm_not_found when the service returns 404", async () => {
    mockUser()
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 404 }),
    )

    await expect(lookupLegacyFarmOfUser(mockFdm, "user-1")).rejects.toMatchObject({
      code: "legacy_farm_not_found",
    })
  })

  it("should wrap a failing principal lookup", async () => {
    const dbError = new Error("db down")
    vi.mocked(getPrincipals).mockRejectedValueOnce(dbError)

    await expect(lookupLegacyFarmOfUser(mockFdm, "user-1")).rejects.toMatchObject({
      message: "Exception for lookupLegacyFarmOfUser",
      code: "unknown_error",
      cause: dbError,
    })
  })
})

describe("lookupLegacyFarmOfUser: unverified email address", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should throw email_not_verified and not call the endpoint", async () => {
    vi.mocked(getPrincipals).mockResolvedValueOnce(
      new Map([
        ["user-1", { id: "user-1", type: "user", email: "test@example.com", isVerified: false }],
      ]) as any,
    )

    await expect(lookupLegacyFarmOfUser(mockFdm, "user-1")).rejects.toMatchObject({
      code: "email_not_verified",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })
})
