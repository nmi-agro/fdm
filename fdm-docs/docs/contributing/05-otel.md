---
title: "OpenTelemetry: tracing and metrics"
sidebar_label: OpenTelemetry
---

fdm-app, fdm-api and fdm-mcp can send traces and metrics over OpenTelemetry (OTLP/HTTP) to a sink of your choice. A trace shows one request from start to end: the route or operation, the loaders and calculations it ran, each database query with its waiting time, and calls to other services. Metrics show the same over time, for every request: durations, error rates, queries per request, cache hits and the load of the Node.js process. Both are off unless you configure an endpoint, and each can be on without the other.

## Turn it on

Set these variables in the `.env` of the service (see its `.env.example`):

```bash
OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://localhost:4318/v1/traces
OTEL_EXPORTER_OTLP_TRACES_HEADERS=x-api-key=your-key   # only if the sink needs a key
```

At startup the service logs `[telemetry] Tracing enabled for fdm-app (OTLP: localhost:4318)`. `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_ATTRIBUTES` and `OTEL_TRACES_SAMPLER_ARG` (the share of traces to keep, from 0 to 1) are read too.

For metrics, set the metrics endpoint as well:

```bash
OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=http://localhost:4318/v1/metrics
OTEL_EXPORTER_OTLP_METRICS_HEADERS=x-api-key=your-key  # only if the sink needs a key
OTEL_METRIC_EXPORT_INTERVAL=60000                     # ms between exports (default)
```

The service then also logs `[telemetry] Metrics enabled for fdm-app (OTLP: localhost:4318), every 60 s`. Instead of the two endpoints, `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` (and `OTEL_EXPORTER_OTLP_HEADERS`) turns on both, with `/v1/traces` and `/v1/metrics` appended. `OTEL_TRACES_EXPORTER=none` or `OTEL_METRICS_EXPORTER=none` turns one of them off again.

Spans and metrics are sent as OTLP/HTTP with protobuf encoding, the OTLP default. Any sink that accepts OTLP/HTTP works, such as an OpenTelemetry Collector, Jaeger or Grafana Tempo for traces, Prometheus or Grafana Mimir for metrics, or PostHog for both. To switch sink, change the endpoint and headers; no code changes. `OTEL_EXPORTER_OTLP_*_PROTOCOL` is not read. For a sink that accepts only gRPC, send to an OpenTelemetry Collector and let it forward them.

## Look at traces locally

Run Jaeger, which accepts OTLP on port 4318 and shows traces on port 16686:

```bash
docker run --rm -p 16686:16686 -p 4318:4318 jaegertracing/jaeger:latest
```

Start the service with the endpoint above, open a few pages or call the API, and open http://localhost:16686.

Jaeger shows no metrics. To see them locally, run an OpenTelemetry Collector with its `debug` exporter, which prints each export, and set `OTEL_METRIC_EXPORT_INTERVAL=5000`.

## Production

Set the variables where the service gets the rest of its production environment. A signal is off while it has no endpoint of its own and no shared `OTEL_EXPORTER_OTLP_ENDPOINT`; with the shared endpoint set, turn one off with `OTEL_TRACES_EXPORTER=none` or `OTEL_METRICS_EXPORTER=none`.

