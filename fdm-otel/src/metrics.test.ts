import { metrics } from "@opentelemetry/api"
import { describe, expect, it } from "vitest"
import { ATTR, principalAttributes } from "./attributes"
import { createHistogram, metricHttpMethod, recordRequestMetrics } from "./metrics"
import { getHistogram, setupTestTelemetry } from "./test-utils"

setupTestTelemetry()

const ids = {
  ...principalAttributes("user-1"),
  [ATTR.SESSION_ID]: "session-1",
  [ATTR.POSTHOG_SESSION_ID]: "0193a6b2-7c4d-7e8f-9a0b-1c2d3e4f5a6b",
  [ATTR.FARM_ID]: "Bq7HcM9dRtWk8nPz",
  [ATTR.CALENDAR]: "2025",
}

describe("metric attributes", () => {
  it("exports only the allowed attributes, never ids of users, sessions or farms", async () => {
    createHistogram("test.fdm.duration", { description: "test", unit: "s", buckets: [1] }).record(
      0.5,
      { ...ids, [ATTR.OPERATION]: "getFarm", [ATTR.OUTCOME]: "ok", "fdm.unknown": "x" },
    )
    // Also for instruments of libraries
    metrics
      .getMeter("some-library")
      .createHistogram("test.library.duration")
      .record(0.5, { ...ids, "http.request.method": "GET", "url.full": "http://x/?name=jane" })

    expect(await getHistogram("test.fdm.duration")).toEqual([
      { attributes: { [ATTR.OPERATION]: "getFarm", [ATTR.OUTCOME]: "ok" }, count: 1, sum: 0.5 },
    ])
    expect(await getHistogram("test.library.duration")).toEqual([
      { attributes: { "http.request.method": "GET" }, count: 1, sum: 0.5 },
    ])
  })

  it("leaves out attributes without a value", async () => {
    createHistogram("test.optional", { description: "test", unit: "s", buckets: [1] }).record(1, {
      [ATTR.TOOL]: "list_farms",
      [ATTR.OUTCOME]: undefined,
    })
    expect(await getHistogram("test.optional")).toEqual([
      { attributes: { [ATTR.TOOL]: "list_farms" }, count: 1, sum: 1 },
    ])
  })
})

describe("metricHttpMethod", () => {
  it("keeps the known methods and maps the others to _OTHER", () => {
    expect(metricHttpMethod("PATCH")).toBe("PATCH")
    expect(metricHttpMethod("get")).toBe("_OTHER")
    expect(metricHttpMethod("BREW")).toBe("_OTHER")
  })
})

describe("recordRequestMetrics", () => {
  it("does nothing outside a request", async () => {
    recordRequestMetrics({ "http.route": "/farms" })
    expect(await getHistogram("fdm.request.db.query_count")).toEqual([])
  })
})
