/**
 * The sign-out action (`logout`): it ends the session in the database, expires the session cookie
 * and always lands on the sign-in page, also when better-auth fails.
 */
import { createHmac } from "node:crypto"
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest"
import { auth } from "~/lib/auth.server"
import { action } from "~/routes/logout"
import { seedUserWithFarm, TEST_ORIGIN } from "../helpers"

/** Signs out with the given `Cookie` header and returns the response. */
async function signOut(cookie?: string): Promise<Response> {
  const url = new URL("/logout", TEST_ORIGIN)
  const result = await action({
    request: new Request(url, { method: "POST", headers: cookie ? { cookie } : {} }),
    url,
    params: {},
    context: {},
  } as unknown as Parameters<typeof action>[0])
  expect(result).toBeInstanceOf(Response)
  return result
}

/** Asserts the redirect to the sign-in page that expires the session cookie. */
async function expectSignedOut(response: Response) {
  expect(response.status).toBe(302)
  expect(response.headers.get("Location")).toBe("/signin")
  expect(response.headers.get("Clear-Site-Data")).toBe('"cache"')
  const { name } = (await auth.$context).authCookies.sessionToken
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(`${name}=;`))
  expect(cookie).toMatch(/Max-Age=0/i)
  expect(cookie).toMatch(/Path=\//i)
}

describe("sign-out action", () => {
  let consoleError: MockInstance<typeof console.error>

  /** The errors that `reportError` logged. */
  const reportedErrors = () =>
    consoleError.mock.calls
      .filter(([first]) => typeof first === "string" && first.startsWith("Error (code:"))
      .map(([, error]) => (error as Error).message)

  beforeEach(() => {
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("ends the session and expires its cookie", async () => {
    const { user } = await seedUserWithFarm("logout")
    const context = await auth.$context
    const { token } = await context.internalAdapter.createSession(user.id)
    const signature = createHmac("sha256", context.secret).update(token).digest("base64")
    const cookie = `${context.authCookies.sessionToken.name}=${encodeURIComponent(`${token}.${signature}`)}`
    const headers = new Headers({ cookie })
    expect((await auth.api.getSession({ headers }))?.user.id).toBe(user.id)

    await expectSignedOut(await signOut(cookie))

    expect(await auth.api.getSession({ headers })).toBeNull()
    expect(reportedErrors()).toEqual([])
  })

  it.each([undefined, "better-auth.session_token=invalid"])(
    "lands on the sign-in page without a valid session (cookie: %s)",
    async (cookie) => {
      await expectSignedOut(await signOut(cookie))
      expect(reportedErrors()).toEqual([])
    },
  )

  it("expires the cookie and reports the error when better-auth throws", async () => {
    vi.spyOn(auth.api, "signOut").mockRejectedValue(new Error("Connection terminated"))

    await expectSignedOut(await signOut())

    expect(reportedErrors()).toEqual(["Connection terminated"])
  })

  it("expires the cookie and reports the error when better-auth responds with an error", async () => {
    vi.spyOn(auth.api, "signOut").mockResolvedValue(new Response(null, { status: 500 }) as never)

    await expectSignedOut(await signOut())

    expect(reportedErrors()).toEqual(["Sign-out responded with status 500"])
  })
})
