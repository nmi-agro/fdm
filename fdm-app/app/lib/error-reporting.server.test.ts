import type { RouterContextProvider } from "react-router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { reportError } from "~/lib/error"
import {
  reportUnreportedServerErrors,
  UnreportedServerErrorResponse,
} from "~/lib/error-reporting.server"

const sentry = vi.hoisted(() => ({
  captureException: vi.fn(),
  getClient: vi.fn(() => ({})),
}))

vi.mock("@sentry/react-router", () => sentry)

function run(handler: () => Promise<Response>, request = new Request("http://localhost/farm")) {
  return reportUnreportedServerErrors(
    {
      request,
      url: new URL(request.url),
      // React Router passes the pattern without a leading slash
      pattern: "farm",
      params: {},
      context: {} as Readonly<RouterContextProvider>,
    },
    handler,
  )
}

describe("reportUnreportedServerErrors", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    sentry.captureException.mockClear()
  })

  it("reports a returned 5xx response once", async () => {
    const response = await run(async () => new Response("Internal Server Error", { status: 500 }))

    expect(response?.status).toBe(500)
    expect(sentry.captureException).toHaveBeenCalledTimes(1)
    const [error, hint] = sentry.captureException.mock.calls[0]
    expect(error).toBeInstanceOf(UnreportedServerErrorResponse)
    expect(error.message).toBe("GET /farm responded with status 500")
    expect(hint.tags.scope).toBe("response")
    expect(hint.extra).toMatchObject({ status: 500, method: "GET", route: "/farm" })
    // Grouped per route and status, not by the shared stack of the middleware
    expect(hint.fingerprint).toEqual(["unreported-server-error-response", "GET", "/farm", "500"])
  })

  it("does not report a 5xx again when the request already reported an error", async () => {
    await run(async () => {
      // Like handleActionError, or handleError for a thrown error
      await Promise.resolve()
      reportError(new Error("Database unavailable"), { scope: "action" })
      return new Response(null, { status: 500 })
    })

    expect(sentry.captureException).toHaveBeenCalledTimes(1)
    expect(sentry.captureException.mock.calls[0][0].message).toBe("Database unavailable")
  })

  it("keeps the reports of concurrent requests apart", async () => {
    let release: () => void = () => {}
    const blocked = new Promise<void>((resolve) => {
      release = resolve
    })

    const reporting = run(async () => {
      reportError(new Error("Reported"), { scope: "action" })
      await blocked
      return new Response(null, { status: 500 })
    })
    const silent = run(async () => {
      await blocked
      return new Response(null, { status: 501 })
    })
    release()
    await Promise.all([reporting, silent])

    expect(sentry.captureException).toHaveBeenCalledTimes(2)
    const messages = sentry.captureException.mock.calls.map(([error]) => error.message)
    expect(messages).toEqual(
      expect.arrayContaining(["Reported", "GET /farm responded with status 501"]),
    )
  })

  // 4xx are expected outcomes; 502, 503 and 504 mean another service failed
  it.each([200, 302, 400, 403, 404, 502, 503, 504])(
    "does not report a %i response",
    async (status) => {
      await run(async () => new Response(null, { status }))

      expect(sentry.captureException).not.toHaveBeenCalled()
    },
  )

  it("does not report the response of an aborted request", async () => {
    const controller = new AbortController()
    const request = new Request("http://localhost/farm", { signal: controller.signal })
    controller.abort()

    await run(async () => new Response(null, { status: 500 }), request)

    expect(sentry.captureException).not.toHaveBeenCalled()
  })
})
