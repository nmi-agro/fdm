---
"@nmi-agro/fdm-app": minor
---

The server can send OpenTelemetry traces over OTLP/HTTP (protobuf) to a sink of your choice: set `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` (and `OTEL_EXPORTER_OTLP_TRACES_HEADERS` for a key). Each request gets one trace named after its route pattern, with the user and session, its loaders and actions, calculations and database queries. posthog-js now sends its session id on the app's own requests (`tracing_headers`), and every span of the trace records it as `sessionId` with the user as `posthogDistinctId`, so PostHog links the spans to the person and the session replay. The timing of the farm warm-up and of the fertilizer impact is now a span in that trace; the PostHog events `farm_calculations_warmup` and `fertilizer_bulk_impact_timing` are no longer sent.
