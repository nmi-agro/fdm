import { InMemorySpanExporter, type ReadableSpan } from "@opentelemetry/sdk-trace"
import { afterAll, beforeEach } from "vitest"
import { initTelemetry, type Telemetry } from "./init"

/**
 * Starts telemetry with an in-memory exporter for the tests of one file, and clears the
 * recorded spans before each test.
 *
 * @returns A function that flushes and returns the exported spans.
 */
export function setupTestTelemetry(): () => Promise<ReadableSpan[]> {
  const exporter = new InMemorySpanExporter()
  const telemetry = initTelemetry({ serviceName: "test", env: {}, exporter }) as Telemetry
  beforeEach(() => exporter.reset())
  afterAll(() => telemetry.shutdown())
  return async () => {
    await telemetry.flush()
    return exporter.getFinishedSpans()
  }
}
