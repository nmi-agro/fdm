import { SpanKind, SpanStatusCode } from "@opentelemetry/api"
import {
  createStaticHandler,
  data,
  type InstrumentationHandlerResult,
  type InstrumentationServerHandlerResult,
  type InstrumentRequestHandlerFunction,
  type InstrumentRouteFunction,
  redirect,
} from "react-router"
import { describe, expect, it } from "vitest"
import { ATTR, principalAttributes } from "./attributes"
import { createReactRouterInstrumentation, headersGetter } from "./react-router"
import { setRequestAttributes } from "./span"
import { getHistogram, setupTestTelemetry } from "./test-utils"

const getSpans = setupTestTelemetry()

type Handler = Parameters<InstrumentRequestHandlerFunction>[0]
type Route = Parameters<InstrumentRouteFunction>[0]
type RequestInstrument = NonNullable<Parameters<Handler["instrument"]>[0]["request"]>
type RouteInstruments = Parameters<Route["instrument"]>[0]

/** Applies the instrumentation to a fake request handler and route, and returns the wrappers. */
function instrument() {
  const instrumentation = createReactRouterInstrumentation()
  let request: RequestInstrument | undefined
  let route: RouteInstruments | undefined
  instrumentation.handler?.({ instrument: (i) => (request = i.request) })
  instrumentation.route?.({
    id: "routes/farm.$b_id_farm.$calendar.field._index",
    index: true,
    path: undefined,
    instrument: (i) => (route = i),
  })
  if (!request || !route?.loader || !route.action) throw new Error("Not instrumented")
  return { request, loader: route.loader, action: route.action }
}

const params = { b_id_farm: "Bq7HcM9dRtWk8nPz", calendar: "2025" }
/** A made-up PostHog session id: a UUID, as posthog-js makes it. */
const POSTHOG_SESSION_ID = "0193a6b2-7c4d-7e8f-9a0b-1c2d3e4f5a6b"
const info = {
  request: {
    method: "GET",
    url: "http://localhost/farm/Bq7HcM9dRtWk8nPz/2025/field",
    headers: new Headers({
      traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
      // As posthog-js sends it with `tracing_headers`
      "X-POSTHOG-SESSION-ID": POSTHOG_SESSION_ID,
    }),
  },
  context: undefined,
}
const success: InstrumentationHandlerResult = { status: "success", error: undefined }

describe("headersGetter", () => {
  it("reads a header and lists no names, as React Router only gives its get", () => {
    const headers = new Headers({ traceparent: "00-abc-def-01" })
    expect(headersGetter.get(headers, "traceparent")).toBe("00-abc-def-01")
    expect(headersGetter.get(headers, "tracestate")).toBeUndefined()
    expect(headersGetter.keys(headers)).toEqual([])
  })
})

