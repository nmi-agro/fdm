import type { FdmType } from "@nmi-agro/fdm-core"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import {
  type AdvisedFarmer,
  type AdvisorRequestResult,
  lookupAdvisedFarmersByEmail,
  lookupAdvisedFarmersOfUser,
  releaseFarmerInvitationOfUser,
  requestFarmerInvitationOfUser,
} from "./legacy-service-advisor"
import { endpoint, legacyExportServiceClient } from "./legacy-service-client"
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

const notInvited: AdvisedFarmer = {
  name: "Farmer One",
  b_name_farm: "Farm One",
  status: "not_invited",
  b_id_farm: null,
  invited_at: null,
  can_invite: true,
  invite_limit: null,
  next_invite_at: null,
  lookup_reference: "ref-1",
  looked_up_at: "2026-12-18T10:00:00.000Z",
}

const invited: AdvisedFarmer = {
  name: null,
  b_name_farm: null,
  status: "invited",
  b_id_farm: null,
  invited_at: "2026-12-15T09:00:00.000Z",
  can_invite: false,
  invite_limit: "farm_week",
  next_invite_at: "2026-12-22T09:00:00.000Z",
  lookup_reference: "ref-2",
  looked_up_at: "2026-12-18T10:00:00.000Z",
}

const imported: AdvisedFarmer = {
  name: "Farmer Three",
  b_name_farm: "Farm Three",
  status: "imported",
  b_id_farm: "fdm-farm-3",
  invited_at: null,
  can_invite: false,
  invite_limit: null,
  next_invite_at: null,
  lookup_reference: null,
  looked_up_at: "2026-12-18T10:00:00.000Z",
}

const requestResult: AdvisorRequestResult = {
  result: "success",
  request_id: "request-1",
  looked_up_at: "2026-12-18T10:00:00.000Z",
  email: "farmer@example.com",
  b_name_farm: "Farm One",
}

function requestBodyContent() {
  return JSON.parse(vi.mocked(legacyExportServiceClient.request).mock.calls[0][1]?.body as string)
}

describe("lookupAdvisedFarmersByEmail", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should post the email address and principal to /advisor-lookups and return the farmers", async () => {
    const farmers = [notInvited, invited, imported]
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(Response.json(farmers))

    await expect(
      lookupAdvisedFarmersByEmail("advisor@example.com", "principal-1"),
    ).resolves.toEqual(farmers)

    expect(legacyExportServiceClient.request).toHaveBeenCalledTimes(1)
    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/advisor-lookups"),
      expect.objectContaining({ method: "POST" }),
    )
    expect(requestBodyContent()).toEqual({
      principal_id: "principal-1",
      email: "advisor@example.com",
    })
  })

  it("should return an empty list when the user advised nobody", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(Response.json([]))

    await expect(
      lookupAdvisedFarmersByEmail("advisor@example.com", "principal-1"),
    ).resolves.toEqual([])
  })

  it("should return no farm name for the default farm name of the portal", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json([{ ...notInvited, b_name_farm: " FARM 1 " }]),
    )

    await expect(
      lookupAdvisedFarmersByEmail("advisor@example.com", "principal-1"),
    ).resolves.toEqual([{ ...notInvited, b_name_farm: null }])
  })

  it("should strip fields that are not in the schema", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json([{ ...notInvited, legacy_farm_id: 123, email: "farmer@example.com" }]),
    )

    const [farmer] = await lookupAdvisedFarmersByEmail("advisor@example.com", "principal-1")
    expect(farmer).not.toHaveProperty("legacy_farm_id")
    expect(farmer).not.toHaveProperty("email")
  })

  it.each([
    [400, "bad_request"],
    [401, "unauthorized"],
    [403, "forbidden"],
    [404, "not_found"],
    [429, "too_many_requests"],
    [500, "unknown_error"],
  ])("should map a %i response to the error code %s", async (status, code) => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status }),
    )

    await expect(
      lookupAdvisedFarmersByEmail("advisor@example.com", "principal-1"),
    ).rejects.toMatchObject({ code, status })
  })

  it("should throw invalid_backend_response when the content type is not JSON", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response("<html></html>", { headers: { "Content-Type": "text/html" } }),
    )

    await expect(
      lookupAdvisedFarmersByEmail("advisor@example.com", "principal-1"),
    ).rejects.toMatchObject({ code: "invalid_backend_response" })
  })

  it("should throw invalid_backend_response when the body does not match the schema", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json([{ ...notInvited, status: "unknown" }]),
    )

    await expect(
      lookupAdvisedFarmersByEmail("advisor@example.com", "principal-1"),
    ).rejects.toMatchObject({ code: "invalid_backend_response" })
  })

  it("should wrap a network failure and keep the cause", async () => {
    const networkError = new TypeError("fetch failed")
    vi.mocked(legacyExportServiceClient.request).mockRejectedValueOnce(networkError)

    await expect(
      lookupAdvisedFarmersByEmail("advisor@example.com", "principal-1"),
    ).rejects.toMatchObject({
      message: "Exception for lookupAdvisedFarmersByEmail",
      code: "unknown_error",
      cause: networkError,
    })
  })
})

