import { type Attributes, type Histogram, type MeterProvider, metrics } from "@opentelemetry/api"
import { ATTR } from "./attributes"
import { getRequestState } from "./span"

/** Name of the meter for metrics that FDM records itself. */
export const METER_NAME = "@nmi-agro/fdm-otel"

/**
 * Metric attributes that may be exported. Everything else is removed before a metric leaves the
 * process, including attributes that libraries add.
 *
 * Every attribute value adds a time series, so the list holds only names with a small, fixed set
 * of values: methods, route patterns, status codes, error types, operation and function names,
 * and outcomes. Ids of users, sessions and farms (`enduser.id`, `session.id`,
 * `posthogDistinctId`, `sessionId`, `fdm.farm.id`) are never metric attributes: they would add a
 * series per id and are personal data. Traces carry them instead.
 */
export const METRIC_ATTRIBUTES: ReadonlySet<string> = new Set<string>([
  // Incoming requests (fdm-app, fdm-api and fdm-mcp) and outgoing fetch calls
  "http.request.method",
  "http.route",
  "http.response.status_code",
  "error.type",
  // Host of an outgoing call, such as an external API
  "server.address",
  // Database queries
  "db.system.name",
  "db.operation.name",
  // FDM
  ATTR.OPERATION,
  ATTR.TOOL,
  ATTR.OUTCOME,
  ATTR.CALCULATION_FUNCTION,
  ATTR.CALCULATION_CACHE,
  // Node.js runtime
  "v8js.gc.type",
  "v8js.heap.space.name",
  "nodejs.eventloop.state",
])

/**
 * Bucket boundaries in seconds for the duration of requests, operations and tool calls, as the
 * OpenTelemetry semantic conventions advise for `http.server.request.duration`.
 */
export const REQUEST_DURATION_BUCKETS = [
  0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10,
]

/**
 * Bucket boundaries in seconds for the duration of database queries and the time waiting for a
 * connection, as the OpenTelemetry semantic conventions advise for
 * `db.client.operation.duration`.
 */
export const DATABASE_DURATION_BUCKETS = [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5, 10]

/** Bucket boundaries for the number of database queries of a request. */
const QUERY_COUNT_BUCKETS = [0, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]

const HTTP_METHODS = new Set([
  "CONNECT",
  "DELETE",
  "GET",
  "HEAD",
  "OPTIONS",
  "PATCH",
  "POST",
  "PUT",
  "TRACE",
])

/**
 * The HTTP method as a metric attribute: a known method as it is, anything else as `_OTHER`, as
 * the OpenTelemetry semantic conventions prescribe, so that a client cannot add series.
 *
 * @param method - The method of the request.
 */
export function metricHttpMethod(method: string): string {
  return HTTP_METHODS.has(method) ? method : "_OTHER"
}

/** Options of a histogram created with {@link createHistogram}. */
export interface HistogramOptions {
  /** What the histogram measures. */
  description: string
  /** Unit of the values, such as `s` or `{query}`. */
  unit: string
  /** Upper bounds of the buckets. */
  buckets: number[]
}

/** A histogram that records into the meter provider of the moment. */
export interface LazyHistogram {
  /**
   * Records a value. Only the attributes in {@link METRIC_ATTRIBUTES} are exported.
   *
   * @param value - The value, in the unit of the histogram.
   * @param attributes - Attributes of the value.
   */
  record(value: number, attributes?: Attributes): void
}

/**
 * Creates a histogram of the FDM meter. `@opentelemetry/api` has no stand-in meter that switches
 * to the real one later, so an instrument created before {@link initTelemetry} would record
 * nothing. This histogram looks up the meter provider when it records and creates its instrument
 * again when the provider has changed. While metrics are off it records nothing.
 *
 * @param name - Name of the metric, such as `fdm.operation.duration`.
 * @param options - Description, unit and bucket boundaries.
 * @returns The histogram.
 * @example
 * ```ts
 * const toolDuration = createHistogram("fdm.tool.duration", {
 *   description: "Duration of MCP tool calls",
 *   unit: "s",
 *   buckets: REQUEST_DURATION_BUCKETS,
 * })
 * toolDuration.record(0.12, { [ATTR.TOOL]: "list_farms", [ATTR.OUTCOME]: "ok" })
 * ```
 */
export function createHistogram(name: string, options: HistogramOptions): LazyHistogram {
  let provider: MeterProvider | undefined
  let histogram: Histogram | undefined
  return {
    record(value, attributes) {
      const current = metrics.getMeterProvider()
      if (current !== provider || !histogram) {
        provider = current
        histogram = current.getMeter(METER_NAME).createHistogram(name, {
          description: options.description,
          unit: options.unit,
          advice: { explicitBucketBoundaries: options.buckets },
        })
      }
      histogram.record(value, definedAttributes(attributes))
    },
  }
}

/** The attributes without those that are `undefined`, which would otherwise form series of their own. */
function definedAttributes(attributes: Attributes | undefined): Attributes {
  const defined: Attributes = {}
  for (const [key, value] of Object.entries(attributes ?? {})) {
    if (value !== undefined) defined[key] = value
  }
  return defined
}

/** Duration of the requests that fdm-app handles (fdm-api and fdm-mcp record theirs with `@hono/otel`). */
export const httpServerDuration = createHistogram("http.server.request.duration", {
  description: "Duration of HTTP server requests",
  unit: "s",
  buckets: REQUEST_DURATION_BUCKETS,
})

/** Time that database queries took in the database, after they were sent. */
export const databaseOperationDuration = createHistogram("db.client.operation.duration", {
  description: "Duration of database queries, from sending the query to its last row",
  unit: "s",
  buckets: DATABASE_DURATION_BUCKETS,
})

/** Time that database queries waited for a connection of the pool before they were sent. */
export const databaseConnectionWait = createHistogram("db.client.connection.wait_time", {
  description: "Time that database queries waited for a connection",
  unit: "s",
  buckets: DATABASE_DURATION_BUCKETS,
})

/** Number of database queries per request. */
const requestQueryCount = createHistogram("fdm.request.db.query_count", {
  description: "Number of database queries that ran for a request",
  unit: "{query}",
  buckets: QUERY_COUNT_BUCKETS,
})

/**
 * Records the database use of the current request: the number of queries, per route. A route
 * that runs many queries per request, such as one query per field, shows up here. Call it at the
 * end of the request, inside {@link withRequestState}; outside a request it does nothing.
 *
 * @param attributes - The method and route of the request.
 */
export function recordRequestMetrics(attributes: Attributes): void {
  const state = getRequestState()
  if (state) requestQueryCount.record(state.queryCount, attributes)
}
