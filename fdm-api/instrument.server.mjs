import { initTelemetry } from "@nmi-agro/fdm-otel"
import * as Sentry from "@sentry/node"
import { nodeProfilingIntegration } from "@sentry/profiling-node"

// OpenTelemetry tracing and metrics; does nothing unless an OTLP endpoint is set
// (OTEL_EXPORTER_OTLP_TRACES_ENDPOINT, OTEL_EXPORTER_OTLP_METRICS_ENDPOINT or OTEL_EXPORTER_OTLP_ENDPOINT)
const telemetry = initTelemetry({
  serviceName: "fdm-api",
  serviceVersion: process.env.SENTRY_RELEASE || process.env.npm_package_version,
})

if (process.env.PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.PUBLIC_SENTRY_DSN,
    // With OpenTelemetry tracing on, errors are linked to the active OpenTelemetry trace
    integrations: [
      nodeProfilingIntegration(),
      ...(telemetry?.tracing ? [Sentry.openTelemetryIntegration()] : []),
    ],
    tracesSampleRate: Number(process.env.PUBLIC_SENTRY_TRACE_SAMPLE_RATE ?? 0.1),
    profileSessionSampleRate: Number(process.env.PUBLIC_SENTRY_PROFILE_SAMPLE_RATE ?? 0),
    profileLifecycle: "trace",
    environment: process.env.NODE_ENV ?? "development",
    release: process.env.SENTRY_RELEASE || process.env.npm_package_version,
    dataCollection: {
      userInfo: true,
      cookies: true,
      httpHeaders: {
        request: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
        response: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
      },
      httpBodies: [],
      urlQueryParams: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      graphQL: { document: false, variables: false },
    },
    beforeSend(event) {
      // Scrub API key material from request headers before sending to Sentry
      const headers = event.request?.headers
      if (headers && typeof headers === "object") {
        if ("authorization" in headers) headers.authorization = "[Filtered]"
        if ("x-api-key" in headers) headers["x-api-key"] = "[Filtered]"
      }
      return event
    },
  })
  console.log(
    `[Sentry] Server SDK initialized (release: ${process.env.SENTRY_RELEASE || process.env.npm_package_version}, env: ${process.env.NODE_ENV ?? "development"})`,
  )
} else {
  console.warn("[Sentry] PUBLIC_SENTRY_DSN is not set — error reporting is disabled")
}
