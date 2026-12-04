import { ROOT_CONTEXT, SpanKind, SpanStatusCode, trace, TraceFlags } from "@opentelemetry/api"
import dc from "node:diagnostics_channel"
import { describe, expect, it } from "vitest"
import type { PostgresQueryMessage, PostgresTransactionMessage } from "./postgres"
import { ATTR } from "./attributes"
import { getRequestState, withRequestSpan } from "./span"
import { getHistogram, setupTestTelemetry } from "./test-utils"

const getSpans = setupTestTelemetry()

const queryChannel = dc.tracingChannel<PostgresQueryMessage>("postgres:query")
const transactionChannel = dc.tracingChannel<PostgresTransactionMessage>("postgres:transaction")

/**
 * Publishes a query the way postgres.js does: `start` and `end` around sending it, in the
 * caller's context, then `asyncStart` and `asyncEnd` once it settles.
 */
async function publishQuery(
  message: PostgresQueryMessage,
  settle: Partial<PostgresQueryMessage> & { error?: unknown },
): Promise<void> {
  queryChannel.start.runStores(message, () => undefined)
  queryChannel.end.publish(message)
  // The reply arrives later, outside the caller's async context
  await new Promise((resolve) => setImmediate(resolve))
  Object.assign(message, settle)
  if (settle.error) queryChannel.error.publish(message)
  queryChannel.asyncStart.publish(message)
  queryChannel.asyncEnd.publish(message)
}

function newQuery(query: string): PostgresQueryMessage {
  return { query, database: "fdm", queued: 100, sent: null, complete: null }
}

describe("postgres.js query spans", () => {
  it("records the statement, waiting time and time in the database, and adds them to the request", async () => {
    await withRequestSpan("GET", {}, ROOT_CONTEXT, async () => {
      await publishQuery(newQuery('select * from "fdm"."farms" where "b_id_farm" = $1'), {
        command: "SELECT",
        count: 1,
        host: "localhost",
        port: 5432,
        sent: 103.5,
        complete: 110,
      })
      await publishQuery(newQuery("select 1"), {
        command: "SELECT",
        count: 1,
        sent: 100,
        complete: 104,
      })
    })

    const spans = await getSpans()
    const request = spans.find((span) => span.name === "GET")
    const queries = spans.filter((span) => span.name === "SELECT fdm")
    expect(queries).toHaveLength(2)
    const [first] = queries
    expect(first.kind).toBe(SpanKind.CLIENT)
    expect(first.parentSpanContext?.spanId).toBe(request?.spanContext().spanId)
    expect(first.attributes).toMatchObject({
      "db.system.name": "postgresql",
      "db.namespace": "fdm",
      "db.query.text": 'select * from "fdm"."farms" where "b_id_farm" = $1',
      "db.operation.name": "SELECT",
      "db.response.returned_rows": 1,
      [ATTR.DB_WAIT_MS]: 3.5,
      [ATTR.DB_DURATION_MS]: 6.5,
    })
    expect(request?.attributes).toMatchObject({
      [ATTR.DB_QUERY_COUNT]: 2,
      [ATTR.DB_QUERY_TIME_MS]: 14,
      [ATTR.DB_WAIT_TIME_MS]: 4,
    })
  })

  it("records a failed query with its error code and without the message", async () => {
    const error = Object.assign(new Error('invalid input syntax for type integer: "jane"'), {
      code: "22P02",
      severity: "ERROR",
    })
    await withRequestSpan("GET", {}, ROOT_CONTEXT, () =>
      publishQuery(newQuery("select $1::int"), { error, sent: 101, complete: 102 }),
    )
    const query = (await getSpans()).find((span) => span.name === "fdm")
    expect(query?.status).toEqual({ code: SpanStatusCode.ERROR })
    expect(query?.attributes).toMatchObject({
      "error.type": "22P02",
      "db.response.status_code": "22P02",
    })
    expect(JSON.stringify(query?.attributes)).not.toContain("jane")
  })

  it("does not trace queries outside a span", async () => {
    await publishQuery(newQuery("insert into cache values ($1)"), {
      command: "INSERT",
      sent: 101,
      complete: 102,
    })
    expect(await getSpans()).toHaveLength(0)
  })
})

