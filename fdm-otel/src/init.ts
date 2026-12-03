import { context, propagation, trace } from "@opentelemetry/api"
import {
  CompositePropagator,
  W3CBaggagePropagator,
  W3CTraceContextPropagator,
} from "@opentelemetry/core"
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto"
import { registerInstrumentations } from "@opentelemetry/instrumentation"
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici"
import { resourceFromAttributes } from "@opentelemetry/resources"
import {
  BatchSpanProcessor,
  ParentBasedSampler,
  type SpanExporter,
  TraceIdRatioBasedSampler,
  TracerProvider,
} from "@opentelemetry/sdk-trace"
import { FdmContextManager } from "./context-manager"
import { AllowlistSpanExporter } from "./exporter"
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
}

/** The running telemetry pipeline. */
export interface Telemetry {
  /** Sends the spans that are still buffered. */
  flush(): Promise<void>
  /** Flushes the spans, stops the pipeline and unregisters it. */
  shutdown(): Promise<void>
}

/**
 * The running pipeline is kept on `globalThis`, so that a second copy of this module (for example
 * one bundled into a server build next to the one loaded at startup) finds it instead of starting
 * another one.
 */
const ACTIVE_KEY = Symbol.for("@nmi-agro/fdm-otel")
const holder = globalThis as typeof globalThis & { [ACTIVE_KEY]?: Telemetry }

/**
 * Whether {@link initTelemetry} started a pipeline in this process.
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
 * Sets up OpenTelemetry tracing for a service. Call it once, at startup, before the server
 * handles requests.
 *
 * The configuration comes from the standard environment variables:
 *
 * - `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` (or `OTEL_EXPORTER_OTLP_ENDPOINT`): where to send the
 *   spans over OTLP/HTTP with protobuf encoding. Without an endpoint this function does nothing: no spans are created
 *   and nothing is sent.
 * - `OTEL_EXPORTER_OTLP_TRACES_HEADERS` (or `OTEL_EXPORTER_OTLP_HEADERS`): headers to send,
 *   for example an API key of the sink.
 * - `OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES`: name and attributes of the service.
 * - `OTEL_TRACES_SAMPLER_ARG`: share of the traces to keep, from 0 to 1 (default 1). A trace
 *   that comes in with a sampling decision keeps it.
 *
 * Once set up, spans are created for outgoing `fetch` calls and for the queries and transactions
 * of postgres.js, besides the spans that the services and libraries create through
 * `@opentelemetry/api`. Attributes outside {@link ALLOWED_ATTRIBUTES} are removed before export.
 *
 * On `SIGTERM` the buffered spans are flushed before the process exits. A service that handles
 * `SIGTERM` itself calls {@link shutdownTelemetry} in its handler instead.
 *
 * @param options - The service name and, for tests, the environment and exporter.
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
  const endpoint = tracesEndpoint(env)
  if (!options.exporter && !endpoint) return undefined

  // The endpoint and headers come from the same environment as the decision to start, also when
  // a caller passes its own
  const exporter = new AllowlistSpanExporter(
    options.exporter ??
      new OTLPTraceExporter({
        url: endpoint,
        headers: parseKeyValuePairs(
          env.OTEL_EXPORTER_OTLP_TRACES_HEADERS || env.OTEL_EXPORTER_OTLP_HEADERS,
        ),
      }),
  )
  const resourceAttributes = parseKeyValuePairs(env.OTEL_RESOURCE_ATTRIBUTES)
  // As the OpenTelemetry specification orders it: OTEL_SERVICE_NAME, then a service.name in
  // OTEL_RESOURCE_ATTRIBUTES, then the default of the service
  const serviceName =
    env.OTEL_SERVICE_NAME || resourceAttributes["service.name"] || options.serviceName
  const provider = new TracerProvider({
    resource: resourceFromAttributes({
      "deployment.environment.name": env.NODE_ENV ?? "development",
      "service.version": options.serviceVersion,
      ...resourceAttributes,
      "service.name": serviceName,
    }),
    sampler: new ParentBasedSampler({
      root: new TraceIdRatioBasedSampler(parseRatio(env.OTEL_TRACES_SAMPLER_ARG)),
    }),
    spanProcessors: [new RequestAttributesSpanProcessor(new BatchSpanProcessor({ exporter }))],
  })

  const contextManager = new FdmContextManager()
  context.setGlobalContextManager(contextManager)
  propagation.setGlobalPropagator(
    new CompositePropagator({
      propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
    }),
  )
  trace.setGlobalTracerProvider(provider)

  const unregisterInstrumentations = registerInstrumentations({
    tracerProvider: provider,
    instrumentations: [
      new UndiciInstrumentation({
        // Only outgoing calls made while handling something; not the background polling of
        // clients such as analytics.
        requireParentforSpans: true,
      }),
    ],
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
    flush: () => provider.forceFlush(),
    shutdown() {
      stopped ??= (async () => {
        process.off("SIGTERM", onSigterm)
        unsubscribePostgres()
        unregisterInstrumentations()
        try {
          await provider.shutdown()
        } finally {
          trace.disable()
          context.disable()
          propagation.disable()
          holder[ACTIVE_KEY] = undefined
        }
      })()
      return stopped
    },
  }
  holder[ACTIVE_KEY] = telemetry
  console.log(
    `[telemetry] Tracing enabled for ${serviceName}${endpoint ? ` (OTLP: ${hostOf(endpoint)})` : ""}`,
  )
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

/**
 * The OTLP/HTTP URL for traces: `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` as it is, or
 * `OTEL_EXPORTER_OTLP_ENDPOINT` with `/v1/traces` appended, as the OpenTelemetry specification
 * describes.
 */
function tracesEndpoint(env: NodeJS.ProcessEnv): string | undefined {
  if (env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT) return env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT
  const base = env.OTEL_EXPORTER_OTLP_ENDPOINT
  if (base) {
    // Trim the trailing slashes without a regular expression, which can be slow on long input
    let end = base.length
    while (end > 0 && base[end - 1] === "/") end--
    return `${base.slice(0, end)}/v1/traces`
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
