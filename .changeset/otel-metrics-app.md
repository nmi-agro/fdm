---
"@nmi-agro/fdm-app": minor
---

The server can send OpenTelemetry metrics to the sink set in `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`: the duration and number of database queries of each request per route pattern, calculation and cache metrics, database and outgoing call durations, and Node.js runtime metrics. Sentry's OpenTelemetry integration is only added when tracing is on.
