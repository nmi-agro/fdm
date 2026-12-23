import {
  type Attributes,
  type Context,
  context,
  INVALID_SPAN_CONTEXT,
  type Span,
  SpanKind,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api"
import { ATTR, TRACE_ATTRIBUTES } from "./attributes"

/** Name of the tracer for spans that FDM creates itself. */
export const TRACER_NAME = "@nmi-agro/fdm-otel"

/** The tracer for spans that FDM creates itself. A no-op tracer until telemetry is initialised. */
export function getTracer() {
  return trace.getTracer(TRACER_NAME)
}

/**
 * What is measured for one request: its span, and the database time of all queries that ran for
 * it. Kept in the context, so code deeper in the call tree can add to it.
 */
export interface RequestState {
  /** The span of the request; a non-recording span when the trace is not sampled. */
  span: Span
  /**
   * Attributes that every span of the request gets, not only the request span: those named in
   * {@link TRACE_ATTRIBUTES}, such as the PostHog distinct id and session id.
   */
  traceAttributes: Attributes
  /** Number of database queries that ran for the request. */
  queryCount: number
  /** Total time of those queries, waiting for a connection included, in ms. */
  queryTimeMs: number
  /** Total time that those queries waited for a connection, in ms. */
  waitTimeMs: number
}

// A registered symbol, so that two copies of this module share the request state
const REQUEST_STATE_KEY = Symbol.for("@nmi-agro/fdm-otel.request")

/**
 * Returns the state of the request that `ctx` belongs to, if any.
 *
 * @param ctx - The context to look in; the active context by default.
 */
export function getRequestState(ctx: Context = context.active()): RequestState | undefined {
  return ctx.getValue(REQUEST_STATE_KEY) as RequestState | undefined
}

/**
 * Makes the active span the request span of `fn`: spans and queries inside `fn` can add to it
 * with {@link setRequestAttributes}, and once `fn` settles the span gets the number and total
 * time of the database queries that ran for it. The queries are also counted when the trace is
 * not sampled or tracing is off, for the metrics (see {@link recordRequestMetrics}).
 *
 * @param fn - The request handling.
 * @returns The result of `fn`.
 */
export async function withRequestState<T>(fn: () => Promise<T>): Promise<T> {
  const span = trace.getActiveSpan() ?? trace.wrapSpanContext(INVALID_SPAN_CONTEXT)
  const state: RequestState = {
    span,
    traceAttributes: {},
    queryCount: 0,
    queryTimeMs: 0,
    waitTimeMs: 0,
  }
  try {
    return await context.with(context.active().setValue(REQUEST_STATE_KEY, state), fn)
  } finally {
    span.setAttributes({
      [ATTR.DB_QUERY_COUNT]: state.queryCount,
      [ATTR.DB_QUERY_TIME_MS]: Math.round(state.queryTimeMs),
      [ATTR.DB_WAIT_TIME_MS]: Math.round(state.waitTimeMs),
    })
  }
}

/**
 * Sets attributes on the span of the current request, such as the principal or the farm.
 * Attributes named in {@link TRACE_ATTRIBUTES} also go on every other span of the request, also
 * on spans that ended before they were set. Does nothing outside a request or while telemetry is
 * off.
 *
 * @param attributes - The attributes to set; `undefined` values are skipped.
 */
export function setRequestAttributes(
  attributes: Record<string, string | number | boolean | undefined>,
): void {
  const state = getRequestState()
  if (!state) return
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined) continue
    state.span.setAttribute(key, value)
    if (TRACE_ATTRIBUTES.has(key)) state.traceAttributes[key] = value
  }
}

/**
 * Runs `fn` in a new active span. The span ends when `fn` settles; a failure is recorded on the
 * span and passed on unchanged. While telemetry is off the span is a no-op.
 *
 * @param name - Name of the span, such as `calculation getNitrogenBalance`.
 * @param attributes - Attributes of the span. Only the names in {@link ALLOWED_ATTRIBUTES} are exported.
 * @param fn - The work. It receives the span, to add attributes once they are known.
 * @returns The result of `fn`.
 * @example
 * ```ts
 * const norms = await withSpan("norms", { [ATTR.FIELD_COUNT]: fields.length }, () =>
 *   getFarmNorms(fdm, fields),
 * )
 * ```
 */
export function withSpan<T>(
  name: string,
  attributes: Attributes,
  fn: (span: Span) => T | Promise<T>,
): Promise<T> {
  return getTracer().startActiveSpan(name, { attributes }, async (span) => {
    try {
      return await fn(span)
    } catch (error) {
      recordError(span, error)
      throw error
    } finally {
      span.end()
    }
  })
}

/**
 * Starts a request span (kind `SERVER`) as a child of `parent`, runs `fn` in it with
 * {@link withRequestState}, and ends the span when `fn` settles.
 *
 * @param name - Initial name of the span; update it once the route is known.
 * @param attributes - Attributes of the span.
 * @param parent - The context to start from, for example with a trace parent extracted from the request headers.
 * @param fn - The request handling. It receives the span.
 * @returns The result of `fn`.
 */
export function withRequestSpan<T>(
  name: string,
  attributes: Attributes,
  parent: Context,
  fn: (span: Span) => Promise<T>,
): Promise<T> {
  return getTracer().startActiveSpan(
    name,
    { kind: SpanKind.SERVER, attributes },
    parent,
    async (span) => {
      try {
        return await withRequestState(() => fn(span))
      } catch (error) {
        recordError(span, error)
        throw error
      } finally {
        span.end()
      }
    },
  )
}

/**
 * Marks `span` as failed with `error`. The type of the error is recorded as `error.type`; the
 * message is exported only if the attribute allowlist allows it, which it does not.
 *
 * @param span - The span to mark.
 * @param error - What was thrown.
 */
export function recordError(span: Span, error: unknown): void {
  span.setAttribute("error.type", errorTypeOf(error))
  if (error instanceof Error) span.recordException(error)
  span.setStatus({ code: SpanStatusCode.ERROR })
}

/**
 * The value of `error.type` for what was thrown: the name of an `Error`, such as `RangeError`, or
 * else the type of the value.
 *
 * @param error - What was thrown.
 */
export function errorTypeOf(error: unknown): string {
  return error instanceof Error ? error.name || error.constructor.name : typeof error
}

/**
 * Maps an HTTP status code to the value of {@link ATTR.OUTCOME}.
 *
 * @param status - The HTTP status code of the response.
 */
export function outcomeOfStatus(status: number): "ok" | "client_error" | "error" | "rate_limited" {
  if (status === 429) return "rate_limited"
  if (status >= 500) return "error"
  if (status >= 400) return "client_error"
  return "ok"
}
