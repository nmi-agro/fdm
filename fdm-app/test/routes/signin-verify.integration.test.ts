/**
 * The sign-in code action (`signin.verify`): which outcomes of better-auth the user sees as a
 * form message, and which are reported as errors. Only unexpected failures (5xx or a thrown
 * error) are reported; a rejected code is an expected outcome.
 *
 * better-auth's `auth.handler` is replaced per test, so no magic link has to exist.
 */
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest"
import { auth } from "~/lib/auth.server"
import { action } from "~/routes/signin.verify"
import { runRoute } from "../helpers"

const CODE = "482913"
const COOKIE = "better-auth.session_token=synthetic-cookie-value"
const SOMETHING_WENT_WRONG =
  "Er is iets misgegaan. Probeer het opnieuw of vraag een nieuwe code aan."
const INVALID_CODE = "Deze code is niet geldig of is verlopen. Vraag een nieuwe code aan."

function submitCode() {
  const url = new URL("/signin/verify", "http://localhost")
  return action({
    request: new Request(url, {
      method: "POST",
      headers: { cookie: COOKIE },
      body: new URLSearchParams({ code: CODE, redirectTo: "/farm" }),
    }),
    url,
    params: {},
    context: {},
  } as unknown as Parameters<typeof action>[0])
}

/** The lines that `reportError` logged: the first argument starts with "Error (code:". */
function reportedErrors(consoleError: MockInstance<typeof console.error>) {
  return consoleError.mock.calls.filter(
    ([first]) => typeof first === "string" && first.startsWith("Error (code:"),
  )
}

describe("sign-in code action", () => {
  let consoleError: MockInstance<typeof console.error>

  beforeEach(() => {
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("shows the generic message for a 5xx from better-auth and reports it once, without the code or headers", async () => {
    vi.spyOn(auth, "handler").mockResolvedValue(
      Response.json(
        {
          code: "FAILED_TO_CREATE_SESSION",
          message: "Failed to create session for user@example.com",
        },
        { status: 500 },
      ),
    )

    const { status, data } = await runRoute(submitCode)

    expect(status).toBe(200)
    expect(data).toEqual({ errors: { code: SOMETHING_WENT_WRONG } })

    const reports = reportedErrors(consoleError)
    expect(reports).toHaveLength(1)
    const [, error, context] = reports[0]
    expect((error as Error).message).toBe("Sign-in code verification responded with status 500")
    expect(context).toEqual({ status: 500, code: "FAILED_TO_CREATE_SESSION" })

    const logged = JSON.stringify(reports, (_key, value: unknown) =>
      value instanceof Error ? value.message : value,
    )
    expect(logged).not.toContain(CODE)
    expect(logged).not.toContain("user@example.com")
    expect(logged).not.toContain("synthetic-cookie-value")
  })

  it("shows the generic message for a 5xx without a JSON body and reports it", async () => {
    vi.spyOn(auth, "handler").mockResolvedValue(
      new Response("Service Unavailable", { status: 503 }),
    )

    const { data } = await runRoute(submitCode)

    expect(data).toEqual({ errors: { code: SOMETHING_WENT_WRONG } })
    const reports = reportedErrors(consoleError)
    expect(reports).toHaveLength(1)
    expect(reports[0][2]).toEqual({ status: 503, code: undefined })
  })

  it("reports an error thrown by better-auth", async () => {
    vi.spyOn(auth, "handler").mockRejectedValue(new Error("Connection terminated"))

    const { data } = await runRoute(submitCode)

    expect(data).toEqual({ errors: { code: SOMETHING_WENT_WRONG } })
    expect(reportedErrors(consoleError)).toHaveLength(1)
  })

  it("shows the invalid-code message for a rejected code, without reporting it", async () => {
    vi.spyOn(auth, "handler").mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { Location: "/signin?error=INVALID_TOKEN" },
      }),
    )

    const { data } = await runRoute(submitCode)

    expect(data).toEqual({ errors: { code: INVALID_CODE } })
    expect(reportedErrors(consoleError)).toHaveLength(0)
  })

  it("does not report a 4xx from better-auth", async () => {
    vi.spyOn(auth, "handler").mockResolvedValue(
      Response.json({ error: "Invalid token" }, { status: 400 }),
    )

    const { data } = await runRoute(submitCode)

    expect(data).toEqual({ errors: { code: INVALID_CODE } })
    expect(reportedErrors(consoleError)).toHaveLength(0)
  })

  it("shows the rate-limit message for a 429, without reporting it", async () => {
    vi.spyOn(auth, "handler").mockResolvedValue(new Response(null, { status: 429 }))

    const { data } = await runRoute(submitCode)

    expect(data).toEqual({ errors: { code: "Te veel pogingen. Probeer het later opnieuw." } })
    expect(reportedErrors(consoleError)).toHaveLength(0)
  })

  it("passes a successful sign-in redirect on to the browser", async () => {
    vi.spyOn(auth, "handler").mockResolvedValue(
      new Response(null, { status: 302, headers: { Location: "/farm" } }),
    )

    const { status, location } = await runRoute(submitCode)

    expect(status).toBe(302)
    expect(location).toBe("/farm")
    expect(consoleError).not.toHaveBeenCalled()
  })
})
