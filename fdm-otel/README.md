# @nmi-agro/fdm-otel

OpenTelemetry tracing and metrics for the FDM services: fdm-app, fdm-api and fdm-mcp.

- `initTelemetry({ serviceName })`: sets up tracing and metrics once, at startup, from the standard `OTEL_*` environment variables. Each service calls it in its `instrument.server.mjs`. Without an endpoint it does nothing: no spans or metrics are created and nothing is sent.
- `createReactRouterInstrumentation()`: the React Router instrumentation that fdm-app exports from `entry.server.tsx` as `instrumentations`. It gives every request one span named after its route pattern, with a span per loader, action and middleware, and records the request metrics.
- `withSpan(name, attributes, fn)`, `setRequestAttributes()` and `ATTR`: helpers and shared attribute names for spans in the services.
- `createHistogram(name, options)`: a histogram for the services that records into the meter provider once `initTelemetry` has set it up, also when it was created before.
- `AllowlistSpanExporter` and `ALLOWED_ATTRIBUTES`, `METRIC_ATTRIBUTES`: only span, span event and metric attributes on an allowlist leave the process. Resource attributes are not filtered (see [What is never exported](#what-is-never-exported)).

Library packages such as fdm-core don't depend on this package. They create spans and record metrics through `@opentelemetry/api` only, which does nothing until a service has called `initTelemetry`.

## Configuration

| Variable                                            | Description                                                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`                | OTLP/HTTP endpoint for traces, such as `http://localhost:4318/v1/traces`. Tracing is off when not set.                          |
| `OTEL_EXPORTER_OTLP_TRACES_HEADERS`                 | Headers to send to the sink, as comma-separated `key=value` pairs; for example its API key.                                     |
| `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`               | OTLP/HTTP endpoint for metrics, such as `http://localhost:4318/v1/metrics`. Metrics are off when not set.                       |
| `OTEL_EXPORTER_OTLP_METRICS_HEADERS`                | Headers to send to the metrics sink, as for traces.                                                                             |
| `OTEL_TRACES_EXPORTER`, `OTEL_METRICS_EXPORTER`     | `none` turns that signal off, also when `OTEL_EXPORTER_OTLP_ENDPOINT` is set.                                                   |
| `OTEL_SERVICE_NAME`                                 | Overrides the service name (`fdm-app`, `fdm-api` or `fdm-mcp`).                                                                 |
| `OTEL_RESOURCE_ATTRIBUTES`                          | Extra resource attributes, as comma-separated `key=value` pairs. Sent with every span and metric as they are: no personal data. |
| `OTEL_TRACES_SAMPLER_ARG`                           | Share of traces to keep, from 0 to 1 (default 1). A request that arrives with a `traceparent` keeps its sampling decision.      |
| `OTEL_METRIC_EXPORT_INTERVAL`                       | Time between two exports of the metrics, in ms (default 60000).                                                                 |
| `OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE` | `cumulative` (default) or `delta`, as the metrics sink prefers. Read by the OpenTelemetry exporter itself.                      |

`OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` work too and turn on both signals: with the base endpoint, `/v1/traces` and `/v1/metrics` are appended. Traces and metrics are independent: either can be on without the other.

Spans and metrics are sent as OTLP/HTTP with protobuf encoding, the OTLP default. Any sink that accepts OTLP/HTTP works, such as an OpenTelemetry Collector, Jaeger or Grafana Tempo (traces), Prometheus or Grafana Mimir (metrics) or PostHog (both), and switching sink only takes these variables. `OTEL_EXPORTER_OTLP_*_PROTOCOL` is not read. For a sink that accepts only gRPC, send to an OpenTelemetry Collector and let it forward them.

The Sentry SDK keeps working next to this pipeline. When tracing is on, the services add Sentry's `openTelemetryIntegration`, so Sentry errors link to the active trace.

On `SIGTERM` the buffered spans and metrics are flushed before the process exits. A service with a `SIGTERM` handler of its own (fdm-mcp) calls `shutdownTelemetry()` in that handler instead.

## Spans

| Layer          | Span                                                                                            | Attributes                                                                                                                                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request        | `GET /farm/:b_id_farm/:calendar/field` (fdm-app), `GET /farms/:b_id_farm` (fdm-api and fdm-mcp) | `fdm.channel`, `http.route`, `http.response.status_code`, `enduser.id`, `session.id` (fdm-app), `fdm.farm.id`, `fdm.calendar`, `fdm.outcome`, `fdm.db.query_count`, `fdm.db.query_time_ms`, `fdm.db.wait_time_ms` |
| Route          | `loader <route id>`, `action <route id>`, `middleware <route id>`                               | `fdm.route.id`                                                                                                                                                                                                    |
| Operation      | `operation <name>` (fdm-api and fdm-mcp)                                                        | `fdm.operation`, `enduser.id`, `fdm.farm.id`, `fdm.outcome`                                                                                                                                                       |
| Tool           | `tool <name>` (fdm-mcp)                                                                         | `fdm.tool`, `fdm.outcome`                                                                                                                                                                                         |
| Calculation    | `calculation <function>` (fdm-core `withCalculationCache`)                                      | `fdm.calculation.function`, `.version`, `.cache` (`hit`, `miss` or `partial`), `.batch_size`, `.cache_hits`, `.cache_misses`, `.result_usable`                                                                    |
| Database       | `SELECT <database>`, `transaction`                                                              | `db.query.text` (parameterised), `db.operation.name`, `db.response.returned_rows`, `fdm.db.wait_ms` (waiting for a connection), `fdm.db.duration_ms` (in the database)                                            |
| External call  | `GET` (outgoing `fetch`)                                                                        | `server.address`, `http.response.status_code`                                                                                                                                                                     |
| Authentication | spans of better-auth                                                                            | `better_auth.operation_id`, `db.operation.name`, `db.collection.name`                                                                                                                                             |

Database and outgoing-call spans are only created inside another span, so background work does not start traces of its own. The queries of a transaction are children of its `transaction` span.

Every span of a request also gets `posthogDistinctId` and, in fdm-app, `sessionId`: the attributes through which PostHog links a span to a person and a session replay (`TRACE_ATTRIBUTES`).

- `posthogDistinctId` is the user id, as `enduser.id`, because FDM identifies users in PostHog by their id.
- `sessionId` is the PostHog session of the browser. fdm-app sets posthog-js's `tracing_headers` to its own host, so its client-side requests carry an `X-POSTHOG-SESSION-ID` header. A full page load does not carry it, so its spans have no `sessionId`.

The user is known only once the session or API key has been checked. So `RequestAttributesSpanProcessor` holds back the spans that end while their request is still running, and passes them on with these attributes when the request span ends (or after 1000 held spans, or on a flush). A span that ends after its request gets them at once.

## Metrics

Metrics are recorded for every request, query and call, also when its trace is not sampled. Durations are in seconds.

| Metric                                             | Type      | Recorded by                                        | Attributes                                                                         |
| -------------------------------------------------- | --------- | -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `http.server.request.duration`                     | histogram | fdm-app (React Router), fdm-api and fdm-mcp (Hono) | `http.request.method`, `http.route`, `http.response.status_code`, `error.type`     |
| `fdm.request.db.query_count`                       | histogram | the same, per request                              | `http.request.method`, `http.route`                                                |
| `fdm.operation.duration`                           | histogram | fdm-api operations, also when fdm-mcp runs them    | `fdm.operation`, `fdm.outcome`, `error.type`                                       |
| `fdm.tool.duration`                                | histogram | fdm-mcp tool calls                                 | `fdm.tool`, `fdm.outcome` (also `rate_limited`), `error.type`                      |
| `fdm.calculation.duration`                         | histogram | fdm-core `withCalculationCache`, per call or batch | `fdm.calculation.function`, `fdm.calculation.cache`, `error.type`                  |
| `fdm.calculation.inputs`                           | counter   | the same, per distinct input                       | `fdm.calculation.function`, `fdm.calculation.cache` (`hit` or `miss`)              |
| `db.client.operation.duration`                     | histogram | every postgres.js query, from sending to last row  | `db.system.name`, `db.operation.name`, `error.type` (SQLSTATE)                     |
| `db.client.connection.wait_time`                   | histogram | every postgres.js query, waiting for a connection  | `db.system.name`                                                                   |
| `http.client.request.duration`                     | histogram | every outgoing `fetch`                             | `http.request.method`, `server.address`, `http.response.status_code`, `error.type` |
| `nodejs.eventloop.*`, `v8js.memory.*`, `v8js.gc.*` | various   | the Node.js runtime                                | `nodejs.eventloop.state`, `v8js.heap.space.name`, `v8js.gc.type`                   |

What they answer:

- Which routes, operations and tools are slow (p95, p99), and how often they fail.
- Which routes run many queries per request, such as one query per field: `fdm.request.db.query_count`.
- Whether requests wait for a database connection (pool too small) or the database itself is slow.
- How often a calculation is read from the cache, per function, and how long a miss takes.
- Which external APIs are slow or fail.
- Whether the process is short of CPU (event loop delay and utilization) or leaks memory (heap after garbage collection).

Each attribute value adds a time series, so `METRIC_ATTRIBUTES` lists only attributes with a small, fixed set of values, and `initTelemetry` drops every other attribute from every metric, also from metrics of libraries. fdm-app records an unknown HTTP method as `_OTHER`; in fdm-api and fdm-mcp, `@hono/otel` records the method as it is, which Node.js limits to the methods its HTTP parser knows.

`@opentelemetry/api` has no stand-in meter that switches to the real one later. An instrument created before `initTelemetry` records nothing, so the services create theirs with `createHistogram`, and fdm-core looks up the meter provider again when it changes.

## What is never exported

`AllowlistSpanExporter` removes every attribute that is not in `ALLOWED_ATTRIBUTES` before a span leaves the process, also from spans of other libraries. The list holds identifiers, names of code paths, counts, durations and status codes. It never holds:

- query parameters: SQL is exported as the parameterised statement, with `$1`-style placeholders;
- request and response bodies, query strings and full URLs (`url.full`, `url.query`);
- calculation inputs and results, names, e-mail addresses and coordinates;
- exception messages and stack traces: exception events keep only `exception.type`, and the span status keeps only its code.

The farm id, calendar and PostHog session id are also dropped when their value is not a farm id in the format of fdm-core's `createId()` (16 characters), a calendar year or a UUID, because they come from the URL or the request headers.

Metrics have their own, shorter allowlist, `METRIC_ATTRIBUTES`. It holds no ids at all: no user, session, PostHog or farm id, so a metric can't be traced back to a person or a farm.

The allowlists cover the attributes of spans, span events and metrics. Resource attributes (the service name, version and `OTEL_RESOURCE_ATTRIBUTES`) are configured by the operator and sent as they are, so keep personal data out of them.

A new attribute is only exported once it is added to `ALLOWED_ATTRIBUTES` or `METRIC_ATTRIBUTES`; `src/attributes.test.ts` and `src/metrics.test.ts` check the lists.

## Development

```bash
pnpm --filter @nmi-agro/fdm-otel build
pnpm --filter @nmi-agro/fdm-otel test
```

To look at traces locally, run a sink such as Jaeger (`docker run --rm -p 16686:16686 -p 4318:4318 jaegertracing/jaeger:latest`), set `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://localhost:4318/v1/traces` and open http://localhost:16686.

Jaeger doesn't take metrics. To see them locally, run an OpenTelemetry Collector with its `debug` exporter, which prints each export, set `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=http://localhost:4318/v1/metrics` and a short `OTEL_METRIC_EXPORT_INTERVAL` such as `5000`.
