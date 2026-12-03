---
"@nmi-agro/fdm-otel": minor
---

New package with OpenTelemetry tracing for the FDM services. `initTelemetry` sends traces over OTLP/HTTP (protobuf) to the sink set in `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` and does nothing without it. It adds spans for outgoing `fetch` calls and for postgres.js queries and transactions (with waiting time for a connection separate from time in the database), a React Router instrumentation, `withSpan`, `principalAttributes` (the user as `enduser.id` and as `posthogDistinctId`, so PostHog links a trace to the person) and an attribute allowlist, so that query parameters, bodies, full URLs and error messages never leave the service.
