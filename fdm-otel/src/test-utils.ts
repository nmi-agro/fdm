import {
  AggregationTemporality,
  DataPointType,
  type HistogramMetricData,
  InMemoryMetricExporter,
} from "@opentelemetry/sdk-metrics"
import { InMemorySpanExporter, type ReadableSpan } from "@opentelemetry/sdk-trace"
import { afterAll, beforeEach } from "vitest"
import { initTelemetry, type Telemetry } from "./init"

let metricExporter: InMemoryMetricExporter | undefined
let telemetry: Telemetry | undefined

/**
 * Starts telemetry with in-memory exporters for the tests of one file, and clears the recorded
 * spans and metrics before each test.
 *
 * @returns A function that flushes and returns the exported spans.
 */
export function setupTestTelemetry(): () => Promise<ReadableSpan[]> {
  const exporter = new InMemorySpanExporter()
  metricExporter = new InMemoryMetricExporter(AggregationTemporality.DELTA)
  telemetry = initTelemetry({ serviceName: "test", env: {}, exporter, metricExporter })
  beforeEach(async () => {
    // Metrics are exported as the change since the last export, so drop what earlier tests left
    await telemetry?.flush()
    exporter.reset()
    metricExporter?.reset()
  })
  afterAll(() => telemetry?.shutdown())
  return async () => {
    await telemetry?.flush()
    return exporter.getFinishedSpans()
  }
}

/**
 * Flushes and returns the data points of a histogram, recorded since the start of the test, as
 * exported. Call {@link setupTestTelemetry} first.
 *
 * @param name - Name of the metric.
 * @returns The data points, with their attributes, count and sum.
 */
export async function getHistogram(
  name: string,
): Promise<{ attributes: Record<string, unknown>; count: number; sum: number }[]> {
  await telemetry?.flush()
  return (metricExporter?.getMetrics() ?? [])
    .flatMap((resource) => resource.scopeMetrics)
    .flatMap((scope) => scope.metrics)
    .filter(
      (metric): metric is HistogramMetricData =>
        metric.descriptor.name === name && metric.dataPointType === DataPointType.HISTOGRAM,
    )
    .flatMap((metric) => metric.dataPoints)
    .filter((point) => point.value.count > 0)
    .map((point) => ({
      attributes: { ...point.attributes },
      count: point.value.count,
      sum: point.value.sum ?? 0,
    }))
}
