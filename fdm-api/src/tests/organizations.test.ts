import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FdmApiServices } from "../index"
import { createFdmApi } from "../index"

const mockAuth = {
  api: {
    verifyApiKey: vi.fn(),
  },
} as any

const mockFdm = {
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  onConflictDoUpdate: vi.fn().mockReturnThis(),
  returning: vi.fn().mockResolvedValue([{ count: 1, lastRequest: Date.now() }]),
} as any

const config = { appName: "Test App", appUrl: "https://test.example.com" }

function makeApp(services: Partial<FdmApiServices> = {}) {
  return createFdmApi(mockFdm, mockAuth, config, {
    countFieldsOfFarms: async () => ({}),
    ...services,
  })
}

const headers = { "x-api-key": "valid" }

const organizations = [
  { organization_id: "org-1", name: "Advisors", slug: "advisors", roles: ["admin"] },
  { organization_id: "org-2", name: "Study group", slug: "study-group", roles: ["member"] },
]

describe("GET /organizations", () => {
  beforeEach(() => {
    mockAuth.api.verifyApiKey.mockResolvedValue({
      valid: true,
      error: null,
      key: { id: "key-1", referenceId: "user-1", name: "Test key" },
    })
  })

  it("returns 401 without an API key", async () => {
    const res = await makeApp().request("/organizations")
    expect(res.status).toBe(401)
    expect((await res.json()).type).toContain("/problems/unauthorized")
  })

  it("returns a paginated list of the organizations of the principal", async () => {
    const getOrganizations = vi.fn().mockResolvedValue(organizations)
    const res = await makeApp({ getOrganizations }).request("/organizations?limit=1&offset=1", {
      headers,
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.total).toBe(2)
    expect(body.data).toEqual([organizations[1]])
    expect(getOrganizations).toHaveBeenCalledWith(mockFdm, "user-1")
  })

  it("returns 400 for an invalid limit", async () => {
    const res = await makeApp({ getOrganizations: vi.fn() }).request("/organizations?limit=0", {
      headers,
    })
    expect(res.status).toBe(400)
    expect((await res.json()).type).toContain("/problems/validation-failed")
  })
})
