---
title: Tracing with OpenTelemetry
sidebar_label: Tracing
---

fdm-app, fdm-api and fdm-mcp can send traces over OpenTelemetry (OTLP/HTTP) to a sink of your choice. A trace shows one request from start to end: the route or operation, the loaders and calculations it ran, each database query with its waiting time, and calls to other services. Tracing is off unless you configure an endpoint.

## Turn it on

Set these variables in the `.env` of the service (see its `.env.example`):

```bash
OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://localhost:4318/v1/traces
OTEL_EXPORTER_OTLP_TRACES_HEADERS=x-api-key=your-key   # only if the sink needs a key
```

At startup the service logs `[telemetry] Tracing enabled for fdm-app (OTLP: localhost:4318)`. `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_ATTRIBUTES` and `OTEL_TRACES_SAMPLER_ARG` (the share of traces to keep, from 0 to 1) are read too.

Any sink that accepts OTLP/HTTP works, such as an OpenTelemetry Collector, Jaeger, Grafana Tempo, Honeycomb, Sentry or PostHog. To switch sink, change the endpoint and headers; no code changes.

## Look at traces locally

Run Jaeger, which accepts OTLP on port 4318 and shows traces on port 16686:

```bash
docker run --rm -p 16686:16686 -p 4318:4318 jaegertracing/jaeger:latest
```

Start the service with the endpoint above, open a few pages or call the API, and open http://localhost:16686.

## What a trace holds

- **Request**: the route pattern (`GET /farm/:b_id_farm/:calendar/field`), the user and session id, the farm and calendar year, the status and outcome, and the number and total time of the database queries.
- **Loaders, actions, operations and MCP tools**: one span each, named after the route id, operation or tool.
- **Calculations**: the function, the calculator version and whether the result came from the cache.
- **Database**: one span per query with the parameterised SQL, the time it waited for a connection (`fdm.db.wait_ms`) and the time in the database (`fdm.db.duration_ms`), and one span per transaction.
- **Outgoing calls**: the host and status code.
- **Authentication**: the spans of better-auth.

Only attributes on an allowlist leave the service. Query parameters, request bodies, full URLs, calculation inputs, names, e-mail addresses, coordinates and error messages are never exported. The [fdm-telemetry README](https://github.com/nmi-agro/fdm/tree/main/fdm-telemetry) lists every span and attribute.

## Add spans

In a service, wrap a block of work in `withSpan` from `@nmi-agro/fdm-telemetry`:

```ts
import { ATTR, withSpan } from "@nmi-agro/fdm-telemetry"

const result = await withSpan("farm calculations warm-up", { [ATTR.FARM_ID]: b_id_farm }, (span) =>
  warmUp(b_id_farm),
)
```

In a library package, such as fdm-core, use `@opentelemetry/api` directly; it does nothing until a service has turned tracing on. A new attribute is only exported after you add it to `ALLOWED_ATTRIBUTES` in `fdm-telemetry/src/attributes.ts`; add only identifiers, counts, durations and codes, never values that a user entered.
