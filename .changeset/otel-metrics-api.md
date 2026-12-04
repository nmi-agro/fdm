---
"@nmi-agro/fdm-api": minor
---

The API can send OpenTelemetry metrics to the sink set in `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`: the duration of each request per route, the number of database queries per request, and the duration of each operation per outcome (`fdm.operation.duration`), without principal or farm.