describe("createReactRouterInstrumentation", () => {
  it("creates a request span named after the route pattern, with a loader span as child", async () => {
    const { request, loader } = instrument()
    await request(async () => {
      await loader(
        async () => {
          setRequestAttributes(principalAttributes("user-1"))
          return success
        },
        {
          ...info,
          params,
          pattern: "/farm/:b_id_farm/:calendar/field",
          unstable_pattern: "",
        } as never,
      )
      return {
        ...success,
        statusCode: 200,
        meta: {
          url: new URL(info.request.url),
          // As React Router reports it: without a leading slash
          pattern: "farm/:b_id_farm/:calendar/field",
          params,
        },
      } satisfies InstrumentationServerHandlerResult
    }, info)

    const spans = await getSpans()
    const requestSpan = spans.find((span) => span.kind === SpanKind.SERVER)
    const loaderSpan = spans.find((span) => span.name.startsWith("loader "))
    expect(requestSpan?.name).toBe("GET /farm/:b_id_farm/:calendar/field")
    expect(requestSpan?.spanContext().traceId).toBe("0af7651916cd43dd8448eb211c80319c")
    expect(requestSpan?.attributes).toMatchObject({
      "http.route": "/farm/:b_id_farm/:calendar/field",
      "http.response.status_code": 200,
      [ATTR.CHANNEL]: "app",
      [ATTR.OUTCOME]: "ok",
      [ATTR.FARM_ID]: "Bq7HcM9dRtWk8nPz",
      [ATTR.CALENDAR]: "2025",
      [ATTR.PRINCIPAL_ID]: "user-1",
      [ATTR.POSTHOG_DISTINCT_ID]: "user-1",
      [ATTR.POSTHOG_SESSION_ID]: POSTHOG_SESSION_ID,
      [ATTR.DB_QUERY_COUNT]: 0,
    })
    expect(loaderSpan?.name).toBe("loader routes/farm.$b_id_farm.$calendar.field._index")
    expect(loaderSpan?.parentSpanContext?.spanId).toBe(requestSpan?.spanContext().spanId)
    expect(loaderSpan?.attributes[ATTR.FARM_ID]).toBe("Bq7HcM9dRtWk8nPz")
  })

  it("marks the request span as failed for an error and for a server error response", async () => {
    const { request, action } = instrument()
    await request(async () => {
      await action(async () => ({ status: "error", error: new RangeError("out of range") }), {
        ...info,
        params,
      } as never)
      return {
        status: "error",
        error: new RangeError("out of range"),
        statusCode: 500,
        meta: undefined,
      } satisfies InstrumentationServerHandlerResult
    }, info)
    // A thrown data("…", { status: 503 }) reaches the request as a success with its status code
    await request(async () => ({ ...success, statusCode: 503, meta: undefined }), info)

    const spans = await getSpans()
    const failure = spans.find((span) => span.name.startsWith("action "))
    expect(failure?.status.code).toBe(SpanStatusCode.ERROR)
    expect(failure?.attributes["error.type"]).toBe("RangeError")
    const [failed, unavailable] = spans.filter((span) => span.kind === SpanKind.SERVER)
    expect(failed.name).toBe("GET")
    expect(failed.attributes[ATTR.OUTCOME]).toBe("error")
    expect(failed.status.code).toBe(SpanStatusCode.ERROR)
    expect(unavailable.attributes["http.response.status_code"]).toBe(503)
    expect(unavailable.status.code).toBe(SpanStatusCode.ERROR)
  })

  it("marks a loader span as failed only for a thrown Error, as React Router reports it", async () => {
    // Runs the loaders through React Router itself, so the instrumentation gets the results
    // that React Router passes on
    const loaders: Record<string, () => never> = {
      redirect: () => {
        throw redirect("/signin")
      },
      "not-found": () => {
        throw data("Not found", { status: 404 })
      },
      unavailable: () => {
        throw data("Unavailable", { status: 503 })
      },
      failure: () => {
        throw new RangeError("out of range")
      },
    }
    const { query } = createStaticHandler(
      Object.entries(loaders).map(([id, loader]) => ({ id, path: `/${id}`, loader })),
      { instrumentations: [createReactRouterInstrumentation()] },
    )
    for (const id of Object.keys(loaders)) await query(new Request(`http://localhost/${id}`))

    const spans = await getSpans()
    const loaderSpan = (id: string) => spans.find((span) => span.name === `loader ${id}`)
    for (const id of ["redirect", "not-found", "unavailable"]) {
      expect(loaderSpan(id)?.status.code).toBe(SpanStatusCode.UNSET)
      expect(loaderSpan(id)?.attributes).not.toHaveProperty("error.type")
    }
    expect(loaderSpan("failure")?.status.code).toBe(SpanStatusCode.ERROR)
    expect(loaderSpan("failure")?.attributes["error.type"]).toBe("RangeError")
    // Without the PostHog header, as on a full page load, the request has no PostHog session
    for (const span of spans.filter((span) => span.kind === SpanKind.SERVER)) {
      expect(span.attributes).not.toHaveProperty(ATTR.POSTHOG_SESSION_ID)
    }
  })

  it("records the duration and query count of each request per route, without ids", async () => {
    const { request } = instrument()
    const odd = { ...info, request: { ...info.request, method: "BREW" } }
    await request(async () => {
      setRequestAttributes(principalAttributes("user-1"))
      return {
        ...success,
        statusCode: 200,
        meta: {
          url: new URL(info.request.url),
          pattern: "farm/:b_id_farm/:calendar/field",
          params,
        },
      } satisfies InstrumentationServerHandlerResult
    }, info)
    await request(
      async () => ({
        status: "error",
        error: new RangeError("out of range"),
        statusCode: 500,
        meta: undefined,
      }),
      odd,
    )
    // A thrown data("…", { status: 503 }) arrives as a success with a server error status
    await request(async () => ({ ...success, statusCode: 503, meta: undefined }), info)

    const durations = await getHistogram("http.server.request.duration")
    expect(durations.map(({ attributes, count }) => ({ attributes, count }))).toEqual([
      {
        attributes: {
          "http.request.method": "GET",
          "http.route": "/farm/:b_id_farm/:calendar/field",
          "http.response.status_code": 200,
        },
        count: 1,
      },
      {
        // An unknown method does not add a series of its own
        attributes: {
          "http.request.method": "_OTHER",
          "http.response.status_code": 500,
          "error.type": "RangeError",
        },
        count: 1,
      },
      {
        attributes: {
          "http.request.method": "GET",
          "http.response.status_code": 503,
          "error.type": "503",
        },
        count: 1,
      },
    ])
    expect(await getHistogram("fdm.request.db.query_count")).toEqual([
      {
        attributes: {
          "http.request.method": "GET",
          "http.route": "/farm/:b_id_farm/:calendar/field",
        },
        count: 1,
        sum: 0,
      },
      { attributes: { "http.request.method": "_OTHER" }, count: 1, sum: 0 },
      { attributes: { "http.request.method": "GET" }, count: 1, sum: 0 },
    ])
  })

  it("does not export route parameters or a PostHog session id of another shape", async () => {
    const { request, loader } = instrument()
    const odd = { b_id_farm: "jane@example.com", calendar: "Jane Doe" }
    const oddInfo = {
      ...info,
      request: { ...info.request, headers: new Headers({ "X-POSTHOG-SESSION-ID": "Jane Doe" }) },
    }
    await request(async () => {
      await loader(async () => success, { ...info, params: odd } as never)
      return {
        ...success,
        statusCode: 200,
        meta: { url: new URL(info.request.url), pattern: "farm/:b_id_farm/:calendar", params: odd },
      } satisfies InstrumentationServerHandlerResult
    }, oddInfo)

    const exported = JSON.stringify((await getSpans()).map((span) => span.attributes))
    expect(exported).not.toContain("jane")
    expect(exported).not.toContain("Jane")
  })
})
