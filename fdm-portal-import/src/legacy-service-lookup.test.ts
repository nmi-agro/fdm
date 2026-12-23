import type { FdmType } from "@nmi-agro/fdm-core"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import z from "zod"
import { endpoint, legacyExportServiceClient } from "./legacy-service-client"
import {
  LegacyFarmSummarySchema,
  lookupLegacyFarmByEmail,
  lookupLegacyFarmOfUser,
  LookupResultSchema,
} from "./legacy-service-lookup"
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

function requestBodyContent() {
  return JSON.parse(vi.mocked(legacyExportServiceClient.request).mock.calls[0][1]?.body as string)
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
    expect(requestBodyContent()).toEqual({
      email: "test@example.com",
    })
  })

  it("should return no name for the default farm name on portal, ignoring case", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json({
        ...mockLookupFound,
        farm: { ...mockLookupFound.farm, b_name_farm: "fArM 1" },
      }),
    )

    await expect(lookupLegacyFarmByEmail("test@example.com")).resolves.toEqual({
      ...mockLookupFound,
      farm: { ...mockLookupFound.farm, b_name_farm: null },
    })

    expect(legacyExportServiceClient.request).toHaveBeenCalledTimes(1)
    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/lookups"),
      expect.objectContaining({ method: "POST" }),
    )
    expect(requestBodyContent()).toEqual({
      email: "test@example.com",
    })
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

  it("should accept a JSON media type in another case and with parameters", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(JSON.stringify(mockLookupFound), {
        headers: { "Content-Type": "Application/JSON; charset=utf-8" },
      }),
    )

    await expect(lookupLegacyFarmByEmail("test@example.com")).resolves.toEqual(mockLookupFound)
  })

  it("should throw invalid_backend_response without a content type", async () => {
    const response = new Response(JSON.stringify(mockLookupFound))
    response.headers.delete("Content-Type")
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(response)

    await expect(lookupLegacyFarmByEmail("test@example.com")).rejects.toMatchObject({
      code: "invalid_backend_response",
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
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockLookupFound),
    )

    await expect(lookupLegacyFarmOfUser(fdm, user.principal_id)).resolves.toEqual(mockLookupFound)

    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/lookups"),
      expect.anything(),
    )
    expect(requestBodyContent()).toEqual({ email: user.email })
  })

  it("should throw principal_not_found and not call the endpoint for an unknown principal", async () => {
    await expect(lookupLegacyFarmOfUser(fdm, "unknown-principal")).rejects.toMatchObject({
      code: "principal_not_found",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw organization_not_allowed and not call the endpoint for an organization", async () => {
    await expect(lookupLegacyFarmOfUser(fdm, organization_id)).rejects.toMatchObject({
      code: "organization_not_allowed",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw legacy_farm_not_found when the service returns 404", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 404 }),
    )

    await expect(lookupLegacyFarmOfUser(fdm, user.principal_id)).rejects.toMatchObject({
      code: "legacy_farm_not_found",
    })
  })

  it("should wrap a failing principal lookup", async () => {
    // A lookup has no constraint to violate, so the database itself fails.
    const transaction = vi.spyOn(fdm, "transaction").mockRejectedValueOnce(new Error("db down"))

    await expect(lookupLegacyFarmOfUser(fdm, user.principal_id)).rejects.toMatchObject({
      message: "Exception for lookupLegacyFarmOfUser",
      code: "unknown_error",
    })
    transaction.mockRestore()
  })
})

describe("lookupLegacyFarmOfUser: unverified email address", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should throw email_not_verified and not call the endpoint", async () => {
    const unverified = await createTestUser(fdm, { verified: false })

    await expect(lookupLegacyFarmOfUser(fdm, unverified.principal_id)).rejects.toMatchObject({
      code: "email_not_verified",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })
})
