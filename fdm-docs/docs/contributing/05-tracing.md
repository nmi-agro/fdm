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

Spans are sent as OTLP/HTTP with protobuf encoding, the OTLP default. Any sink that accepts OTLP/HTTP works, such as an OpenTelemetry Collector, Jaeger, Grafana Tempo or PostHog. To switch sink, change the endpoint and headers; no code changes. `OTEL_EXPORTER_OTLP_TRACES_PROTOCOL` is not read. For a sink that accepts only gRPC, send the spans to an OpenTelemetry Collector and let it forward them.

## Look at traces locally

Run Jaeger, which accepts OTLP on port 4318 and shows traces on port 16686:

```bash
docker run --rm -p 16686:16686 -p 4318:4318 jaegertracing/jaeger:latest
```

Start the service with the endpoint above, open a few pages or call the API, and open http://localhost:16686.

## Production

Set the variables where the service gets the rest of its production environment:

| Variable                             | Production value                                                                                                                                                       |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | The OTLP/HTTP traces URL of the sink, usually ending in `/v1/traces`. For a sink without OTLP/HTTP, the URL of an OpenTelemetry Collector that forwards to it.         |
| `OTEL_EXPORTER_OTLP_TRACES_HEADERS`  | The key of the sink, such as `x-api-key=…` or `Authorization=Bearer%20…` (encode a space as `%20`). Keep it in a secret store, not in a committed file.                |
| `OTEL_SERVICE_NAME`                  | Leave empty: the services report as `fdm-app`, `fdm-api` and `fdm-mcp`.                                                                                                |
| `OTEL_TRACES_SAMPLER_ARG`            | The share of traces to keep. `1` keeps every trace; lower it, for example to `0.2`, when the volume or cost of the sink grows. Use the same value for all services.    |
| `OTEL_RESOURCE_ATTRIBUTES`           | Optional. The environment is taken from `NODE_ENV`, so a staging deploy also reports `production`; set `deployment.environment.name=staging` there to tell them apart. |

A trace that comes in from another service keeps that service's sampling decision, so a call from fdm-app to fdm-api stays one complete trace. The version of the service is taken from `SENTRY_RELEASE`, or the package version when that is not set.

After a deploy, check the log for `[telemetry] Tracing enabled for <service> (OTLP: <host>)`. Without that line, the endpoint is not set. To turn tracing off, empty the endpoint and restart the service. On shutdown (`SIGTERM`), the service sends the spans that are still buffered.

Traces hold no names, e-mail addresses or field data, but they do hold the user and session id and farm ids. These ids are pseudonymous personal data under the GDPR. Choose a sink that fits that: hosted in the EU, with a data processing agreement and a retention period you have set.

### Send traces to PostHog

PostHog accepts OTLP/HTTP traces. Set the endpoint to `https://eu.i.posthog.com/i/v1/traces` (EU cloud) and the headers to `Authorization=Bearer%20<project token>`, with the project token (`phc_…`) of the same PostHog project that fdm-app sends its events to. That token is public (the browser sends it too), so a plain environment variable is fine for it; it only allows sending data. PostHog then links each span to the person through `posthogDistinctId` and, for requests from the browser, to the session replay through `sessionId`. fdm-app sends the PostHog session id only on its client-side requests (navigations and form submits after the first page load), so the first page load of a visit is not linked to a replay.

## What a trace holds

- **Request**: the route pattern (`GET /farm/:b_id_farm/:calendar/field`), the user and session id, the farm and calendar year, the status and outcome, and the number and total time of the database queries. Every span of the request also gets the user id as `posthogDistinctId` and, in fdm-app, the PostHog session id as `sessionId`, so that PostHog can link each span to the person and the session replay (see below).
- **Loaders, actions, operations and MCP tools**: one span each, named after the route id, operation or tool.
- **Calculations**: the function, the calculator version and whether the result came from the cache.
- **Database**: one span per query with the parameterised SQL, the time it waited for a connection (`fdm.db.wait_ms`) and the time in the database (`fdm.db.duration_ms`), and one span per transaction.
- **Outgoing calls**: the host and status code.
- **Authentication**: the spans of better-auth.

Only span and span event attributes on an allowlist leave the service. Query parameters, request bodies, full URLs, calculation inputs, names, e-mail addresses, coordinates and error messages are never exported as span or span event attributes. Resource attributes, such as those in `OTEL_RESOURCE_ATTRIBUTES`, are not filtered: they are sent as you set them, so keep personal data out of them. The [fdm-otel README](https://github.com/nmi-agro/fdm/tree/main/fdm-otel) lists every span and attribute.

## Add spans

In a service, wrap a block of work in `withSpan` from `@nmi-agro/fdm-otel`:

```ts
import { ATTR, withSpan } from "@nmi-agro/fdm-otel"

const result = await withSpan("farm calculations warm-up", { [ATTR.FARM_ID]: b_id_farm }, (span) =>
  warmUp(b_id_farm),
)
```

In a library package, such as fdm-core, use `@opentelemetry/api` directly; it does nothing until a service has turned tracing on. A new attribute is only exported after you add it to `ALLOWED_ATTRIBUTES` in `fdm-otel/src/attributes.ts`; add only identifiers, counts, durations and codes, never values that a user entered.
