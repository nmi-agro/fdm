import type { AddressInfo } from "node:net"
import { context, propagation, trace } from "@opentelemetry/api"
import { AggregationTemporality, InMemoryMetricExporter } from "@opentelemetry/sdk-metrics"
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace"
import { createServer } from "node:http"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { initTelemetry, isTelemetryEnabled, shutdownTelemetry, type Telemetry } from "./init"
import { createHistogram } from "./metrics"

/** Starts a local OTLP/HTTP sink that accepts everything and records each request. */
async function startSink() {
  const received: { url?: string; key?: string | string[]; type?: string }[] = []
  const server = createServer((req, res) => {
    received.push({
      url: req.url,
      key: req.headers["x-sink-key"],
      type: req.headers["content-type"],
    })
    req.resume()
    req.on("end", () => res.writeHead(200, { "content-type": "application/x-protobuf" }).end())
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { port } = server.address() as AddressInfo
  return { url: `http://127.0.0.1:${port}`, received, close: () => server.close() }
}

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

  it("lets OTEL_SERVICE_NAME win over service.name in OTEL_RESOURCE_ATTRIBUTES", async () => {
    const exporter = new InMemorySpanExporter()
    telemetry = initTelemetry({
      serviceName: "fdm-test",
      env: { OTEL_SERVICE_NAME: "custom", OTEL_RESOURCE_ATTRIBUTES: "service.name=shared" },
      exporter,
    })
    trace.getTracer("test").startSpan("work").end()
    await telemetry?.flush()
    expect(exporter.getFinishedSpans()[0].resource.attributes["service.name"]).toBe("custom")
  })

  it("takes service.name from OTEL_RESOURCE_ATTRIBUTES without OTEL_SERVICE_NAME", async () => {
    const exporter = new InMemorySpanExporter()
    telemetry = initTelemetry({
      serviceName: "fdm-test",
      env: { OTEL_RESOURCE_ATTRIBUTES: "service.name=shared" },
      exporter,
    })
    trace.getTracer("test").startSpan("work").end()
    await telemetry?.flush()
    expect(exporter.getFinishedSpans()[0].resource.attributes["service.name"]).toBe("shared")
  })

  it("sends spans and metrics as protobuf to the endpoint, with the headers of the given environment", async () => {
    const sink = await startSink()
    try {
      telemetry = initTelemetry({
        serviceName: "fdm-test",
        env: {
          OTEL_EXPORTER_OTLP_ENDPOINT: `${sink.url}/`,
          OTEL_EXPORTER_OTLP_HEADERS: "x-sink-key=sink-b",
        },
      })
      trace.getTracer("test").startSpan("work").end()
      await telemetry?.flush()
      // Protobuf, as most sinks accept and some (such as PostHog) require. The base endpoint
      // turns on both signals, each on its own path.
      // The two exports run side by side, so they can arrive in either order
      expect(sink.received).toHaveLength(2)
      expect(sink.received).toEqual(
        expect.arrayContaining([
          { url: "/v1/metrics", key: "sink-b", type: "application/x-protobuf" },
          { url: "/v1/traces", key: "sink-b", type: "application/x-protobuf" },
        ]),
      )
    } finally {
      await telemetry?.shutdown()
      telemetry = undefined
      sink.close()
    }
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

  it("flushes the metrics on shutdownTelemetry, also without traces", async () => {
    const metricExporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE)
    // Created before telemetry starts, as module-level instruments are
    const histogram = createHistogram("test.lazy", { description: "test", unit: "s", buckets: [1] })
    histogram.record(1)
    const started = initTelemetry({ serviceName: "fdm-test", env: {}, metricExporter })
    expect(started).toMatchObject({ tracing: false, metrics: true })
    // Without tracing, no trace context is passed on to outgoing calls
    expect(propagation.fields()).toEqual([])
    expect(isTelemetryEnabled()).toBe(true)
    expect(trace.getTracer("test").startSpan("work").isRecording()).toBe(false)
    histogram.record(2)
    await shutdownTelemetry()
    // Recorded after shutdown: nowhere
    histogram.record(4)

    const exported = metricExporter
      .getMetrics()
      .flatMap((resource) => resource.scopeMetrics.flatMap((scope) => scope.metrics))
    const lazy = exported.find((metric) => metric.descriptor.name === "test.lazy")
    expect(lazy?.dataPoints).toHaveLength(1)
    expect(lazy?.dataPoints[0].value).toMatchObject({ count: 1, sum: 2 })
    // Node.js runtime metrics
    const names = exported.map((metric) => metric.descriptor.name)
    expect(names).toContain("nodejs.eventloop.utilization")
    expect(names).toContain("v8js.memory.heap.used")
    expect(metricExporter.getMetrics()[0].resource.attributes["service.name"]).toBe("fdm-test")
  })

  it("turns traces and metrics on and off separately", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined)
    const sink = await startSink()
    const host = new URL(sink.url).host
    /** Starts telemetry with `env`, creates a span, shuts down and returns what the sink got. */
    const run = async (env: NodeJS.ProcessEnv) => {
      sink.received.length = 0
      log.mockClear()
      telemetry = initTelemetry({ serviceName: "fdm-test", env })
      trace.getTracer("test").startSpan("work").end()
      await telemetry?.shutdown()
      telemetry = undefined
      return { paths: sink.received.map((request) => request.url), logs: log.mock.calls.flat() }
    }
    try {
      expect(
        await run({ OTEL_EXPORTER_OTLP_ENDPOINT: sink.url, OTEL_METRICS_EXPORTER: "none" }),
      ).toEqual({
        paths: ["/v1/traces"],
        logs: [`[telemetry] Tracing enabled for fdm-test (OTLP: ${host})`],
      })
      expect(
        await run({
          OTEL_EXPORTER_OTLP_ENDPOINT: sink.url,
          OTEL_TRACES_EXPORTER: "None",
          OTEL_METRIC_EXPORT_INTERVAL: "15000",
        }),
      ).toEqual({
        paths: ["/v1/metrics"],
        logs: [`[telemetry] Metrics enabled for fdm-test (OTLP: ${host}), every 15 s`],
      })
      // Its own endpoint, and an interval that is no number
      expect(
        await run({
          OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: `${sink.url}/metrics`,
          OTEL_METRIC_EXPORT_INTERVAL: "often",
        }),
      ).toEqual({
        paths: ["/metrics"],
        logs: [`[telemetry] Metrics enabled for fdm-test (OTLP: ${host}), every 60 s`],
      })
      expect(
        initTelemetry({
          serviceName: "fdm-test",
          env: {
            OTEL_EXPORTER_OTLP_ENDPOINT: sink.url,
            OTEL_TRACES_EXPORTER: "none",
            OTEL_METRICS_EXPORTER: "none",
          },
        }),
      ).toBeUndefined()
    } finally {
      log.mockRestore()
      sink.close()
    }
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

  describe("on SIGTERM", () => {
    // Other listeners (such as the test runner's) are set aside, as a service without a SIGTERM
    // handler of its own has none
    let others: ReturnType<typeof process.listeners<"SIGTERM">> = []
    beforeEach(() => {
      others = process.listeners("SIGTERM")
      process.removeAllListeners("SIGTERM")
    })
    afterEach(() => {
      process.removeAllListeners("SIGTERM")
      for (const listener of others) process.on("SIGTERM", listener)
    })

    it("flushes and exits when the service has no SIGTERM handler", async () => {
      const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never)
      telemetry = initTelemetry({
        serviceName: "fdm-test",
        env: { OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: "not a url" },
        exporter: new InMemorySpanExporter(),
      })
      process.emit("SIGTERM", "SIGTERM")
      await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(143))
      expect(isTelemetryEnabled()).toBe(false)
      exit.mockRestore()
      telemetry = undefined
    })

    it("still exits when the spans cannot be flushed", async () => {
      const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never)
      const exporter = new InMemorySpanExporter()
      vi.spyOn(exporter, "shutdown").mockRejectedValue(new Error("sink unreachable"))
      telemetry = initTelemetry({ serviceName: "fdm-test", env: {}, exporter })
      process.emit("SIGTERM", "SIGTERM")
      await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(143))
      exit.mockRestore()
      telemetry = undefined
    })

    it("waits for the last metric export when the spans cannot be flushed", async () => {
      const exporter = new InMemorySpanExporter()
      vi.spyOn(exporter, "shutdown").mockRejectedValue(new Error("sink unreachable"))
      const metricExporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE)
      let metricsStopped = false
      vi.spyOn(metricExporter, "shutdown").mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(() => {
              metricsStopped = true
              resolve()
            }, 20),
          ),
      )
      telemetry = initTelemetry({ serviceName: "fdm-test", env: {}, exporter, metricExporter })
      await expect(telemetry?.shutdown()).rejects.toThrow("sink unreachable")
      expect(metricsStopped).toBe(true)
      expect(isTelemetryEnabled()).toBe(false)
      telemetry = undefined
    })

    it("leaves the exit to a SIGTERM handler of the service", async () => {
      const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never)
      process.on("SIGTERM", () => undefined)
      telemetry = initTelemetry({
        serviceName: "fdm-test",
        env: {},
        exporter: new InMemorySpanExporter(),
      })
      process.emit("SIGTERM", "SIGTERM")
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(exit).not.toHaveBeenCalled()
      expect(isTelemetryEnabled()).toBe(true)
      exit.mockRestore()
    })
  })
})
