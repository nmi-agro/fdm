import type { AsyncLocalStorage } from "node:async_hooks"
import {
  type Context,
  context,
  ROOT_CONTEXT,
  type Span,
  SpanKind,
  SpanStatusCode,
  trace,
  type Tracer,
} from "@opentelemetry/api"
import dc from "node:diagnostics_channel"
import { ATTR } from "./attributes"
import { getRequestState, type RequestState } from "./span"

/** What postgres.js publishes on `postgres:query`; see its README. */
export interface PostgresQueryMessage {
  query: string | null
  database?: string
  command?: string | null
  count?: number | null
  host?: string | null
  port?: number | null
  queued: number
  sent: number | null
  firstByte?: number | null
  complete: number | null
  error?: unknown
}

/** What postgres.js publishes on `postgres:transaction`; see its README. */
export interface PostgresTransactionMessage {
  mode?: string
  database?: string
  outcome?: string | null
  error?: unknown
}

interface QuerySpan {
  span: Span
  request: RequestState | undefined
}

/**
 * Subscribes to the diagnostics channels of postgres.js and turns them into spans:
 *
 * - one span (kind `CLIENT`) per query, with the parameterised statement, the command, the number
 *   of rows, the time waiting for a connection (`sent` minus `queued`) and the time in the
 *   database (`complete` minus `sent`). Parameter values are never recorded; postgres.js only
 *   publishes them with `debug: true`.
 * - one span per transaction, with its outcome. With `storage`, the queries of a transaction
 *   become children of the transaction span.
 *
 * Queries are only traced inside a recording span, so background work such as cache writes after
 * a response does not start traces of its own. Each query also adds to the query count and
 * query time of its request (see {@link withRequestState}).
 *
 * @param tracer - The tracer to create the spans with.
 * @param storage - The storage of the active OpenTelemetry context, to bind transactions to.
 * @returns A function that unsubscribes again.
 */
export function subscribeToPostgres(
  tracer: Tracer,
  storage?: AsyncLocalStorage<Context>,
): () => void {
  const querySpans = new WeakMap<object, QuerySpan>()
  const transactionSpans = new WeakMap<object, Span>()

  const queryChannel = dc.tracingChannel<PostgresQueryMessage>("postgres:query")
  const transactionChannel = dc.tracingChannel<PostgresTransactionMessage, Context>(
    "postgres:transaction",
  )

  const queryHandlers = {
    start(message: PostgresQueryMessage) {
      const parentContext = context.active()
      if (!trace.getSpan(parentContext)?.isRecording()) return
      const span = tracer.startSpan(
        message.database ?? "postgresql",
        {
          kind: SpanKind.CLIENT,
          attributes: {
            "db.system.name": "postgresql",
            "db.namespace": message.database,
            "db.query.text": message.query ?? undefined,
          },
        },
        parentContext,
      )
      querySpans.set(message, { span, request: getRequestState(parentContext) })
    },
    error(message: PostgresQueryMessage) {
      const entry = querySpans.get(message)
      if (entry) markFailed(entry.span, message.error)
    },
    asyncEnd(message: PostgresQueryMessage) {
      const entry = querySpans.get(message)
      if (!entry) return
      querySpans.delete(message)
      const complete = message.complete ?? performance.now()
      const sent = message.sent ?? complete
      const waitMs = Math.max(0, sent - message.queued)
      const durationMs = Math.max(0, complete - sent)
      entry.span.setAttributes({
        "db.operation.name": message.command ?? undefined,
        "db.response.returned_rows": message.count ?? undefined,
        "server.address": message.host ?? undefined,
        "server.port": message.port ?? undefined,
        [ATTR.DB_WAIT_MS]: round(waitMs),
        [ATTR.DB_DURATION_MS]: round(durationMs),
      })
      if (message.command)
        entry.span.updateName(`${message.command} ${message.database ?? ""}`.trim())
      entry.span.end()
      if (entry.request) {
        entry.request.queryCount += 1
        entry.request.queryTimeMs += waitMs + durationMs
        entry.request.waitTimeMs += waitMs
      }
    },
  }

  const startTransactionSpan = (message: PostgresTransactionMessage, parentContext: Context) => {
    if (!trace.getSpan(parentContext)?.isRecording()) return undefined
    const span = tracer.startSpan(
      "transaction",
      {
        kind: SpanKind.CLIENT,
        attributes: { "db.system.name": "postgresql", "db.namespace": message.database },
      },
      parentContext,
    )
    transactionSpans.set(message, span)
    return span
  }

  const transactionHandlers = {
    // Without a bound storage the span starts here; with one, in the store transform below
    start(message: PostgresTransactionMessage) {
      if (!storage) startTransactionSpan(message, context.active())
    },
    error(message: PostgresTransactionMessage) {
      const span = transactionSpans.get(message)
      if (span) markFailed(span, message.error)
    },
    asyncEnd(message: PostgresTransactionMessage) {
      const span = transactionSpans.get(message)
      if (!span) return
      transactionSpans.delete(message)
      if (message.outcome) span.setAttribute(ATTR.DB_TRANSACTION_OUTCOME, message.outcome)
      span.end()
    },
  }

  queryChannel.subscribe(queryHandlers)
  transactionChannel.subscribe(transactionHandlers)
  if (storage) {
    transactionChannel.start.bindStore(storage, (message) => {
      const parentContext = storage.getStore() ?? ROOT_CONTEXT
      const span = startTransactionSpan(message, parentContext)
      return span ? trace.setSpan(parentContext, span) : parentContext
    })
  }

  return () => {
    queryChannel.unsubscribe(queryHandlers)
    transactionChannel.unsubscribe(transactionHandlers)
    if (storage) transactionChannel.start.unbindStore(storage)
  }
}

function markFailed(span: Span, error: unknown): void {
  if (typeof error === "object" && error !== null) {
    const { code, name } = error as { code?: unknown; name?: unknown }
    const type = typeof code === "string" ? code : typeof name === "string" ? name : "Error"
    span.setAttribute("error.type", type)
    if (typeof code === "string" && "severity" in error) {
      span.setAttribute("db.response.status_code", code)
    }
  }
  span.setStatus({ code: SpanStatusCode.ERROR })
}

function round(ms: number): number {
  return Math.round(ms * 100) / 100
}