describe("lookupAdvisedFarmersOfUser", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should look up the user's email address and call the endpoint with it", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(Response.json([notInvited]))

    await expect(lookupAdvisedFarmersOfUser(fdm, user.principal_id)).resolves.toEqual([notInvited])

    expect(requestBodyContent()).toEqual({ principal_id: user.principal_id, email: user.email })
  })

  it("should throw principal_not_found and not call the endpoint for an unknown principal", async () => {
    await expect(lookupAdvisedFarmersOfUser(fdm, "unknown-principal")).rejects.toMatchObject({
      code: "principal_not_found",
      status: 400,
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw organization_not_allowed and not call the endpoint for an organization", async () => {
    await expect(lookupAdvisedFarmersOfUser(fdm, organization_id)).rejects.toMatchObject({
      code: "organization_not_allowed",
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw email_not_verified and not call the endpoint", async () => {
    const unverified = await createTestUser(fdm, { verified: false })

    await expect(lookupAdvisedFarmersOfUser(fdm, unverified.principal_id)).rejects.toMatchObject({
      code: "email_not_verified",
    })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })
})

describe("requestFarmerInvitationOfUser", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should post the principal and lookup reference to /advisor-requests and return the recipient", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(requestResult, { status: 201 }),
    )

    await expect(requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1")).resolves.toEqual(
      requestResult,
    )

    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/advisor-requests"),
      expect.objectContaining({ method: "POST" }),
    )
    expect(requestBodyContent()).toEqual({
      principal_id: user.principal_id,
      lookup_reference: "ref-1",
    })
  })

  it("should return no farm name for the default farm name of the portal", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json({ ...requestResult, b_name_farm: "Farm 1" }, { status: 201 }),
    )

    await expect(
      requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1"),
    ).resolves.toMatchObject({ b_name_farm: null })
  })

  it("should throw lookup_reference_expired on a 404 response", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 404 }),
    )

    await expect(
      requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1"),
    ).rejects.toMatchObject({ code: "lookup_reference_expired", status: 400 })
  })

  it("should throw farmer_already_imported on a 409 response", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 409 }),
    )

    await expect(
      requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1"),
    ).rejects.toMatchObject({ code: "farmer_already_imported", status: 400 })
  })

  it("should throw advisor_request_limited with the limit and retry time on a 429 response", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(
        {
          type: "rate-limited",
          status: 429,
          limit: "farm_week",
          retry_at: "2026-12-22T09:00:00.000Z",
        },
        {
          status: 429,
          headers: { "Content-Type": "application/problem+json", "Retry-After": "3600" },
        },
      ),
    )

    await expect(
      requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1"),
    ).rejects.toMatchObject({
      code: "advisor_request_limited",
      status: 400,
      limit: "farm_week",
      retry_at: "2026-12-22T09:00:00.000Z",
    })
  })

  it("should throw advisor_request_limited without a retry time for farm_total", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json({ limit: "farm_total", retry_at: null }, { status: 429 }),
    )

    await expect(
      requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1"),
    ).rejects.toMatchObject({
      code: "advisor_request_limited",
      limit: "farm_total",
      retry_at: null,
    })
  })

  it.each([
    ["no body", null],
    ["an unknown limit", JSON.stringify({ limit: "farm_month", retry_at: null })],
  ])("should map a 429 response with %s to too_many_requests", async (_, body) => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(body, { status: 429 }),
    )

    await expect(
      requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1"),
    ).rejects.toMatchObject({ code: "too_many_requests", status: 429 })
  })

  it("should map other error responses to their code", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 500 }),
    )

    await expect(
      requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1"),
    ).rejects.toMatchObject({ code: "unknown_error", status: 500 })
  })

  it("should throw invalid_backend_response when the body does not match the schema", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json({ ...requestResult, email: undefined }, { status: 201 }),
    )

    await expect(
      requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1"),
    ).rejects.toMatchObject({ code: "invalid_backend_response" })
  })

  it("should throw organization_not_allowed and not call the endpoint for an organization", async () => {
    await expect(
      requestFarmerInvitationOfUser(fdm, organization_id, "ref-1"),
    ).rejects.toMatchObject({ code: "organization_not_allowed" })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should wrap a network failure and keep the cause", async () => {
    const networkError = new TypeError("fetch failed")
    vi.mocked(legacyExportServiceClient.request).mockRejectedValueOnce(networkError)

    await expect(
      requestFarmerInvitationOfUser(fdm, user.principal_id, "ref-1"),
    ).rejects.toMatchObject({
      message: "Exception for requestFarmerInvitationOfUser",
      code: "unknown_error",
      cause: networkError,
    })
  })
})

describe("releaseFarmerInvitationOfUser", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should post the principal and request id to /advisor-requests/release", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json({ result: "released" }),
    )

    await expect(
      releaseFarmerInvitationOfUser(fdm, user.principal_id, "request-1"),
    ).resolves.toBeUndefined()

    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/advisor-requests/release"),
      expect.objectContaining({ method: "POST" }),
    )
    expect(requestBodyContent()).toEqual({
      principal_id: user.principal_id,
      request_id: "request-1",
    })
  })

  it("should throw advisor_request_not_releasable on a 404 response", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 404 }),
    )

    await expect(
      releaseFarmerInvitationOfUser(fdm, user.principal_id, "request-1"),
    ).rejects.toMatchObject({ code: "advisor_request_not_releasable", status: 400 })
  })

  it("should map other error responses to their code", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 500 }),
    )

    await expect(
      releaseFarmerInvitationOfUser(fdm, user.principal_id, "request-1"),
    ).rejects.toMatchObject({ code: "unknown_error", status: 500 })
  })

  it("should throw organization_not_allowed and not call the endpoint for an organization", async () => {
    await expect(
      releaseFarmerInvitationOfUser(fdm, organization_id, "request-1"),
    ).rejects.toMatchObject({ code: "organization_not_allowed" })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should wrap a network failure and keep the cause", async () => {
    const networkError = new TypeError("fetch failed")
    vi.mocked(legacyExportServiceClient.request).mockRejectedValueOnce(networkError)

    await expect(
      releaseFarmerInvitationOfUser(fdm, user.principal_id, "request-1"),
    ).rejects.toMatchObject({
      message: "Exception for releaseFarmerInvitationOfUser",
      code: "unknown_error",
      cause: networkError,
    })
  })
})
