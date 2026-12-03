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
import { databaseConnectionWait, databaseOperationDuration } from "./metrics"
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

interface QueryEntry {
  span: Span | undefined
  request: RequestState | undefined
}

/**
 * Subscribes to the diagnostics channels of postgres.js and turns them into spans and metrics:
 *
 * - one span (kind `CLIENT`) per query, with the parameterised statement, the command, the number
 *   of rows, the time waiting for a connection (`sent` minus `queued`) and the time in the
 *   database (`complete` minus `sent`). Parameter values are never recorded; postgres.js only
 *   publishes them with `debug: true`.
 * - one span per transaction, with its outcome. With `storage`, the queries of a transaction
 *   become children of the transaction span.
 * - the metrics `db.client.operation.duration` and `db.client.connection.wait_time` for every
 *   query, per command.
 *
 * Queries are only traced inside a recording span, so background work such as cache writes after
 * a response does not start traces of its own; the metrics count every query. Each query also
 * adds to the query count and query time of its request (see {@link withRequestState}).
 *
 * @param tracer - The tracer to create the spans with.
 * @param storage - The storage of the active OpenTelemetry context, to bind transactions to.
 * @returns A function that unsubscribes again.
 */
export function subscribeToPostgres(
  tracer: Tracer,
  storage?: AsyncLocalStorage<Context>,
): () => void {
  const queries = new WeakMap<object, QueryEntry>()
  const transactionSpans = new WeakMap<object, Span>()

  const queryChannel = dc.tracingChannel<PostgresQueryMessage>("postgres:query")
  const transactionChannel = dc.tracingChannel<PostgresTransactionMessage, Context>(
    "postgres:transaction",
  )

  const queryHandlers = {
    start(message: PostgresQueryMessage) {
      const parentContext = context.active()
      const span = trace.getSpan(parentContext)?.isRecording()
        ? tracer.startSpan(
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
        : undefined
      queries.set(message, { span, request: getRequestState(parentContext) })
    },
    error(message: PostgresQueryMessage) {
      const span = queries.get(message)?.span
      if (span) markFailed(span, message.error)
    },
    asyncEnd(message: PostgresQueryMessage) {
      const entry = queries.get(message)
      if (!entry) return
      queries.delete(message)
      const complete = message.complete ?? performance.now()
      const sent = message.sent ?? complete
      const waitMs = Math.max(0, sent - message.queued)
      const durationMs = Math.max(0, complete - sent)
      const operation = message.command ?? undefined
      databaseOperationDuration.record(durationMs / 1000, {
        "db.system.name": "postgresql",
        "db.operation.name": operation,
        "error.type": errorType(message.error),
      })
      databaseConnectionWait.record(waitMs / 1000, { "db.system.name": "postgresql" })
      if (entry.span) {
        entry.span.setAttributes({
          "db.operation.name": operation,
          "db.response.returned_rows": message.count ?? undefined,
          "server.address": message.host ?? undefined,
          "server.port": message.port ?? undefined,
          [ATTR.DB_WAIT_MS]: round(waitMs),
          [ATTR.DB_DURATION_MS]: round(durationMs),
        })
        if (operation) entry.span.updateName(`${operation} ${message.database ?? ""}`.trim())
        entry.span.end()
      }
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

/**
 * The type of a query error: the SQLSTATE code of a database error (such as `23505`), the code of
 * a connection error (such as `CONNECTION_CLOSED`), or else the name of the error.
 */
function errorType(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const { code, name } = error as { code?: unknown; name?: unknown }
  return typeof code === "string" ? code : typeof name === "string" ? name : "Error"
}

function markFailed(span: Span, error: unknown): void {
  const type = errorType(error)
  if (type !== undefined) {
    span.setAttribute("error.type", type)
    // A database error has a severity and a SQLSTATE code
    const { code, severity } = error as { code?: unknown; severity?: unknown }
    if (typeof code === "string" && severity !== undefined) {
      span.setAttribute("db.response.status_code", code)
    }
  }
  span.setStatus({ code: SpanStatusCode.ERROR })
}

function round(ms: number): number {
  return Math.round(ms * 100) / 100
}
