---
"@nmi-agro/fdm-api": minor
---

The API can send OpenTelemetry traces over OTLP/HTTP (protobuf) to the sink set in `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`. Each request gets one trace with its route, the principal (also as `posthogDistinctId` on every span, for PostHog), the operation and farm, and its database queries; every operation runs in a span of its own. `requestTelemetry()` returns the middleware for other services that host the operations.
