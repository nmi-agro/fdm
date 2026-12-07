import { context, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api"
import { describe, expect, it } from "vitest"
import { ATTR } from "./attributes"
import {
  getRequestState,
  outcomeOfStatus,
  setRequestAttributes,
  withRequestSpan,
  withRequestState,
  withSpan,
} from "./span"
import { setupTestTelemetry } from "./test-utils"

const getSpans = setupTestTelemetry()

describe("withSpan", () => {
  it("runs the work in a child span and returns its result", async () => {
    const result = await withSpan("outer", {}, () =>
      withSpan("inner", { [ATTR.FIELD_COUNT]: 3 }, () => 42),
    )
    expect(result).toBe(42)
    const spans = await getSpans()
    const outer = spans.find((span) => span.name === "outer")
    const inner = spans.find((span) => span.name === "inner")
    expect(inner?.parentSpanContext?.spanId).toBe(outer?.spanContext().spanId)
    expect(inner?.attributes[ATTR.FIELD_COUNT]).toBe(3)
  })

  it("records a failure with its type and passes the error on", async () => {
    const error = new TypeError("bad input")
    await expect(
      withSpan("failing", {}, () => {
        throw error
      }),
    ).rejects.toBe(error)
    const [span] = await getSpans()
    expect(span.status.code).toBe(SpanStatusCode.ERROR)
    expect(span.attributes["error.type"]).toBe("TypeError")
  })
})

describe("request state", () => {
  it("collects request attributes and database time on the request span", async () => {
    await withRequestSpan("GET", {}, ROOT_CONTEXT, async () => {
      await withSpan("loader", {}, async () => {
        setRequestAttributes({ [ATTR.PRINCIPAL_ID]: "user-1", [ATTR.SESSION_ID]: undefined })
        const state = getRequestState()
        expect(state).toBeDefined()
        if (state) {
          state.queryCount += 2
          state.queryTimeMs += 12.4
          state.waitTimeMs += 2.2
        }
      })
    })
    const request = (await getSpans()).find((span) => span.name === "GET")
    expect(request?.kind).toBe(SpanKind.SERVER)
    expect(request?.attributes).toMatchObject({
      [ATTR.PRINCIPAL_ID]: "user-1",
      [ATTR.DB_QUERY_COUNT]: 2,
      [ATTR.DB_QUERY_TIME_MS]: 12,
      [ATTR.DB_WAIT_TIME_MS]: 2,
    })
    expect(request?.attributes).not.toHaveProperty(ATTR.SESSION_ID)
  })

  it("does nothing outside a request", async () => {
    expect(getRequestState()).toBeUndefined()
    setRequestAttributes({ [ATTR.PRINCIPAL_ID]: "user-1" })
    expect(await getSpans()).toHaveLength(0)
  })

  it("keeps a request state without a recording span, for the metrics", async () => {
    const state = await context.with(ROOT_CONTEXT, () =>
      withRequestState(async () => {
        setRequestAttributes({ [ATTR.PRINCIPAL_ID]: "user-1" })
        return getRequestState()
      }),
    )
    expect(state?.queryCount).toBe(0)
    expect(state?.span.isRecording()).toBe(false)
    expect(await getSpans()).toHaveLength(0)
  })

  it("continues a trace that comes in with the request", async () => {
    const parent = trace.setSpanContext(ROOT_CONTEXT, {
      traceId: "0af7651916cd43dd8448eb211c80319c",
      spanId: "b7ad6b7169203331",
      traceFlags: 1,
      isRemote: true,
    })
    await withRequestSpan("POST", {}, parent, async () => undefined)
    const [span] = await getSpans()
    expect(span.spanContext().traceId).toBe("0af7651916cd43dd8448eb211c80319c")
  })

  it("marks a request that throws as failed and passes the error on", async () => {
    await expect(
      withRequestSpan("GET", {}, ROOT_CONTEXT, async () => {
        throw new TypeError("broken")
      }),
    ).rejects.toThrow(TypeError)
    const [span] = await getSpans()
    expect(span.status.code).toBe(SpanStatusCode.ERROR)
    expect(span.attributes["error.type"]).toBe("TypeError")
  })
})

describe("outcomeOfStatus", () => {
  it("maps status codes to outcomes", () => {
    expect(outcomeOfStatus(200)).toBe("ok")
    expect(outcomeOfStatus(302)).toBe("ok")
    expect(outcomeOfStatus(404)).toBe("client_error")
    expect(outcomeOfStatus(429)).toBe("rate_limited")
    expect(outcomeOfStatus(500)).toBe("error")
  })
})
