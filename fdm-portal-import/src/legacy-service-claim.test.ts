import { addFarm, type FdmType } from "@nmi-agro/fdm-core"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { claimLegacyFarmOfUser } from "./legacy-service-claim"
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
let otherUser: Awaited<ReturnType<typeof createTestUser>>
let organization_id: string
let b_id_farm: string

beforeAll(async () => {
  fdm = createTestFdm()
  user = await createTestUser(fdm)
  otherUser = await createTestUser(fdm)
  organization_id = await createTestOrganization(fdm)
  b_id_farm = await addFarm(fdm, user.principal_id, "Farm", null, null, null)
})

function mockClaim() {
  return {
    legacy_farm_id: 4321,
    b_id_farm: b_id_farm,
    principal_id: user.principal_id,
    claimed_at: "2026-01-15T10:00:00.000Z",
    released_at: null,
    release_reason: null,
  }
}

function requestBodyContent() {
  return JSON.parse(vi.mocked(legacyExportServiceClient.request).mock.calls[0][1]?.body as string)
}

describe("claimLegacyFarmOfUser", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("should post the user and the farm to /farm-claims and return the new claim", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockClaim(), { status: 201 }),
    )

    const result = await claimLegacyFarmOfUser(fdm, user.principal_id, b_id_farm)

    expect(result).toEqual({
      claim: {
        b_id_farm: b_id_farm,
        principal_id: user.principal_id,
        claimed_at: "2026-01-15T10:00:00.000Z",
        released_at: null,
      },
      created: true,
    })
    expect(legacyExportServiceClient.request).toHaveBeenCalledWith(
      endpoint("/farm-claims"),
      expect.objectContaining({ method: "POST" }),
    )
    expect(requestBodyContent()).toEqual({
      email: user.email,
      principal_id: user.principal_id,
      b_id_farm: b_id_farm,
    })
  })

  it("should not return the id of the legacy farm", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockClaim(), { status: 201 }),
    )

    const result = await claimLegacyFarmOfUser(fdm, user.principal_id, b_id_farm)

    expect(JSON.stringify(result)).not.toContain("legacy_farm_id")
    expect(JSON.stringify(result)).not.toContain("4321")
  })

  it("should return an existing claim as not created", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockClaim(), { status: 200 }),
    )

    await expect(claimLegacyFarmOfUser(fdm, user.principal_id, b_id_farm)).resolves.toMatchObject({
      created: false,
    })
  })

  it("should send the bearer token", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "secret-token")
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json(mockClaim(), { status: 201 }),
    )

    await claimLegacyFarmOfUser(fdm, user.principal_id, b_id_farm)

    const init = vi.mocked(legacyExportServiceClient.request).mock.calls[0][1] as RequestInit
    expect(init.headers).toMatchObject({ Authorization: "Bearer secret-token" })
    vi.unstubAllEnvs()
  })

  it("should throw forbidden without write access to the farm", async () => {
    await expect(
      claimLegacyFarmOfUser(fdm, otherUser.principal_id, b_id_farm),
    ).rejects.toMatchObject({ code: "forbidden", status: 403 })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw organization_not_allowed for an organization", async () => {
    const organizationFarm = await addFarm(fdm, user.principal_id, "Farm", null, null, null)

    await expect(
      claimLegacyFarmOfUser(fdm, organization_id, organizationFarm),
    ).rejects.toMatchObject({ code: "organization_not_allowed" })
    expect(legacyExportServiceClient.request).not.toHaveBeenCalled()
  })

  it("should throw legacy_farm_not_found on a 404 response", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 404 }),
    )

    await expect(claimLegacyFarmOfUser(fdm, user.principal_id, b_id_farm)).rejects.toMatchObject({
      code: "legacy_farm_not_found",
      status: 400,
    })
  })

  it("should throw claim_conflict on a 409 response", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status: 409 }),
    )

    await expect(claimLegacyFarmOfUser(fdm, user.principal_id, b_id_farm)).rejects.toMatchObject({
      code: "claim_conflict",
      status: 409,
    })
  })

  it.each([
    [400, "bad_request"],
    [401, "unauthorized"],
    [500, "unknown_error"],
  ])("should map a %i response to the error code %s", async (status, code) => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      new Response(null, { status }),
    )

    await expect(claimLegacyFarmOfUser(fdm, user.principal_id, b_id_farm)).rejects.toMatchObject({
      code,
      status,
    })
  })

  it("should throw invalid_backend_response when the body does not match the schema", async () => {
    vi.mocked(legacyExportServiceClient.request).mockResolvedValueOnce(
      Response.json({ ...mockClaim(), claimed_at: "yesterday" }, { status: 201 }),
    )

    await expect(claimLegacyFarmOfUser(fdm, user.principal_id, b_id_farm)).rejects.toMatchObject({
      code: "invalid_backend_response",
    })
  })
})
