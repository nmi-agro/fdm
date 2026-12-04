import { SpanStatusCode, trace } from "@opentelemetry/api"
import { describe, expect, it, vi } from "vitest"
import { ALLOWED_ATTRIBUTES, ATTR, filterAttributes, principalAttributes } from "./attributes"
import { AllowlistSpanExporter } from "./exporter"
import { setupTestTelemetry } from "./test-utils"

const getSpans = setupTestTelemetry()

/** A farm id in the format of createId(). */
const FARM_ID = "Bq7HcM9dRtWk8nPz"

/** Attributes that carry values a span must never export. */
const PRIVATE_ATTRIBUTES = {
  "url.full": "https://example.com/api/fields?lat=52.1&lon=5.6",
  "url.query": "lat=52.1&lon=5.6",
  "url.path": "/farm/abc/field",
  "http.request.body": '{"b_name":"Test field"}',
  "db.query.parameter.0": "secret",
  "user.email": "jane@example.com",
  "user.name": "Jane",
  "fdm.calculation.input": '{"b_lu_catalogue":"nl_265"}',
  "geo.location.lat": 52.1,
  "http.request.header.authorization": "Bearer key",
}

describe("filterAttributes", () => {
  it("keeps allowed attributes and drops all others", () => {
    expect(
      filterAttributes({
        [ATTR.FARM_ID]: FARM_ID,
        "http.route": "/farm/:b_id_farm",
        ...PRIVATE_ATTRIBUTES,
      }),
    ).toEqual({ [ATTR.FARM_ID]: FARM_ID, "http.route": "/farm/:b_id_farm" })
  })

  it("drops a farm id or calendar taken from the URL when it has another shape", () => {
    expect(
      filterAttributes({ [ATTR.FARM_ID]: "jane@example.com", [ATTR.CALENDAR]: "Jane Doe" }),
    ).toEqual({})
    expect(filterAttributes({ [ATTR.FARM_ID]: 42, [ATTR.CALENDAR]: "2025x" })).toEqual({})
    // A name, a telephone number, or an id of another length or alphabet
    for (const value of [
      "Alice",
      "0612345678",
      "Bq7HcM9dRtWk8nP",
      "Bq7HcM9dRtWk8nPz1",
      "Bq7HcM9dRtWk8n_z",
    ]) {
      expect(filterAttributes({ [ATTR.FARM_ID]: value })).toEqual({})
    }
    expect(filterAttributes({ [ATTR.FARM_ID]: FARM_ID, [ATTR.CALENDAR]: "all" })).toEqual({
      [ATTR.FARM_ID]: FARM_ID,
      [ATTR.CALENDAR]: "all",
    })
    expect(filterAttributes({ [ATTR.CALENDAR]: "2025" })).toEqual({ [ATTR.CALENDAR]: "2025" })
  })

  it("keeps a PostHog session id only when it is a UUID", () => {
    const sessionId = "0193a6b2-7c4d-7e8f-9a0b-1c2d3e4f5a6b"
    expect(filterAttributes({ [ATTR.POSTHOG_SESSION_ID]: sessionId })).toEqual({
      [ATTR.POSTHOG_SESSION_ID]: sessionId,
    })
    for (const value of ["jane@example.com", `${sessionId}0`, "0193a6b27c4d7e8f9a0b1c2d3e4f5a6b"]) {
      expect(filterAttributes({ [ATTR.POSTHOG_SESSION_ID]: value })).toEqual({})
    }
  })

  it("allows every attribute name that FDM sets itself", () => {
    for (const name of Object.values(ATTR)) {
      expect(ALLOWED_ATTRIBUTES.has(name)).toBe(true)
    }
  })

  it("never allows values that can hold personal or farm data", () => {
    for (const name of Object.keys(PRIVATE_ATTRIBUTES)) {
      expect(ALLOWED_ATTRIBUTES.has(name)).toBe(false)
    }
    expect(ALLOWED_ATTRIBUTES.has("exception.message")).toBe(false)
    expect(ALLOWED_ATTRIBUTES.has("exception.stacktrace")).toBe(false)
  })
})

describe("principalAttributes", () => {
  it("identifies the principal as end user and as PostHog distinct id", () => {
    expect(principalAttributes("user-1")).toEqual({
      [ATTR.PRINCIPAL_ID]: "user-1",
      [ATTR.POSTHOG_DISTINCT_ID]: "user-1",
    })
  })
})

describe("exported spans", () => {
  it("contain only allowed attributes, no exception messages and no status message", async () => {
    const span = trace.getTracer("test").startSpan("work", {
      attributes: { [ATTR.FARM_ID]: FARM_ID, ...PRIVATE_ATTRIBUTES },
    })
    span.recordException(new Error("Field of jane@example.com at 52.1, 5.6 failed"))
    span.setStatus({ code: SpanStatusCode.ERROR, message: "jane@example.com" })
    span.end()

    const [exported] = await getSpans()
    expect(exported.attributes).toEqual({ [ATTR.FARM_ID]: FARM_ID })
    expect(exported.events).toHaveLength(1)
    expect(exported.events[0].attributes).toEqual({ "exception.type": "Error" })
    expect(exported.status).toEqual({ code: SpanStatusCode.ERROR })
    expect(JSON.stringify(exported.attributes)).not.toContain("example.com")
    // The ids and times still come from the original span
    expect(exported.spanContext().spanId).toBe(span.spanContext().spanId)
    expect(exported.name).toBe("work")
  })
})

describe("AllowlistSpanExporter", () => {
  it("passes shutdown on and flushes an exporter without forceFlush", async () => {
    const shutdown = vi.fn(async () => undefined)
    const exporter = new AllowlistSpanExporter({ export: vi.fn(), shutdown })
    await expect(exporter.forceFlush()).resolves.toBeUndefined()
    await exporter.shutdown()
    expect(shutdown).toHaveBeenCalledOnce()
  })
})
