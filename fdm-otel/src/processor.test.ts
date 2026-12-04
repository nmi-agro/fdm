import { context, ROOT_CONTEXT } from "@opentelemetry/api"
import { type ReadableSpan, type SpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace"
import { describe, expect, it } from "vitest"
import { ATTR, principalAttributes } from "./attributes"
import { RequestAttributesSpanProcessor } from "./processor"
import { setRequestAttributes, withRequestSpan, withRequestState, withSpan } from "./span"
import { setupTestTelemetry } from "./test-utils"

const getSpans = setupTestTelemetry()

/** A made-up PostHog session id: a UUID, as posthog-js makes it. */
const POSTHOG_SESSION_ID = "0193a6b2-7c4d-7e8f-9a0b-1c2d3e4f5a6b"

describe("RequestAttributesSpanProcessor", () => {
  it("gives every span of a request the PostHog ids, also spans that ended before they were known", async () => {
    let late: Promise<void> | undefined
    await withRequestSpan("GET", {}, ROOT_CONTEXT, async () => {
      setRequestAttributes({ [ATTR.POSTHOG_SESSION_ID]: POSTHOG_SESSION_ID })
      // Reading the session ends before the user is known
      await withSpan("session lookup", {}, () => undefined)
      await withSpan("loader", {}, async () => {
        setRequestAttributes(principalAttributes("user-1"))
        await withSpan("query", {}, () => undefined)
      })
      // Work that outlives the request
      const parent = context.active()
      late = new Promise((resolve) => setTimeout(resolve, 5)).then(() =>
        context.with(parent, () => withSpan("late", {}, () => undefined)),
      )
    })
    await late

    const spans = await getSpans()
    expect(spans.map((span) => span.name).sort()).toEqual(
      ["GET", "late", "loader", "query", "session lookup"].sort(),
    )
    for (const span of spans) {
      expect(span.attributes).toMatchObject({
        [ATTR.POSTHOG_DISTINCT_ID]: "user-1",
        [ATTR.POSTHOG_SESSION_ID]: POSTHOG_SESSION_ID,
      })
    }
    // Other request attributes stay on the request span
    const child = spans.find((span) => span.name === "query")
    expect(child?.attributes).not.toHaveProperty(ATTR.PRINCIPAL_ID)
    expect(spans.find((span) => span.name === "GET")?.attributes[ATTR.PRINCIPAL_ID]).toBe("user-1")
  })

  it("leaves spans outside a request as they are", async () => {
    await withSpan("background", { [ATTR.FIELD_COUNT]: 2 }, () => undefined)
    const [span] = await getSpans()
    expect(span.attributes).toEqual({ [ATTR.FIELD_COUNT]: 2 })
  })

  it("passes held spans on when flushed, and when a request holds too many", async () => {
    // Records the spans that the processor passes on
    let passed: ReadableSpan[] = []
    const next: SpanProcessor = {
      onStart: () => undefined,
      onEnd: (span) => void passed.push(span),
      forceFlush: () => Promise.resolve(),
      shutdown: () => Promise.resolve(),
    }
    const processor = new RequestAttributesSpanProcessor(next)
    const tracer = new TracerProvider({ spanProcessors: [processor] }).getTracer("test")

    await tracer.startActiveSpan("GET", async (request) => {
      await withRequestState(async () => {
        setRequestAttributes(principalAttributes("user-1"))
        tracer.startSpan("first").end()
        expect(passed).toHaveLength(0)
        await processor.forceFlush()
        expect(passed.map((span) => span.name)).toEqual(["first"])

        passed = []
        for (let i = 0; i < 1000; i++) tracer.startSpan(`query ${i}`).end()
        expect(passed).toHaveLength(1000)
        expect(passed[0].attributes[ATTR.POSTHOG_DISTINCT_ID]).toBe("user-1")

        passed = []
        tracer.startSpan("last").end()
        await processor.shutdown()
        expect(passed.map((span) => span.name)).toEqual(["last"])
      })
      request.end()
    })
  })
})
