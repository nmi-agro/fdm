import { context, metrics, propagation, trace } from "@opentelemetry/api"
import {
  CompositePropagator,
  W3CBaggagePropagator,
  W3CTraceContextPropagator,
} from "@opentelemetry/core"
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-proto"
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto"
import { type Instrumentation, registerInstrumentations } from "@opentelemetry/instrumentation"
import { RuntimeNodeInstrumentation } from "@opentelemetry/instrumentation-runtime-node"
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici"
import { resourceFromAttributes } from "@opentelemetry/resources"
import {
  createAllowListAttributesProcessor,
  MeterProvider,
  PeriodicExportingMetricReader,
  type PushMetricExporter,
} from "@opentelemetry/sdk-metrics"
import {
  BatchSpanProcessor,
  ParentBasedSampler,
  type SpanExporter,
  TraceIdRatioBasedSampler,
  TracerProvider,
} from "@opentelemetry/sdk-trace"
import { FdmContextManager } from "./context-manager"
import { AllowlistSpanExporter } from "./exporter"
import { METRIC_ATTRIBUTES } from "./metrics"
import { subscribeToPostgres } from "./postgres"
import { RequestAttributesSpanProcessor } from "./processor"
import { getTracer } from "./span"

/** Options of {@link initTelemetry}. */
export interface TelemetryOptions {
  /**
   * Name of the service, such as `fdm-app`. `OTEL_SERVICE_NAME` and a `service.name` in
   * `OTEL_RESOURCE_ATTRIBUTES` take precedence.
   */
  serviceName: string
  /** Version of the service, such as the release. */
  serviceVersion?: string
  /**
   * Environment variables to read the configuration from; `process.env` by default.
   * Tests pass their own.
   */
  env?: NodeJS.ProcessEnv
  /** Exporter to send spans to instead of OTLP. Tests pass an in-memory exporter. */
  exporter?: SpanExporter
  /** Exporter to send metrics to instead of OTLP. Tests pass an in-memory exporter. */
  metricExporter?: PushMetricExporter
}

/** The running telemetry pipeline. */
export interface Telemetry {
  /** Whether spans are created and exported. */
  readonly tracing: boolean
  /** Whether metrics are recorded and exported. */
  readonly metrics: boolean
  /** Sends the spans and metrics that are still buffered. */
  flush(): Promise<void>
  /** Flushes the spans and metrics, stops the pipeline and unregisters it. */
  shutdown(): Promise<void>
}

/**
 * The running pipeline is kept on `globalThis`, so that a second copy of this module (for example
 * one bundled into a server build next to the one loaded at startup) finds it instead of starting
 * another one.
 */
const ACTIVE_KEY = Symbol.for("@nmi-agro/fdm-otel")
const holder = globalThis as typeof globalThis & { [ACTIVE_KEY]?: Telemetry }

/** Default interval between two exports of the metrics, in ms. */
const DEFAULT_METRIC_EXPORT_INTERVAL = 60_000

/**
 * Whether {@link initTelemetry} started a pipeline in this process, for traces, metrics or both.
 */
export function isTelemetryEnabled(): boolean {
  return holder[ACTIVE_KEY] !== undefined
}

/**
 * Flushes and stops the pipeline of this process, if one is running. Call it from a `SIGTERM`
 * handler of the service, before the process exits.
 */
export async function shutdownTelemetry(): Promise<void> {
  await holder[ACTIVE_KEY]?.shutdown()
}

/**
 * Sets up OpenTelemetry tracing and metrics for a service. Call it once, at startup, before the
 * server handles requests.
 *
 * The configuration comes from the standard environment variables:
 *
 * - `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` (or `OTEL_EXPORTER_OTLP_ENDPOINT` with `/v1/traces`
 *   added): where to send the spans over OTLP/HTTP with protobuf encoding.
 * - `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` (or `OTEL_EXPORTER_OTLP_ENDPOINT` with `/v1/metrics`
 *   added): where to send the metrics, in the same way.
 * - `OTEL_TRACES_EXPORTER` or `OTEL_METRICS_EXPORTER` set to `none` turns that signal off, also
 *   when `OTEL_EXPORTER_OTLP_ENDPOINT` is set.
 * - `OTEL_EXPORTER_OTLP_TRACES_HEADERS` and `OTEL_EXPORTER_OTLP_METRICS_HEADERS` (or
 *   `OTEL_EXPORTER_OTLP_HEADERS`): headers to send, for example an API key of the sink.
 * - `OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES`: name and attributes of the service.
 * - `OTEL_TRACES_SAMPLER_ARG`: share of the traces to keep, from 0 to 1 (default 1). A trace
 *   that comes in with a sampling decision keeps it. Metrics count every request.
 * - `OTEL_METRIC_EXPORT_INTERVAL`: time between two exports of the metrics, in ms (default
 *   60000).
 *
 * Without an endpoint for either signal this function does nothing: no spans or metrics are
 * created and nothing is sent.
 *
 * With tracing on, spans are created for outgoing `fetch` calls and for the queries and
 * transactions of postgres.js, besides the spans that the services and libraries create through
 * `@opentelemetry/api`. Attributes outside {@link ALLOWED_ATTRIBUTES} are removed before export.
 *
 * With metrics on, the durations of outgoing `fetch` calls and database queries are recorded,
 * with the event loop, heap and garbage collection of Node.js, besides the metrics that the
 * services and libraries record through `@opentelemetry/api`. Attributes outside
 * {@link METRIC_ATTRIBUTES} are removed before export.
 *
 * On `SIGTERM` the buffered spans and metrics are flushed before the process exits. A service
 * that handles `SIGTERM` itself calls {@link shutdownTelemetry} in its handler instead.
 *
 * @param options - The service name and, for tests, the environment and exporters.
 * @returns The pipeline, or `undefined` when no endpoint is configured.
 * @example
 * ```ts
 * // instrument.server.mjs
 * import { initTelemetry } from "@nmi-agro/fdm-otel"
 *
 * initTelemetry({ serviceName: "fdm-api", serviceVersion: process.env.SENTRY_RELEASE })
 * ```
 */