describe("postgres.js query metrics", () => {
  it("records the time in the database and waiting for a connection of every query, also outside a span", async () => {
    await withRequestSpan("GET", {}, ROOT_CONTEXT, () =>
      publishQuery(newQuery("select 1"), { command: "SELECT", sent: 102, complete: 106 }),
    )
    // Background work, which gets no span
    await publishQuery(newQuery("insert into cache values ($1)"), {
      command: "INSERT",
      sent: 101,
      complete: 102,
    })
    const error = Object.assign(new Error("duplicate key"), { code: "23505", severity: "ERROR" })
    await publishQuery(newQuery("insert into cache values ($1)"), {
      command: "INSERT",
      error,
      sent: 100,
      complete: 101,
    })

    const operations = await getHistogram("db.client.operation.duration")
    expect(operations).toEqual(
      expect.arrayContaining([
        {
          attributes: { "db.system.name": "postgresql", "db.operation.name": "SELECT" },
          count: 1,
          sum: 0.004,
        },
        {
          attributes: { "db.system.name": "postgresql", "db.operation.name": "INSERT" },
          count: 1,
          sum: 0.001,
        },
        {
          attributes: {
            "db.system.name": "postgresql",
            "db.operation.name": "INSERT",
            "error.type": "23505",
          },
          count: 1,
          sum: 0.001,
        },
      ]),
    )
    expect(operations).toHaveLength(3)
    const [wait] = await getHistogram("db.client.connection.wait_time")
    expect(wait.attributes).toEqual({ "db.system.name": "postgresql" })
    expect(wait.count).toBe(3)
    expect(wait.sum).toBeCloseTo(0.003)
  })

  it("counts the queries of a request whose trace is not sampled", async () => {
    // A trace parent that was not sampled
    const parent = trace.setSpanContext(ROOT_CONTEXT, {
      traceId: "0af7651916cd43dd8448eb211c80319c",
      spanId: "b7ad6b7169203331",
      traceFlags: TraceFlags.NONE,
    })
    const count = await withRequestSpan("GET", {}, parent, async () => {
      await publishQuery(newQuery("select 1"), { command: "SELECT", sent: 100, complete: 101 })
      return getRequestState()?.queryCount
    })
    expect(count).toBe(1)
    expect(await getSpans()).toHaveLength(0)
    expect(await getHistogram("db.client.operation.duration")).toHaveLength(1)
  })
})

describe("postgres.js transaction spans", () => {
  it("makes the queries of a transaction its children and records the outcome", async () => {
    await withRequestSpan("POST", {}, ROOT_CONTEXT, async () => {
      const message: PostgresTransactionMessage = { mode: "", database: "fdm", outcome: null }
      let inner: Promise<void> | undefined
      transactionChannel.start.runStores(message, () => {
        inner = publishQuery(newQuery("insert into farms values ($1)"), {
          command: "INSERT",
          count: 1,
          sent: 100,
          complete: 101,
        })
      })
      transactionChannel.end.publish(message)
      await inner
      message.outcome = "commit"
      transactionChannel.asyncStart.publish(message)
      transactionChannel.asyncEnd.publish(message)
    })

    const spans = await getSpans()
    const transaction = spans.find((span) => span.name === "transaction")
    const insert = spans.find((span) => span.name === "INSERT fdm")
    expect(transaction?.attributes[ATTR.DB_TRANSACTION_OUTCOME]).toBe("commit")
    expect(insert?.parentSpanContext?.spanId).toBe(transaction?.spanContext().spanId)
  })

  it("marks a failed transaction with the error code and without the message", async () => {
    await withRequestSpan("POST", {}, ROOT_CONTEXT, async () => {
      const error = Object.assign(new Error("duplicate key value farm-1"), {
        code: "23505",
        severity: "ERROR",
      })
      const message: PostgresTransactionMessage = { mode: "", database: "fdm", outcome: null }
      transactionChannel.start.runStores(message, () => undefined)
      transactionChannel.end.publish(message)
      message.outcome = "rollback"
      message.error = error
      transactionChannel.error.publish(message)
      transactionChannel.asyncStart.publish(message)
      transactionChannel.asyncEnd.publish(message)
    })

    const transaction = (await getSpans()).find((span) => span.name === "transaction")
    expect(transaction?.status.code).toBe(SpanStatusCode.ERROR)
    expect(transaction?.status.message).toBeUndefined()
    expect(transaction?.attributes).toMatchObject({
      "error.type": "23505",
      [ATTR.DB_TRANSACTION_OUTCOME]: "rollback",
    })
    expect(JSON.stringify(transaction?.attributes)).not.toContain("farm-1")
  })
})
