/**
 * OpenTelemetry tracing and metrics for the FDM services (fdm-app, fdm-api and fdm-mcp).
 *
 * Tracing and metrics are off unless an OTLP endpoint is configured; see {@link initTelemetry}.
 * Library packages such as fdm-core create spans and record metrics through `@opentelemetry/api`
 * only, which does nothing until a service has called {@link initTelemetry}.
 *
 * @packageDocumentation
 */
export { type Span, SpanStatusCode } from "@opentelemetry/api"
export {
  ALLOWED_ATTRIBUTES,
  ATTR,
  filterAttributes,
  principalAttributes,
  TRACE_ATTRIBUTES,
} from "./attributes"
export { AllowlistSpanExporter, redactSpan } from "./exporter"
export {
  initTelemetry,
  isTelemetryEnabled,
  shutdownTelemetry,
  type Telemetry,
  type TelemetryOptions,
} from "./init"
export {
  createHistogram,
  DATABASE_DURATION_BUCKETS,
  type HistogramOptions,
  type LazyHistogram,
  METER_NAME,
  METRIC_ATTRIBUTES,
  metricHttpMethod,
  recordRequestMetrics,
  REQUEST_DURATION_BUCKETS,
} from "./metrics"
export {
  type PostgresQueryMessage,
  type PostgresTransactionMessage,
  subscribeToPostgres,
} from "./postgres"
export { RequestAttributesSpanProcessor } from "./processor"
export { createReactRouterInstrumentation } from "./react-router"
export {
  errorTypeOf,
  getRequestState,
  getTracer,
  outcomeOfStatus,
  recordError,
  type RequestState,
  setRequestAttributes,
  TRACER_NAME,
  withRequestSpan,
  withRequestState,
  withSpan,
} from "./span"
