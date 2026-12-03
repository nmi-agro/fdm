---
"@nmi-agro/fdm-otel": minor
---

New package with OpenTelemetry tracing for the FDM services. `initTelemetry` sends traces over OTLP/HTTP (protobuf) to the sink set in `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` and does nothing without it. It adds spans for outgoing `fetch` calls and for postgres.js queries and transactions (with waiting time for a connection separate from time in the database), a React Router instrumentation, `withSpan`, `principalAttributes` (the user as `enduser.id` and as `posthogDistinctId`), a span processor that puts the PostHog ids (`posthogDistinctId`, `sessionId`) on every span of a request, so PostHog links each span to the person and the session replay, and an attribute allowlist, so that query parameters, bodies, full URLs and error messages never leave the service.
