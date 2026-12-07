import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  setRequestAttributes: vi.fn(),
}))

vi.mock("@nmi-agro/fdm-core", () => ({
  createFdmAuth: () => ({ api: { getSession: mocks.getSession } }),
  createDisplayUsername: (firstname?: string, surname?: string) =>
    [firstname, surname].filter(Boolean).join(" ") || undefined,
}))
vi.mock("@nmi-agro/fdm-helpdesk", () => ({ moveInboundEmailTicketsToPrincipalUnchecked: vi.fn() }))
// The unit tests run without a build of the workspace packages
vi.mock("@nmi-agro/fdm-otel", () => ({
  ATTR: { SESSION_ID: "session.id" },
  principalAttributes: (principalId: string) => ({
    "enduser.id": principalId,
    posthogDistinctId: principalId,
  }),
  setRequestAttributes: mocks.setRequestAttributes,
}))
vi.mock("~/lib/fdm.server", () => ({ fdm: {} }))
vi.mock("./config.server", () => ({ serverConfig: { auth: {} } }))
vi.mock("./email.server", () => ({
  sendMagicLinkEmailToUser: vi.fn(),
  sendWelcomeEmailToUser: vi.fn(),
}))

const { getSession } = await import("./auth.server")

const request = new Request("http://localhost/farm")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("getSession", () => {
  it("links the trace of the request to the user and the browser session", async () => {
    mocks.getSession.mockResolvedValue({
      session: { id: "session-1" },
      user: { id: "user-1", email: "test@example.com", firstname: "Test", surname: "User" },
    })

    const session = await getSession(request)

    expect(mocks.setRequestAttributes).toHaveBeenCalledWith({
      "enduser.id": "user-1",
      posthogDistinctId: "user-1",
      "session.id": "session-1",
    })
    expect(session).toMatchObject({ principal_id: "user-1", userName: "Test User", initials: "TU" })
  })

  it("throws a 401 response without a session and records nothing", async () => {
    mocks.getSession.mockResolvedValue(null)

    const error = await getSession(request).catch((thrown: unknown) => thrown)

    expect(error).toBeInstanceOf(Response)
    expect((error as Response).status).toBe(401)
    expect(mocks.setRequestAttributes).not.toHaveBeenCalled()
  })
})
