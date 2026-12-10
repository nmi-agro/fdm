import type { MiddlewareFunction } from "react-router"
import { AsyncLocalStorage } from "node:async_hooks"
import { reportError, setReportErrorListener } from "~/lib/error"

/** Per request: whether {@link reportError} ran while the request was handled. */
const requestReports = new AsyncLocalStorage<{ reported: boolean }>()

setReportErrorListener(() => {
  const state = requestReports.getStore()
  if (state) state.reported = true
})

/**
 * The error reported for a 5xx response that a loader or action returned without reporting an
 * error itself.
 */
export class UnreportedServerErrorResponse extends Error {
  override name = "UnreportedServerErrorResponse"
}

/** Bad Gateway, Service Unavailable and Gateway Timeout: another service failed, not the app. */
const UPSTREAM_FAILURE_STATUSES = new Set([502, 503, 504])

/**
 * Server middleware that reports a 5xx response to Sentry when nothing else reported an error
 * while the request was handled.
 *
 * Thrown errors reach Sentry through `handleError` in `entry.server.tsx`, and the error helpers
 * (`handleLoaderError`, `handleActionError`) call {@link reportError} themselves. A loader or
 * action that *returns* a 5xx `Response`, for example one passed on from another library, is
 * seen by neither: React Router treats it as data. This middleware closes that gap, and reports
 * each such response once. 4xx responses are expected outcomes and are never reported, and
 * neither are 502, 503 and 504: they signal that another service is down or slow, which the app
 * cannot fix.
 *
 * Register it first in the root route's `middleware`, so it wraps every other middleware.
 */
export const reportUnreportedServerErrors: MiddlewareFunction<Response> = async (
  { request, pattern },
  next,
) => {
  const state = { reported: false }
  const response = await requestReports.run(state, () => next())

  if (
    response.status >= 500 &&
    !UPSTREAM_FAILURE_STATUSES.has(response.status) &&
    !state.reported &&
    !request.signal.aborted
  ) {
    // The route pattern (not the URL), so that Sentry groups the reports per route
    const route = pattern.startsWith("/") ? pattern : `/${pattern}`
    reportError(
      new UnreportedServerErrorResponse(
        `${request.method} ${route} responded with status ${response.status}`,
      ),
      { scope: "response" },
      { status: response.status, method: request.method, route },
    )
  }

  return response
}
