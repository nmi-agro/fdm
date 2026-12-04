/**
 * Tests for the metrics of tool calls: each call records its duration per tool and outcome, never
 * the principal, the farm or the arguments.
 */
import { initTelemetry, type Telemetry } from "@nmi-agro/fdm-otel"
import {
  AggregationTemporality,
  DataPointType,
  InMemoryMetricExporter,
} from "@opentelemetry/sdk-metrics"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { connect, makeApp, rateLimitCounts } from "./helpers"

const metricExporter = new InMemoryMetricExporter(AggregationTemporality.DELTA)
const telemetry = initTelemetry({ serviceName: "fdm-mcp", env: {}, metricExporter }) as Telemetry

afterEach(() => {
  for (const key of Object.keys(rateLimitCounts)) delete rateLimitCounts[key]
})
afterAll(() => telemetry.shutdown())

/** The attributes and counts of a histogram, as exported. */
async function histogram(name: string) {
  await telemetry.flush()
  return metricExporter
    .getMetrics()
    .flatMap((resource) => resource.scopeMetrics.flatMap((scope) => scope.metrics))
    .filter((metric) => metric.descriptor.name === name)
    .flatMap((metric) =>
      metric.dataPointType === DataPointType.HISTOGRAM
        ? metric.dataPoints.map((point) => ({
            attributes: point.attributes,
            count: point.value.count,
          }))
        : [],
    )
}

const farm = {
  b_id_farm: "Bq7HcM9dRtWk8nPz",
  b_name_farm: "Proefbedrijf",
  b_businessid_farm: null,
  b_address_farm: null,
  b_postalcode_farm: null,
}

describe("tool metrics", () => {
  it("records the duration of each tool call per tool and outcome", async () => {
    const getFarm = vi
      .fn()
      .mockResolvedValueOnce(farm)
      .mockRejectedValueOnce(new Error("Unexpected failure"))
    const { app } = makeApp({ getFarm })
    const client = await connect(app)
    const args = { name: "get_farm", arguments: { b_id_farm: "Bq7HcM9dRtWk8nPz" } }
    expect((await client.callTool(args)).isError).toBeFalsy()
    expect((await client.callTool(args)).isError).toBe(true)
    rateLimitCounts["fdm-api:key-1:general"] = 121
    expect((await client.callTool(args)).isError).toBe(true)
    await client.close()

    expect(await histogram("fdm.tool.duration")).toEqual([
      { attributes: { "fdm.tool": "get_farm", "fdm.outcome": "ok" }, count: 1 },
      {
        attributes: { "fdm.tool": "get_farm", "fdm.outcome": "error", "error.type": "Error" },
        count: 1,
      },
      { attributes: { "fdm.tool": "get_farm", "fdm.outcome": "rate_limited" }, count: 1 },
    ])
    // The operation that the tool runs records its own duration
    expect(await histogram("fdm.operation.duration")).toEqual(
      expect.arrayContaining([
        { attributes: { "fdm.operation": "getFarm", "fdm.outcome": "ok" }, count: 1 },
      ]),
    )
    const exported = JSON.stringify(metricExporter.getMetrics())
    expect(exported).not.toContain("Bq7HcM9dRtWk8nPz")
    expect(exported).not.toContain("key-1")
  })
})
