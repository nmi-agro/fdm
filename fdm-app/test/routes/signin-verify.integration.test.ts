/**
 * The sign-in code action (`signin.verify`): which outcomes of better-auth the user sees as a
 * form message, and which are reported as errors. Only unexpected failures (5xx or a thrown
 * error) are reported; a rejected code is an expected outcome.
 *
 * better-auth's `auth.handler` is replaced per test, so no magic link has to exist.
 *
 * Rejected codes are limited per client IP address; every test signs in from its own synthetic
 * address, and its counter is removed afterwards.
 */
import { rateLimit } from "@nmi-agro/fdm-core"
import { inArray } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest"
import { auth } from "~/lib/auth.server"
import { serverConfig } from "~/lib/config.server"
import { fdm } from "~/lib/fdm.server"
import { failedSignInAttemptKey } from "~/lib/sign-in-attempts.server"
import { loader as authLoader } from "~/routes/api.auth.$"
import { action } from "~/routes/signin.verify"
import { runRoute } from "../helpers"

const CODE = "482913"
const COOKIE = "better-auth.session_token=synthetic-cookie-value"
const SOMETHING_WENT_WRONG =
  "Er is iets misgegaan. Probeer het opnieuw of vraag een nieuwe code aan."
const INVALID_CODE = "Deze code is niet geldig of is verlopen. Vraag een nieuwe code aan."
const TOO_MANY_ATTEMPTS = "Te veel pogingen. Probeer het later opnieuw."
const MAX_FAILED = serverConfig.auth.magic_link_verify.max_failed

/** The rate-limit keys of the client addresses used by the current test. */
const usedKeys = new Set<string>()
let clientIp: string

/** A random address in the benchmarking range 198.18.0.0/15, which is never a real client. */
function syntheticIp() {
  const octet = () => Math.floor(Math.random() * 256)
  return `198.${18 + Math.floor(Math.random() * 2)}.${octet()}.${octet()}`
}

function submitCode(ip = clientIp) {
  const url = new URL("/signin/verify", "http://localhost")
  const request = new Request(url, {
    method: "POST",
    headers: { cookie: COOKIE, "x-forwarded-for": ip },
    body: new URLSearchParams({ code: CODE, redirectTo: "/farm" }),
  })
  usedKeys.add(failedSignInAttemptKey(request))
  return action({
    request,
    url,
    params: {},
    context: {},
  } as unknown as Parameters<typeof action>[0])
}

function mockRejectedCode() {
  return vi.spyOn(auth, "handler").mockResolvedValue(
    new Response(null, {
      status: 302,
      headers: { Location: "/signin?error=INVALID_TOKEN" },
    }),
  )
}

function mockSuccessfulSignIn() {
  return vi
    .spyOn(auth, "handler")
    .mockResolvedValue(new Response(null, { status: 302, headers: { Location: "/farm" } }))
}

async function removeUsedCounters() {
  if (usedKeys.size > 0) {
    await fdm.delete(rateLimit).where(inArray(rateLimit.key, [...usedKeys]))
    usedKeys.clear()
  }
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
    clientIp = syntheticIp()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await removeUsedCounters()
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

  describe("limit on rejected codes", () => {
    it("does not count successful sign-ins, so many users on one network can sign in", async () => {
      mockSuccessfulSignIn()

      for (let i = 0; i < MAX_FAILED + 3; i++) {
        const { status, location } = await runRoute(() => submitCode())
        expect(status).toBe(302)
        expect(location).toBe("/farm")
      }
    })

    it("refuses every attempt once the limit is reached, also a correct code, without asking better-auth", async () => {
      const handler = mockRejectedCode()
      for (let i = 0; i < MAX_FAILED; i++) {
        const { data } = await runRoute(() => submitCode())
        expect(data).toEqual({ errors: { code: INVALID_CODE } })
      }
      expect(handler).toHaveBeenCalledTimes(MAX_FAILED)

      handler.mockRestore()
      const successfulHandler = mockSuccessfulSignIn()
      const { data } = await runRoute(() => submitCode())

      expect(data).toEqual({ errors: { code: TOO_MANY_ATTEMPTS } })
      expect(successfulHandler).not.toHaveBeenCalled()
    })

    it("still lets a successful sign-in through after fewer rejected codes than the limit", async () => {
      const handler = mockRejectedCode()
      for (let i = 0; i < MAX_FAILED - 1; i++) {
        await runRoute(() => submitCode())
      }
      handler.mockRestore()
      mockSuccessfulSignIn()

      for (let i = 0; i < 3; i++) {
        const { status } = await runRoute(() => submitCode())
        expect(status).toBe(302)
      }
    })

    it("counts rejected codes per client address", async () => {
      mockRejectedCode()
      for (let i = 0; i < MAX_FAILED + 1; i++) {
        await runRoute(() => submitCode())
      }
      const { data: blocked } = await runRoute(() => submitCode())
      expect(blocked).toEqual({ errors: { code: TOO_MANY_ATTEMPTS } })

      const { data: otherAddress } = await runRoute(() => submitCode(syntheticIp()))
      expect(otherAddress).toEqual({ errors: { code: INVALID_CODE } })
    })

    it("refuses direct requests to better-auth's verification, which would skip the limit", async () => {
      const handler = mockSuccessfulSignIn()

      for (const path of ["/api/auth/magic-link/verify", "/api/auth/magic-link/verify/"]) {
        const url = new URL(`${path}?token=${CODE}&callbackURL=%2Ffarm`, "http://localhost")
        const { status } = await runRoute(() =>
          authLoader({
            request: new Request(url),
            url,
            params: {},
            context: {},
          } as unknown as Parameters<typeof authLoader>[0]),
        )
        expect(status).toBe(404)
      }
      expect(handler).not.toHaveBeenCalled()
    })

    it("does not count errors or better-auth's own rate limit as rejected codes", async () => {
      const handler = vi
        .spyOn(auth, "handler")
        .mockResolvedValueOnce(new Response(null, { status: 429 }))
        .mockRejectedValueOnce(new Error("Connection terminated"))
      for (let i = 0; i < MAX_FAILED; i++) {
        handler.mockResolvedValueOnce(Response.json({ code: "FAILED" }, { status: 500 }))
      }
      for (let i = 0; i < MAX_FAILED + 2; i++) {
        const { data } = await runRoute(() => submitCode())
        expect(data).not.toEqual({ errors: { code: INVALID_CODE } })
      }
      handler.mockRestore()
      mockSuccessfulSignIn()

      const { status } = await runRoute(() => submitCode())
      expect(status).toBe(302)
    })
  })
})