export function initTelemetry(options: TelemetryOptions): Telemetry | undefined {
  const running = holder[ACTIVE_KEY]
  if (running) return running
  const env = options.env ?? process.env
  const tracesUrl = signalEndpoint(env, "traces")
  const metricsUrl = signalEndpoint(env, "metrics")
  const tracing = options.exporter !== undefined || tracesUrl !== undefined
  const metering = options.metricExporter !== undefined || metricsUrl !== undefined
  if (!tracing && !metering) return undefined

  const resourceAttributes = parseKeyValuePairs(env.OTEL_RESOURCE_ATTRIBUTES)
  // As the OpenTelemetry specification orders it: OTEL_SERVICE_NAME, then a service.name in
  // OTEL_RESOURCE_ATTRIBUTES, then the default of the service
  const serviceName =
    env.OTEL_SERVICE_NAME || resourceAttributes["service.name"] || options.serviceName
  const resource = resourceFromAttributes({
    "deployment.environment.name": env.NODE_ENV ?? "development",
    "service.version": options.serviceVersion,
    ...resourceAttributes,
    "service.name": serviceName,
  })

  // The endpoints and headers come from the same environment as the decision to start, also when
  // a caller passes its own
  const tracerProvider = tracing
    ? new TracerProvider({
        resource,
        sampler: new ParentBasedSampler({
          root: new TraceIdRatioBasedSampler(parseRatio(env.OTEL_TRACES_SAMPLER_ARG)),
        }),
        spanProcessors: [
          new RequestAttributesSpanProcessor(
            new BatchSpanProcessor({
              exporter: new AllowlistSpanExporter(
                options.exporter ??
                  new OTLPTraceExporter({
                    url: tracesUrl,
                    headers: parseKeyValuePairs(
                      env.OTEL_EXPORTER_OTLP_TRACES_HEADERS || env.OTEL_EXPORTER_OTLP_HEADERS,
                    ),
                  }),
              ),
            }),
          ),
        ],
      })
    : undefined
  const exportInterval = parseInterval(env.OTEL_METRIC_EXPORT_INTERVAL)
  const meterProvider = metering
    ? new MeterProvider({
        resource,
        // Every metric, also those of libraries, keeps only the allowed attributes
        views: [
          {
            instrumentName: "*",
            attributesProcessors: [createAllowListAttributesProcessor([...METRIC_ATTRIBUTES])],
          },
        ],
        readers: [
          new PeriodicExportingMetricReader({
            exporter:
              options.metricExporter ??
              new OTLPMetricExporter({
                url: metricsUrl,
                headers: parseKeyValuePairs(
                  env.OTEL_EXPORTER_OTLP_METRICS_HEADERS || env.OTEL_EXPORTER_OTLP_HEADERS,
                ),
              }),
            exportIntervalMillis: exportInterval,
          }),
        ],
      })
    : undefined

  // The context and request state are kept for metrics too: they count the queries per request
  const contextManager = new FdmContextManager()
  context.setGlobalContextManager(contextManager)
  if (tracerProvider) {
    // Only with tracing on: otherwise an incoming trace parent would be passed on to outgoing
    // calls without a span of this service in between
    propagation.setGlobalPropagator(
      new CompositePropagator({
        propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
      }),
    )
    trace.setGlobalTracerProvider(tracerProvider)
  }
  if (meterProvider) metrics.setGlobalMeterProvider(meterProvider)

  const instrumentations: Instrumentation[] = [
    new UndiciInstrumentation({
      // Only outgoing calls made while handling something get a span; not the background polling
      // of clients such as analytics. Their duration is recorded either way.
      requireParentforSpans: true,
    }),
  ]
  if (meterProvider) instrumentations.push(new RuntimeNodeInstrumentation())
  const unregisterInstrumentations = registerInstrumentations({
    tracerProvider,
    meterProvider,
    instrumentations,
  })
  const unsubscribePostgres = subscribeToPostgres(getTracer(), contextManager.storage)

  // Flush on SIGTERM and exit, as Node.js does without a listener. A service with a SIGTERM
  // handler of its own decides when to exit, so it calls shutdownTelemetry() itself.
  const onSigterm = () => {
    if (process.listenerCount("SIGTERM") > 0) return
    void telemetry
      .shutdown()
      .catch(() => undefined)
      .finally(() => process.exit(143))
  }
  process.once("SIGTERM", onSigterm)

  let stopped: Promise<void> | undefined
  const telemetry: Telemetry = {
    tracing,
    metrics: metering,
    async flush() {
      await Promise.all([tracerProvider?.forceFlush(), meterProvider?.forceFlush()])
    },
    shutdown() {
      stopped ??= (async () => {
        process.off("SIGTERM", onSigterm)
        unsubscribePostgres()
        try {
          // Both run at the same time, and the cleanup waits for both, so a failing one neither
          // keeps the other back nor cuts its last export short. The instrumentations stay
          // registered until then, so the last export still has the runtime metrics.
          const results = await Promise.allSettled([
            tracerProvider?.shutdown(),
            meterProvider?.shutdown(),
          ])
          const failed = results.find((result) => result.status === "rejected")
          if (failed) throw failed.reason
        } finally {
          unregisterInstrumentations()
          if (tracerProvider) {
            trace.disable()
            propagation.disable()
          }
          if (meterProvider) metrics.disable()
          context.disable()
          holder[ACTIVE_KEY] = undefined
        }
      })()
      return stopped
    },
  }
  holder[ACTIVE_KEY] = telemetry
  if (tracing) {
    console.log(
      `[telemetry] Tracing enabled for ${serviceName}${tracesUrl ? ` (OTLP: ${hostOf(tracesUrl)})` : ""}`,
    )
  }
  if (metering) {
    console.log(
      `[telemetry] Metrics enabled for ${serviceName}${metricsUrl ? ` (OTLP: ${hostOf(metricsUrl)})` : ""}, every ${exportInterval / 1000} s`,
    )
  }
  return telemetry
}