| Variable                                                       | Production value                                                                                                                                                                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`                           | The OTLP/HTTP traces URL of the sink, usually ending in `/v1/traces`. For a sink without OTLP/HTTP, the URL of an OpenTelemetry Collector that forwards to it.                                                           |
| `OTEL_EXPORTER_OTLP_TRACES_HEADERS`                            | The key of the sink, such as `x-api-key=…` or `Authorization=Bearer%20…` (encode a space as `%20`). Keep it in a secret store, not in a committed file.                                                                  |
| `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`                          | The OTLP/HTTP metrics URL of the sink, usually ending in `/v1/metrics`.                                                                                                                                                  |
| `OTEL_EXPORTER_OTLP_METRICS_HEADERS`                           | The key of the metrics sink, in the same form as for traces.                                                                                                                                                             |
| `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` | Optional, instead of the four above when traces and metrics go to the same sink: the base URL, to which `/v1/traces` and `/v1/metrics` are appended, and its key.                                                        |
| `OTEL_SERVICE_NAME`                                            | Leave empty: the services report as `fdm-app`, `fdm-api` and `fdm-mcp`.                                                                                                                                                  |
| `OTEL_TRACES_SAMPLER_ARG`                                      | The share of traces to keep. `1` keeps every trace; lower it, for example to `0.2`, when the volume or cost of the sink grows. Use the same value for all services. Metrics count every request, whatever this value is. |
| `OTEL_METRIC_EXPORT_INTERVAL`                                  | Leave empty: metrics are sent every 60 s. Set it in milliseconds only if the sink asks for another interval.                                                                                                             |
| `OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE`            | Leave empty: metrics are sent as running totals (`cumulative`). Set `delta`, the change since the last export, only for a sink that asks for it.                                                                         |
| `OTEL_RESOURCE_ATTRIBUTES`                                     | Optional. The environment is taken from `NODE_ENV`, so a staging deploy also reports `production`; set `deployment.environment.name=staging` there to tell them apart.                                                   |

A trace that comes in from another service keeps that service's sampling decision, so a call from fdm-app to fdm-api stays one complete trace. The version of the service is taken from `SENTRY_RELEASE`, or the package version when that is not set.

After a deploy, check the log for `[telemetry] Tracing enabled for <service> (OTLP: <host>)` and, with metrics, `[telemetry] Metrics enabled for <service> …`. Without that line, the endpoint is not set. To turn tracing or metrics off, empty its endpoint and restart the service. With the shared `OTEL_EXPORTER_OTLP_ENDPOINT` set, that is not enough: set `OTEL_TRACES_EXPORTER=none` or `OTEL_METRICS_EXPORTER=none` instead. On shutdown (`SIGTERM`), the service sends the spans and metrics that are still buffered.

Traces hold no names, e-mail addresses or field data, but they do hold the user and session id and farm ids. These ids are pseudonymous personal data under the GDPR. Choose a sink that fits that: hosted in the EU, with a data processing agreement and a retention period you have set. Metrics hold no ids at all.

### Send traces and metrics to PostHog

PostHog accepts OTLP/HTTP traces. Set the endpoint to `https://eu.i.posthog.com/i/v1/traces` (EU cloud) and the headers to `Authorization=Bearer%20<project token>`, with the project token (`phc_…`) of the same PostHog project that fdm-app sends its events to. That token is public (the browser sends it too), so a plain environment variable is fine for it; it only allows sending data. PostHog then links each span to the person through `posthogDistinctId` and, for requests from the browser, to the session replay through `sessionId`. fdm-app sends the PostHog session id only on its client-side requests (navigations and form submits after the first page load), so the first page load of a visit is not linked to a replay.

PostHog also takes OTLP/HTTP metrics, at `/i/v1/metrics` with the same token: set `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` to `https://eu.i.posthog.com/i/v1/metrics` and the metrics headers as for traces. Or set `OTEL_EXPORTER_OTLP_ENDPOINT=https://eu.i.posthog.com/i` and `OTEL_EXPORTER_OTLP_HEADERS` once for both. PostHog Metrics is in alpha: the endpoint may still change and metrics are kept for 30 days. Turn it on in PostHog first, and check the endpoint in the PostHog documentation before you set it.

PostHog also offers a metrics agent (`posthog/metrics-agent`), configured with `POSTHOG_API_KEY` and `SCRAPE_TARGETS`. That agent scrapes Prometheus endpoints, which these services don't serve, so it is not needed here: the services push OTLP themselves, and the same project token goes in the `Authorization` header instead.

## What a trace holds

