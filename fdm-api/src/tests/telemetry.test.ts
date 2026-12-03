import { initTelemetry, SpanStatusCode, type Telemetry } from "@nmi-agro/fdm-otel"
import { InMemorySpanExporter } from "@opentelemetry/sdk-trace"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { createFdmApi } from "../index"

const exporter = new InMemorySpanExporter()
const telemetry = initTelemetry({ serviceName: "fdm-api", env: {}, exporter }) as Telemetry

const mockAuth = {
  api: {
    verifyApiKey: vi.fn().mockResolvedValue({
      valid: true,
      error: null,
      key: { id: "key-1", referenceId: "user-1", name: "Test key" },
    }),
  },
} as any

const mockFdm = {
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  onConflictDoUpdate: vi.fn().mockReturnThis(),
  returning: vi.fn().mockResolvedValue([{ count: 1, lastRequest: Date.now() }]),
} as any

const farm = {
  b_id_farm: "Bq7HcM9dRtWk8nPz",
  b_name_farm: "Test farm",
  b_businessid_farm: null,
  b_address_farm: null,
  b_postalcode_farm: null,
  b_id_principal: "user-1",
  b_id_principal_owner: "user-1",
  roles: [],
}

function makeApp(getFarm = vi.fn().mockResolvedValue(farm)) {
  return createFdmApi(
    mockFdm,
    mockAuth,
    { appName: "Test App", appUrl: "https://test.example.com" },
    { countFieldsOfFarms: async () => ({}), getFarm },
  )
}

async function spans() {
  await telemetry.flush()
  return exporter.getFinishedSpans()
}

beforeEach(() => exporter.reset())
afterAll(() => telemetry.shutdown())

describe("request and operation spans", () => {
  it("records the route, principal, operation and farm, with the operation as child", async () => {
    const res = await makeApp().request("/farms/Bq7HcM9dRtWk8nPz?b_name_farm=secret", {
      headers: { "x-api-key": "valid" },
    })
    expect(res.status).toBe(200)

    const all = await spans()
    const request = all.find((span) => span.name === "GET /farms/:b_id_farm")
    const operation = all.find((span) => span.name === "operation getFarm")
    expect(request?.attributes).toMatchObject({
      "http.route": "/farms/:b_id_farm",
      "http.response.status_code": 200,
      "enduser.id": "user-1",
      posthogDistinctId: "user-1",
      "fdm.channel": "api",
      "fdm.operation": "getFarm",
      "fdm.farm.id": "Bq7HcM9dRtWk8nPz",
      "fdm.outcome": "ok",
      "fdm.db.query_count": 0,
    })
    // The query string is not exported
    expect(request?.attributes).not.toHaveProperty("url.full")
    expect(operation?.parentSpanContext?.spanId).toBe(request?.spanContext().spanId)
    expect(operation?.attributes).toMatchObject({
      "fdm.operation": "getFarm",
      "fdm.channel": "api",
      "enduser.id": "user-1",
      posthogDistinctId: "user-1",
      "fdm.outcome": "ok",
    })
  })

  it("records a missing farm as a client error, not a failure", async () => {
    const res = await makeApp(
      vi.fn().mockResolvedValue({ b_id_principal: "u", b_id_principal_owner: "u", roles: [] }),
    ).request("/farms/missing", { headers: { "x-api-key": "valid" } })
    expect(res.status).toBe(404)

    const all = await spans()
    const operation = all.find((span) => span.name === "operation getFarm")
    expect(operation?.attributes["fdm.outcome"]).toBe("client_error")
    expect(operation?.status.code).toBe(SpanStatusCode.UNSET)
    const request = all.find((span) => span.name === "GET /farms/:b_id_farm")
    expect(request?.attributes["fdm.outcome"]).toBe("client_error")
  })

  it("records a permission denial from fdm-core as the 403 that the response gets", async () => {
    const denied = new Error("Exception for getFarm", {
      cause: new Error("Principal does not have permission to perform this action"),
    })
    const res = await makeApp(vi.fn().mockRejectedValue(denied)).request(
      "/farms/Bq7HcM9dRtWk8nPz",
      {
        headers: { "x-api-key": "valid" },
      },
    )
    expect(res.status).toBe(403)

    const operation = (await spans()).find((span) => span.name === "operation getFarm")
    expect(operation?.attributes).toMatchObject({
      "fdm.outcome": "client_error",
      "http.response.status_code": 403,
    })
    expect(operation?.status.code).toBe(SpanStatusCode.UNSET)
  })
})