/** The host of an endpoint URL, for the startup log; never its path, which can hold a key. */
function hostOf(endpoint: string): string {
  try {
    return new URL(endpoint).host
  } catch {
    return "invalid URL"
  }
}

/** Parses the sampling ratio; anything that is not a number from 0 to 1 means 1. */
function parseRatio(value: string | undefined): number {
  const ratio = value === undefined || value === "" ? 1 : Number(value)
  return Number.isFinite(ratio) && ratio >= 0 && ratio <= 1 ? ratio : 1
}

/** Parses the export interval of the metrics; anything that is not a positive number means 60 s. */
function parseInterval(value: string | undefined): number {
  const interval = value === undefined || value === "" ? Number.NaN : Number(value)
  return Number.isFinite(interval) && interval > 0 ? interval : DEFAULT_METRIC_EXPORT_INTERVAL
}

/**
 * The OTLP/HTTP URL for a signal, as the OpenTelemetry specification describes it: the
 * signal's own endpoint (`OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`) as it is, or
 * `OTEL_EXPORTER_OTLP_ENDPOINT` with `/v1/<signal>` appended. `undefined` when the signal is
 * turned off with `OTEL_<SIGNAL>_EXPORTER=none` or no endpoint is set.
 */
function signalEndpoint(env: NodeJS.ProcessEnv, signal: "traces" | "metrics"): string | undefined {
  const name = signal.toUpperCase()
  if (env[`OTEL_${name}_EXPORTER`]?.trim().toLowerCase() === "none") return undefined
  const own = env[`OTEL_EXPORTER_OTLP_${name}_ENDPOINT`]
  if (own) return own
  const base = env.OTEL_EXPORTER_OTLP_ENDPOINT
  if (base) {
    // Trim the trailing slashes without a regular expression, which can be slow on long input
    let end = base.length
    while (end > 0 && base[end - 1] === "/") end--
    return `${base.slice(0, end)}/v1/${signal}`
  }
  return undefined
}

/**
 * Parses `key=value,key=value`, as in `OTEL_RESOURCE_ATTRIBUTES` and `OTEL_EXPORTER_OTLP_HEADERS`;
 * invalid pairs are skipped.
 */
function parseKeyValuePairs(value: string | undefined): Record<string, string> {
  const attributes: Record<string, string> = {}
  for (const pair of (value ?? "").split(",")) {
    const index = pair.indexOf("=")
    if (index <= 0) continue
    try {
      attributes[decodeURIComponent(pair.slice(0, index).trim())] = decodeURIComponent(
        pair.slice(index + 1).trim(),
      )
    } catch {
      // Skip a pair that is not valid percent-encoding
    }
  }
  return attributes
}