- **Request**: the route pattern (`GET /farm/:b_id_farm/:calendar/field`), the user and session id, the farm and calendar year, the status and outcome, and the number and total time of the database queries. Every span of the request also gets the user id as `posthogDistinctId` and, in fdm-app, the PostHog session id as `sessionId`, so that PostHog can link each span to the person and the session replay (see below).
- **Loaders, actions, operations and MCP tools**: one span each, named after the route id, operation or tool.
- **Calculations**: the function, the calculator version and whether the result came from the cache.
- **Database**: one span per query with the parameterised SQL, the time it waited for a connection (`fdm.db.wait_ms`) and the time in the database (`fdm.db.duration_ms`), and one span per transaction.
- **Outgoing calls**: the host and status code.
- **Authentication**: the spans of better-auth.

Only span and span event attributes on an allowlist leave the service. Query parameters, request bodies, full URLs, calculation inputs, names, e-mail addresses, coordinates and error messages are never exported as span or span event attributes. Resource attributes, such as those in `OTEL_RESOURCE_ATTRIBUTES`, are not filtered: they are sent as you set them, so keep personal data out of them. The [fdm-otel README](https://github.com/nmi-agro/fdm/tree/main/fdm-otel) lists every span and attribute.

## Which metrics are recorded

All durations are in seconds, as histograms, so a sink can show averages and percentiles (p95, p99).

| Metric                                                           | Per                                         | Answers                                                                                      |
| ---------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `http.server.request.duration`                                   | method, route pattern, status code          | Which pages and endpoints are slow or fail, and how often they are used.                     |
| `fdm.request.db.query_count`                                     | method, route pattern                       | Which routes run many queries per request, such as one per field.                            |
| `fdm.operation.duration`, `fdm.tool.duration`                    | operation or MCP tool, outcome              | Which API operations and MCP tools are slow, fail or hit the rate limit.                     |
| `fdm.calculation.duration`, `fdm.calculation.inputs`             | calculation function, cache `hit` or `miss` | How often a calculation comes from the cache, and how long it takes when it doesn't.         |
| `db.client.operation.duration`, `db.client.connection.wait_time` | SQL command (`SELECT`, `INSERT`, …)         | Whether the database is slow, or requests wait for a free connection (pool too small).       |
| `http.client.request.duration`                                   | host, status code                           | Which external services (such as the NMI API) are slow or fail.                              |
| `nodejs.eventloop.*`, `v8js.memory.*`, `v8js.gc.*`               | process                                     | Whether the service is short of CPU (event loop delay) or memory (heap, garbage collection). |

Metric attributes have their own allowlist (`METRIC_ATTRIBUTES` in `fdm-otel/src/metrics.ts`) with only values from a small, fixed set. User, session and farm ids are never metric attributes: each value would add a series, and they are personal data. To look at one user or farm, use the traces.

## Add spans

In a service, wrap a block of work in `withSpan` from `@nmi-agro/fdm-otel`:

```ts
import { ATTR, withSpan } from "@nmi-agro/fdm-otel"

const result = await withSpan("farm calculations warm-up", { [ATTR.FARM_ID]: b_id_farm }, (span) =>
  warmUp(b_id_farm),
)
```

In a library package, such as fdm-core, use `@opentelemetry/api` directly; it does nothing until a service has turned tracing on. A new attribute is only exported after you add it to `ALLOWED_ATTRIBUTES` in `fdm-otel/src/attributes.ts`; add only identifiers, counts, durations and codes, never values that a user entered.

## Add metrics

In a service, create a histogram once, at module level, with `createHistogram` from `@nmi-agro/fdm-otel`, and record into it:

```ts
import { ATTR, createHistogram, REQUEST_DURATION_BUCKETS } from "@nmi-agro/fdm-otel"

const importDuration = createHistogram("fdm.import.duration", {
  description: "Duration of field imports",
  unit: "s",
  buckets: REQUEST_DURATION_BUCKETS,
})

importDuration.record(seconds, { [ATTR.OUTCOME]: "ok" })
```

`createHistogram` records into the meter provider that the service sets up at startup, also when the module is loaded before that. An instrument created directly with `@opentelemetry/api` before startup records nothing, so a library package such as fdm-core looks up the meter provider again when it records (see `getCalculationInstruments` in `fdm-core/src/calculator.ts`). A metric attribute is only exported after you add it to `METRIC_ATTRIBUTES`; add only attributes with a few possible values, never an id.
