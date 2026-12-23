import type { InstrumentationHandlerResult, ServerInstrumentation } from "react-router"
import {
  type Attributes,
  propagation,
  ROOT_CONTEXT,
  type Span,
  SpanStatusCode,
  type TextMapGetter,
} from "@opentelemetry/api"
import { ATTR } from "./attributes"
import { httpServerDuration, metricHttpMethod, recordRequestMetrics } from "./metrics"
import {
  errorTypeOf,
  getTracer,
  outcomeOfStatus,
  recordError,
  setRequestAttributes,
  withRequestSpan,
} from "./span"

type Params = Readonly<Record<string, string | undefined>>

/**
 * Reads a trace parent from the request headers. React Router gives the instrumentation only
 * their `get`, so the header names cannot be listed; the W3C propagators do not need them.
 *
 * @internal
 */
export const headersGetter: TextMapGetter<Pick<Headers, "get">> = {
  get: (carrier, key) => carrier.get(key) ?? undefined,
  keys: () => [],
}

/** Header in which posthog-js sends its session id (option `tracing_headers`). */
const POSTHOG_SESSION_HEADER = "x-posthog-session-id"

/** Route parameters that are recorded on spans. Other parameters are not. */
function paramAttributes(params: Params | undefined): Attributes {
  return {
    [ATTR.FARM_ID]: params?.b_id_farm,
    [ATTR.CALENDAR]: params?.calendar,
  }
}

/**
 * Records the outcome of a loader, action or middleware. React Router reports only a thrown
 * `Error` as an error; a thrown response (a redirect, or `data()` with a status) reaches the
 * instrumentation as a success, without its status. The request span records the status of the
 * response and marks a server error (5xx) as failed.
 */
function recordResult(span: Span, result: InstrumentationHandlerResult): void {
  if (result.status === "error") recordError(span, result.error)
}

/**
 * Creates the React Router server instrumentation of fdm-app. Export it from
 * `entry.server.tsx` as `instrumentations`:
 *
 * ```ts
 * export const instrumentations = [createReactRouterInstrumentation()]
 * ```
 *
 * It opens a request span (kind `SERVER`) per request, named after the method and the matched
 * route pattern, continuing a trace parent from the request headers. Each loader, action and
 * middleware gets a child span named after its route id. The farm id and calendar from the route
 * parameters are set on both. Every span of the request gets the PostHog session id from the
 * `X-POSTHOG-SESSION-ID` header, when the browser sends one. While telemetry is off, the spans
 * are no-ops.
 *
 * With metrics on, every request also records `http.server.request.duration` and
 * `fdm.request.db.query_count` per method and route pattern, also when its trace is not sampled.
 *
 * @returns The instrumentation.
 */
export function createReactRouterInstrumentation(): ServerInstrumentation {
  return {
    handler(handler) {
      handler.instrument({
        async request(handle, { request }) {
          const parent = propagation.extract(ROOT_CONTEXT, request.headers, headersGetter)
          await withRequestSpan(
            request.method,
            { "http.request.method": request.method, [ATTR.CHANNEL]: "app" },
            parent,
            async (span) => {
              // posthog-js sends its session id on the app's own fetches (`tracing_headers`),
              // which links the spans to the session replay; the exporter drops a value that is
              // no UUID
              setRequestAttributes({
                [ATTR.POSTHOG_SESSION_ID]: request.headers.get(POSTHOG_SESSION_HEADER) ?? undefined,
              })
              const start = performance.now()
              const result = await handle()
              // React Router patterns have no leading slash ("farm/:b_id_farm"); http.route has one,
              // as in fdm-api and fdm-mcp
              const pattern = result.meta?.pattern
              const route = pattern === undefined ? undefined : `/${pattern.replace(/^\/+/, "")}`
              span.updateName(route ? `${request.method} ${route}` : request.method)
              span.setAttributes({
                ...(route ? { "http.route": route } : {}),
                ...paramAttributes(result.meta?.params),
                "http.response.status_code": result.statusCode,
                [ATTR.OUTCOME]: outcomeOfStatus(result.statusCode),
              })
              if (result.status === "error") recordError(span, result.error)
              else if (result.statusCode >= 500) span.setStatus({ code: SpanStatusCode.ERROR })

              // Metrics, also for requests whose trace is not sampled
              const routeAttributes = {
                "http.request.method": metricHttpMethod(request.method),
                "http.route": route,
              }
              httpServerDuration.record((performance.now() - start) / 1000, {
                ...routeAttributes,
                "http.response.status_code": result.statusCode,
                // A returned 5xx response failed too, without an exception: its status code is the type
                "error.type":
                  result.status === "error"
                    ? errorTypeOf(result.error)
                    : result.statusCode >= 500
                      ? String(result.statusCode)
                      : undefined,
              })
              recordRequestMetrics(routeAttributes)
            },
          )
        },
      })
    },
    route(route) {
      const run =
        (kind: "loader" | "action" | "middleware") =>
        (handle: () => Promise<InstrumentationHandlerResult>, info: { params: Params }) =>
          getTracer().startActiveSpan(
            `${kind} ${route.id}`,
            { attributes: { [ATTR.ROUTE_ID]: route.id, ...paramAttributes(info.params) } },
            async (span) => {
              setRequestAttributes({
                [ATTR.FARM_ID]: info.params.b_id_farm,
                [ATTR.CALENDAR]: info.params.calendar,
              })
              try {
                recordResult(span, await handle())
              } finally {
                span.end()
              }
            },
          )
      route.instrument({
        loader: run("loader"),
        action: run("action"),
        middleware: run("middleware"),
      })
    },
  }
}
