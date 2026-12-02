---
"@nmi-agro/fdm-api": minor
---

The API can send OpenTelemetry traces to any OTLP/HTTP sink set in `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`. Each request gets one trace with its route, the principal, the operation and farm, and its database queries; every operation runs in a span of its own. `requestTelemetry()` returns the middleware for other services that host the operations.
