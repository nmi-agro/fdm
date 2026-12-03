import type { MiddlewareHandler } from "hono"
import { httpInstrumentationMiddleware } from "@hono/otel"
import {
  ATTR,
  metricHttpMethod,
  outcomeOfStatus,
  recordRequestMetrics,
  setRequestAttributes,
  withRequestState,
} from "@nmi-agro/fdm-otel"
import { createMiddleware } from "hono/factory"
import { routePath } from "hono/route"

/**
 * Middleware that traces each request with OpenTelemetry: one span (kind `SERVER`) per request,
 * named after the method and the matched route, which continues a trace parent from the request
 * headers. Spans further down, such as operations and database queries, add to it. Register it
 * before all other middleware. While tracing is off (see `@nmi-agro/fdm-otel`), the spans
 * are no-ops.
 *
 * With metrics on, each request also records `http.server.request.duration` (through
 * `@hono/otel`) and `fdm.request.db.query_count`, per method and route.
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
      // The number of requests in progress is not recorded; the duration is
      captureActiveRequests: false,
    }),
    createMiddleware((c, next) =>
      withRequestState(async () => {
        await next()
        // The error handler has run by now, so this is the status the client gets
        setRequestAttributes({ [ATTR.OUTCOME]: outcomeOfStatus(c.res.status) })
        recordRequestMetrics({
          "http.request.method": metricHttpMethod(c.req.method),
          "http.route": routePath(c),
        })
      }),
    ),
  ]
}
