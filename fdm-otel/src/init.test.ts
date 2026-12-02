import { context, propagation, trace } from "@opentelemetry/api"
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace"
import { afterEach, describe, expect, it, vi } from "vitest"
import { initTelemetry, isTelemetryEnabled, shutdownTelemetry, type Telemetry } from "./init"

describe("initTelemetry", () => {
  let telemetry: Telemetry | undefined

  afterEach(async () => {
    await telemetry?.shutdown()
    telemetry = undefined
  })

  it("does nothing without an OTLP endpoint", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    telemetry = initTelemetry({ serviceName: "test", env: {} })
    expect(telemetry).toBeUndefined()
    expect(isTelemetryEnabled()).toBe(false)
    const span = trace.getTracer("test").startSpan("work")
    expect(span.isRecording()).toBe(false)
    span.end()
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it("exports spans with the service name and propagates W3C trace context", async () => {
    const exporter = new InMemorySpanExporter()
    telemetry = initTelemetry({
      serviceName: "fdm-test",
      serviceVersion: "1.2.3",
      env: { OTEL_RESOURCE_ATTRIBUTES: "deployment.region=eu,invalid" },
      exporter,
    })
    expect(isTelemetryEnabled()).toBe(true)
    // A second call returns the running pipeline
    expect(initTelemetry({ serviceName: "other", env: {} })).toBe(telemetry)

    const carrier: Record<string, string> = {}
    trace.getTracer("test").startActiveSpan("work", (span) => {
      propagation.inject(context.active(), carrier)
      span.end()
    })
    await telemetry?.flush()

    const [span] = exporter.getFinishedSpans()
    expect(span.name).toBe("work")
    expect(span.resource.attributes).toMatchObject({
      "service.name": "fdm-test",
      "service.version": "1.2.3",
      "deployment.region": "eu",
    })
    expect(carrier.traceparent).toContain(span.spanContext().traceId)
  })

  it("prefers OTEL_SERVICE_NAME and samples by OTEL_TRACES_SAMPLER_ARG", async () => {
    const exporter = new InMemorySpanExporter()
    telemetry = initTelemetry({
      serviceName: "fdm-test",
      env: { OTEL_SERVICE_NAME: "custom", OTEL_TRACES_SAMPLER_ARG: "0" },
      exporter,
    })
    trace.getTracer("test").startSpan("dropped").end()
    await telemetry?.flush()
    expect(exporter.getFinishedSpans()).toHaveLength(0)
  })

  it("flushes the buffered spans on shutdownTelemetry", async () => {
    // The in-memory exporter forgets its spans on shutdown, so keep a copy of each export
    const exported: string[] = []
    const exporter = new InMemorySpanExporter()
    const exportSpans = exporter.export.bind(exporter)
    exporter.export = (spans, done) => {
      exported.push(...spans.map((span) => span.name))
      exportSpans(spans, done)
    }
    initTelemetry({ serviceName: "test", env: {}, exporter })
    trace.getTracer("test").startSpan("buffered").end()
    await shutdownTelemetry()
    expect(exported).toEqual(["buffered"])
    expect(isTelemetryEnabled()).toBe(false)
    // Without a running pipeline it does nothing
    await expect(shutdownTelemetry()).resolves.toBeUndefined()
  })

  it("stops recording after shutdown", async () => {
    telemetry = initTelemetry({
      serviceName: "test",
      env: {},
      exporter: new InMemorySpanExporter(),
    })
    await telemetry?.shutdown()
    telemetry = undefined
    expect(isTelemetryEnabled()).toBe(false)
    expect(trace.getTracer("test").startSpan("work").isRecording()).toBe(false)
  })
})
