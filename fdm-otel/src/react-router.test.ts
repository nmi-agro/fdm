import { SpanKind, SpanStatusCode } from "@opentelemetry/api"
import {
  data,
  type InstrumentationHandlerResult,
  type InstrumentationServerHandlerResult,
  type InstrumentRequestHandlerFunction,
  type InstrumentRouteFunction,
  UNSAFE_ErrorResponseImpl,
} from "react-router"
import { describe, expect, it } from "vitest"
import { ATTR } from "./attributes"
import { createReactRouterInstrumentation } from "./react-router"
import { setRequestAttributes } from "./span"
import { setupTestTelemetry } from "./test-utils"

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

const params = { b_id_farm: "farm-1", calendar: "2025" }
const info = {
  request: {
    method: "GET",
    url: "http://localhost/farm/farm-1/2025/field",
    headers: new Headers({
      traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
    }),
  },
  context: undefined,
}
const success: InstrumentationHandlerResult = { status: "success", error: undefined }

describe("createReactRouterInstrumentation", () => {
  it("creates a request span named after the route pattern, with a loader span as child", async () => {
    const { request, loader } = instrument()
    await request(async () => {
      await loader(
        async () => {
          setRequestAttributes({ [ATTR.PRINCIPAL_ID]: "user-1" })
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
      [ATTR.FARM_ID]: "farm-1",
      [ATTR.CALENDAR]: "2025",
      [ATTR.PRINCIPAL_ID]: "user-1",
      [ATTR.DB_QUERY_COUNT]: 0,
    })
    expect(loaderSpan?.name).toBe("loader routes/farm.$b_id_farm.$calendar.field._index")
    expect(loaderSpan?.parentSpanContext?.spanId).toBe(requestSpan?.spanContext().spanId)
    expect(loaderSpan?.attributes[ATTR.FARM_ID]).toBe("farm-1")
  })

  it("treats a thrown redirect as a normal outcome and an error as a failure", async () => {
    const { request, action } = instrument()
    await request(async () => {
      await action(
        async () => ({ status: "error", error: new Response(null, { status: 302 }) as never }),
        { ...info, params } as never,
      )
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

    const spans = await getSpans()
    const [redirect, failure] = spans.filter((span) => span.name.startsWith("action "))
    expect(redirect.status.code).toBe(SpanStatusCode.UNSET)
    expect(redirect.attributes["http.response.status_code"]).toBe(302)
    expect(failure.status.code).toBe(SpanStatusCode.ERROR)
    expect(failure.attributes["error.type"]).toBe("RangeError")
    const requestSpan = spans.find((span) => span.kind === SpanKind.SERVER)
    expect(requestSpan?.name).toBe("GET")
    expect(requestSpan?.attributes[ATTR.OUTCOME]).toBe("error")
    expect(requestSpan?.status.code).toBe(SpanStatusCode.ERROR)
  })

  it("treats a thrown client error from data() as an outcome and a server error as a failure", async () => {
    const { request, loader } = instrument()
    await request(async () => {
      await loader(
        async () => ({ status: "error", error: data("Not found", { status: 404 }) as never }),
        { ...info, params } as never,
      )
      await loader(
        async () => ({ status: "error", error: data("Unavailable", { status: 503 }) as never }),
        { ...info, params } as never,
      )
      await loader(
        async () => ({
          status: "error",
          error: new UNSAFE_ErrorResponseImpl(403, "Forbidden", null) as never,
        }),
        { ...info, params } as never,
      )
      return { ...success, statusCode: 404, meta: undefined }
    }, info)

    const [notFound, unavailable, forbidden] = (await getSpans()).filter((span) =>
      span.name.startsWith("loader "),
    )
    expect(forbidden.status.code).toBe(SpanStatusCode.UNSET)
    expect(forbidden.attributes["http.response.status_code"]).toBe(403)
    expect(notFound.status.code).toBe(SpanStatusCode.UNSET)
    expect(notFound.attributes["http.response.status_code"]).toBe(404)
    expect(notFound.attributes).not.toHaveProperty("error.type")
    expect(unavailable.status.code).toBe(SpanStatusCode.ERROR)
    expect(unavailable.attributes["http.response.status_code"]).toBe(503)
  })

  it("does not export route parameters that are not an id or a calendar year", async () => {
    const { request, loader } = instrument()
    const odd = { b_id_farm: "jane@example.com", calendar: "Jane Doe" }
    await request(async () => {
      await loader(async () => success, { ...info, params: odd } as never)
      return {
        ...success,
        statusCode: 200,
        meta: { url: new URL(info.request.url), pattern: "farm/:b_id_farm/:calendar", params: odd },
      } satisfies InstrumentationServerHandlerResult
    }, info)

    const exported = JSON.stringify((await getSpans()).map((span) => span.attributes))
    expect(exported).not.toContain("jane")
    expect(exported).not.toContain("Jane")
  })
})
