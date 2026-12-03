import type { InstrumentationHandlerResult, ServerInstrumentation } from "react-router"
import {
  type Attributes,
  propagation,
  ROOT_CONTEXT,
  type Span,
  SpanStatusCode,
} from "@opentelemetry/api"
import { ATTR } from "./attributes"
import {
  getTracer,
  outcomeOfStatus,
  recordError,
  setRequestAttributes,
  withRequestSpan,
} from "./span"

type Params = Readonly<Record<string, string | undefined>>

/** Route parameters that are recorded on spans. Other parameters are not. */
function paramAttributes(params: Params | undefined): Attributes {
  return {
    [ATTR.FARM_ID]: params?.b_id_farm,
    [ATTR.CALENDAR]: params?.calendar,
  }
}

/**
 * The status of a thrown response: a `Response`, the result of `data(value, { status })` or a
 * route error response. Anything else is an unexpected error, without a status.
 */
function statusOfThrown(error: unknown): number | undefined {
  if (error instanceof Response) return error.status
  if (typeof error !== "object" || error === null) return undefined
  const thrown = error as { type?: unknown; init?: { status?: unknown } | null; status?: unknown }
  // data(): a DataWithResponseInit, which has no status without an init
  if (thrown.type === "DataWithResponseInit") {
    return typeof thrown.init?.status === "number" ? thrown.init.status : 200
  }
  // A route error response, such as a 404 for an unknown route
  if (typeof thrown.status === "number" && "statusText" in thrown && !(error instanceof Error)) {
    return thrown.status
  }
  return undefined
}

/**
 * Records the outcome of a loader, action or middleware. A thrown redirect is a normal outcome,
 * and a thrown client error (4xx) is an outcome of the request rather than a failure of the
 * service; only a server error (5xx) or an unexpected exception marks the span as failed.
 */
function recordResult(span: Span, result: InstrumentationHandlerResult): void {
  if (result.status !== "error") return
  const error: unknown = result.error
  const status = statusOfThrown(error)
  if (status === undefined) {
    recordError(span, error)
    return
  }
  span.setAttribute("http.response.status_code", status)
  if (status >= 500) span.setStatus({ code: SpanStatusCode.ERROR })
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
 * parameters are set on both. While telemetry is off, the spans are no-ops.
 *
 * @returns The instrumentation.
 */
export function createReactRouterInstrumentation(): ServerInstrumentation {
  return {
    handler(handler) {
      handler.instrument({
        async request(handle, { request }) {
          const parent = propagation.extract(ROOT_CONTEXT, request.headers, {
            get: (carrier, key) => carrier.get(key) ?? undefined,
            keys: () => [],
          })
          await withRequestSpan(
            request.method,
            { "http.request.method": request.method, [ATTR.CHANNEL]: "app" },
            parent,
            async (span) => {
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
