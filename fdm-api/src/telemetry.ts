import type { MiddlewareHandler } from "hono"
import { httpInstrumentationMiddleware } from "@hono/otel"
import { withRequestState } from "@nmi-agro/fdm-telemetry"
import { createMiddleware } from "hono/factory"

/**
 * Middleware that traces each request with OpenTelemetry: one span (kind `SERVER`) per request,
 * named after the method and the matched route, which continues a trace parent from the request
 * headers. Spans further down, such as operations and database queries, add to it. Register it
 * before all other middleware. While tracing is off (see `@nmi-agro/fdm-telemetry`), the spans
 * are no-ops.
 *
 * @returns The middleware, in the order to register them.
 */
export function requestTelemetry(): MiddlewareHandler[] {
  return [
    httpInstrumentationMiddleware({
      // The query string can hold farm data; the route is recorded as `http.route`
      getUrlFull: (c) => {
        const url = new URL(c.req.url)
        return `${url.origin}${url.pathname}`
      },
      // Request metrics are not exported
      captureActiveRequests: false,
    }),
    createMiddleware((_c, next) => withRequestState(next)),
  ]
}
