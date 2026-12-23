import type { Attributes } from "@opentelemetry/api"

/**
 * Names of the span attributes that FDM sets itself.
 *
 * Standard names from the OpenTelemetry semantic conventions are used where one exists
 * (`enduser.id`, `session.id`, `http.route`); the others are prefixed with `fdm.`.
 */
export const ATTR = {
  /** Service that handled the request: `app`, `api` or `mcp`. */
  CHANNEL: "fdm.channel",
  /** The principal (user) on whose behalf the request runs. */
  PRINCIPAL_ID: "enduser.id",
  /** The authentication session of the browser (fdm-app only). */
  SESSION_ID: "session.id",
  /**
   * The principal as PostHog's distinct id, which FDM identifies users by in PostHog. PostHog
   * links a trace to a person through this attribute.
   */
  POSTHOG_DISTINCT_ID: "posthogDistinctId",
  /**
   * The PostHog session of the browser (fdm-app only), from the `X-POSTHOG-SESSION-ID` header
   * that posthog-js adds to the app's own requests. PostHog links a trace to a session replay
   * through this attribute.
   */
  POSTHOG_SESSION_ID: "sessionId",
  /** React Router route id of a loader, action or middleware. */
  ROUTE_ID: "fdm.route.id",
  /** Matched route pattern, such as `/farm/:b_id_farm/:calendar/field`. */
  HTTP_ROUTE: "http.route",
  /** Name of the fdm-api operation, such as `getFarm`. */
  OPERATION: "fdm.operation",
  /** Name of the MCP tool. */
  TOOL: "fdm.tool",
  /** Farm the request is about. */
  FARM_ID: "fdm.farm.id",
  /** Calendar year of the request (fdm-app), such as `2025` or `all`. */
  CALENDAR: "fdm.calendar",
  /** Number of fields that a request or calculation covers. */
  FIELD_COUNT: "fdm.field_count",
  /** Outcome of a request, operation or tool call: `ok`, `client_error`, `error` or `rate_limited`. */
  OUTCOME: "fdm.outcome",
  /** Number of database queries that ran for the request. */
  DB_QUERY_COUNT: "fdm.db.query_count",
  /** Total time of the database queries of the request, waiting for a connection included, in ms. */
  DB_QUERY_TIME_MS: "fdm.db.query_time_ms",
  /** Total time that the queries of the request waited for a connection, in ms. */
  DB_WAIT_TIME_MS: "fdm.db.wait_time_ms",
  /** Time that a query waited for a connection before it was sent (`sent` minus `queued`), in ms. */
  DB_WAIT_MS: "fdm.db.wait_ms",
  /** Time that a query took in the database (`complete` minus `sent`), in ms. */
  DB_DURATION_MS: "fdm.db.duration_ms",
  /** Outcome of a transaction: `commit`, `rollback` or `prepare`. */
  DB_TRANSACTION_OUTCOME: "fdm.db.transaction.outcome",
  /** Name of a cached calculation function. */
  CALCULATION_FUNCTION: "fdm.calculation.function",
  /** Version of the calculator that computed or cached the result. */
  CALCULATION_VERSION: "fdm.calculation.version",
  /** Whether the result came from the cache: `hit`, `miss` or, for a batch, `partial`. */
  CALCULATION_CACHE: "fdm.calculation.cache",
  /** Number of inputs in a batch calculation. */
  CALCULATION_BATCH_SIZE: "fdm.calculation.batch_size",
  /** Number of inputs in a batch that were read from the cache. */
  CALCULATION_CACHE_HITS: "fdm.calculation.cache_hits",
  /** Number of inputs in a batch that were calculated. */
  CALCULATION_CACHE_MISSES: "fdm.calculation.cache_misses",
  /** Whether a calculated result can be used (and cached): not empty. */
  CALCULATION_RESULT_USABLE: "fdm.calculation.result_usable",
  /** What a timed block of work is, such as `norms` or `balance`. */
  BLOCK: "fdm.block",
} as const

/**
 * Span attributes that may be exported. Everything else is removed before a span leaves the
 * process, so a new attribute is only exported once it is added here.
 *
 * The list holds identifiers, names of code paths, counts, durations and status codes. It never
 * holds query parameters, request or response bodies, calculation inputs, names, e-mail
 * addresses, coordinates or full URLs (`url.full`, `url.query`), which can contain any of those.
 * SQL is exported as the parameterised statement (`db.query.text`): values are sent separately
 * as parameters and are not part of it.
 */
export const ALLOWED_ATTRIBUTES: ReadonlySet<string> = new Set<string>([
  ...Object.values(ATTR),
  // HTTP, incoming and outgoing
  "http.request.method",
  "http.request.method_original",
  "http.response.status_code",
  "http.route",
  "server.address",
  "server.port",
  "url.scheme",
  "network.protocol.version",
  "error.type",
  // Database
  "db.system.name",
  "db.namespace",
  "db.query.text",
  "db.operation.name",
  "db.collection.name",
  "db.response.returned_rows",
  "db.response.status_code",
  // Authentication spans of better-auth
  "better_auth.operation_id",
  "better_auth.hook.type",
  "better_auth.context",
  // Exception events: only the type, as the message and stack can contain values
  "exception.type",
])

/**
 * Attributes that, set with `setRequestAttributes`, go on every span of the request and not only
 * on the request span. PostHog links a span to a person and a session replay through these.
 */
export const TRACE_ATTRIBUTES: ReadonlySet<string> = new Set<string>([
  ATTR.POSTHOG_DISTINCT_ID,
  ATTR.POSTHOG_SESSION_ID,
])

/**
 * The shape that values of attributes taken from a URL or request input must have. These values
 * come from the user, so a value of another shape (such as an e-mail address typed into the URL)
 * is dropped instead of exported.
 */
const VALUE_PATTERNS: ReadonlyMap<string, RegExp> = new Map([
  // An id as createId() of fdm-core makes it: 16 characters of its alphabet without lookalikes
  [ATTR.FARM_ID, /^[6-9BCDFGHJKLMNPQRTWbcdfghjkmnpqrtwza]{16}$/],
  // A calendar year or `all`
  [ATTR.CALENDAR, /^(?:\d{4}|all)$/],
  // A session id as posthog-js makes it: a UUID
  [ATTR.POSTHOG_SESSION_ID, /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i],
])

/**
 * The attributes that identify the principal of a request: `enduser.id`, and the same id as
 * `posthogDistinctId`, so that PostHog can link the trace to the person.
 *
 * @param principalId - The id of the principal (user) on whose behalf the request runs.
 * @returns The attributes to set on a span.
 */
export function principalAttributes(principalId: string): Record<string, string> {
  return { [ATTR.PRINCIPAL_ID]: principalId, [ATTR.POSTHOG_DISTINCT_ID]: principalId }
}

/**
 * Returns the attributes whose keys are in {@link ALLOWED_ATTRIBUTES}. The farm id and calendar
 * are also dropped when their value does not look like an id or a calendar year.
 *
 * @param attributes - The attributes of a span or span event.
 * @returns A new object with only the allowed attributes.
 */
export function filterAttributes(attributes: Attributes): Attributes {
  const allowed: Attributes = {}
  for (const [key, value] of Object.entries(attributes)) {
    if (!ALLOWED_ATTRIBUTES.has(key)) continue
    const pattern = VALUE_PATTERNS.get(key)
    if (pattern && !(typeof value === "string" && pattern.test(value))) continue
    allowed[key] = value
  }
  return allowed
}
