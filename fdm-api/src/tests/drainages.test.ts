import { beforeEach, describe, expect, it, vi } from "vitest"
import type { FdmApiServices } from "../index"
import { createFdmApi } from "../index"

const mockAuth = { api: { verifyApiKey: vi.fn() } } as any
const mockFdm = {
  insert: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
  onConflictDoUpdate: vi.fn().mockReturnThis(),
  returning: vi.fn().mockResolvedValue([{ count: 1, lastRequest: Date.now() }]),
} as any
const config = { appName: "Test App", appUrl: "https://test.example.com" }

function validKey() {
  mockAuth.api.verifyApiKey.mockResolvedValue({
    valid: true,
    error: null,
    key: { id: "key-1", referenceId: "user-1", name: "Test key" },
  })
}

function makeApp(services: Partial<FdmApiServices> = {}) {
  return createFdmApi(mockFdm, mockAuth, config, {
    countFieldsOfFarms: async () => ({}),
    ...services,
  })
}

const headers = { "x-api-key": "valid" }
const jsonHeaders = { ...headers, "content-type": "application/json" }

/** An error as fdm-core throws it: a wrapper with the original error as `cause`. */
function coreError(name: string, message: string): Error {
  const cause = new Error(message)
  cause.name = name
  return new Error(`Exception for ${name}`, { cause })
}

const level = {
  b_id_drainage_level: "level-1",
  b_id_drainage: "drain-1",
  b_drainage_level_date: new Date("2025-04-01T00:00:00Z"),
  b_drainage_level: 30,
  created: new Date(),
  updated: null,
}

const flushing = {
  b_id_drainage_flushing: "flush-1",
  b_id_drainage: "drain-1",
  b_drainage_flushing_date: new Date("2024-03-01T00:00:00Z"),
  created: new Date(),
  updated: null,
}

const drainage = {
  b_id_drainage: "drain-1",
  b_id: "field-1",
  b_drainage_type: "controlled" as const,
  b_drainage_depth: 120,
  b_drainage_spacing: 8,
  b_drainage_envelope: "coconut" as const,
  b_drainage_layout: null,
  b_drainage_diameter: 60,
  b_drainage_slope: null,
  b_drainage_komo: true,
  b_drainage_start: new Date("2020-05-01T00:00:00Z"),
  b_drainage_end: null,
  levels: [level],
  flushings: [flushing],
  created: new Date(),
  updated: null,
}

const status = {
  b_id_subpolder: "sub-1",
  b_id: "field-1",
  b_subpolder: true,
  b_subpolder_date: new Date("2018-01-01T00:00:00Z"),
  created: new Date(),
  updated: null,
}

describe("GET /fields/:b_id/drainages", () => {
  beforeEach(validKey)

  it("returns 200 with the serialised drainages", async () => {
    const getDrainages = vi.fn().mockResolvedValue([drainage])
    const app = makeApp({ getDrainages })
    const res = await app.request("/fields/field-1/drainages?from=2025-01-01&to=2025-12-31", {
      headers,
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data[0]).toMatchObject({
      b_id_drainage: "drain-1",
      b_drainage_type: "controlled",
      b_drainage_start: "2020-05-01",
      b_drainage_end: null,
      b_drainage_komo: true,
      levels: [{ b_id_drainage_level: "level-1", b_drainage_level_date: "2025-04-01" }],
      flushings: [{ b_drainage_flushing_date: "2024-03-01" }],
    })
    expect(getDrainages.mock.calls[0][3]).toEqual({
      start: new Date("2025-01-01"),
      end: new Date("2025-12-31"),
    })
  })

  it("returns 401 without an API key", async () => {
    const res = await makeApp().request("/fields/field-1/drainages")
    expect(res.status).toBe(401)
  })

  it("returns 403 when the principal lacks access", async () => {
    const app = makeApp({
      getDrainages: vi.fn().mockRejectedValue(new Error("Permission denied")),
    })
    const res = await app.request("/fields/field-1/drainages", { headers })
    expect(res.status).toBe(403)
  })
})

describe("GET /farms/:b_id_farm/drainages", () => {
  beforeEach(validKey)

  it("returns the drainages of all fields, sorted by field", async () => {
    const app = makeApp({
      getDrainagesForFarm: vi.fn().mockResolvedValue(
        new Map([
          ["field-2", [{ ...drainage, b_id: "field-2", b_id_drainage: "drain-2" }]],
          ["field-1", [drainage]],
        ]),
      ),
    })
    const res = await app.request("/farms/farm-1/drainages", { headers })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.map((d: { b_id: string }) => d.b_id)).toEqual(["field-1", "field-2"])
  })
})

describe("POST /fields/:b_id/drainages", () => {
  beforeEach(validKey)

  it("returns 201 with the new drainage and its location", async () => {
    const addDrainage = vi.fn().mockResolvedValue("drain-1")
    const app = makeApp({ addDrainage, getDrainage: vi.fn().mockResolvedValue(drainage) })
    const res = await app.request("/fields/field-1/drainages", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({
        b_drainage_type: "controlled",
        b_drainage_depth: 120,
        b_drainage_komo: null,
        b_drainage_start: "2020-05-01",
      }),
    })
    expect(res.status).toBe(201)
    expect(res.headers.get("location")).toContain("/drainages/drain-1")
    expect(addDrainage).toHaveBeenCalledWith(mockFdm, "user-1", "field-1", "controlled", {
      b_drainage_depth: 120,
      b_drainage_komo: null,
      b_drainage_start: new Date("2020-05-01"),
      b_drainage_end: undefined,
    })
  })

  it("keeps the base path in the locations of a new and a replacing drainage", async () => {
    const app = createFdmApi(
      mockFdm,
      mockAuth,
      { ...config, basePath: "/api" },
      {
        countFieldsOfFarms: async () => ({}),
        addDrainage: vi.fn().mockResolvedValue("drain-1"),
        replaceDrainage: vi.fn().mockResolvedValue("drain-2"),
        getDrainage: vi.fn().mockImplementation((_fdm, _principal, b_id_drainage: string) => ({
          ...drainage,
          b_id_drainage,
        })),
      },
    )
    const created = await app.request("http://localhost/api/fields/field-1/drainages", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_type: "controlled" }),
    })
    expect(created.status).toBe(201)
    expect(created.headers.get("location")).toBe("http://localhost/api/drainages/drain-1")

    const replaced = await app.request("http://localhost/api/drainages/drain-1/replace", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_type: "conventional", b_drainage_start: "2025-04-01" }),
    })
    expect(replaced.status).toBe(201)
    expect(replaced.headers.get("location")).toBe("http://localhost/api/drainages/drain-2")
  })

  it("returns 400 for an unknown drainage type", async () => {
    const res = await makeApp().request("/fields/field-1/drainages", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_type: "tile" }),
    })
    expect(res.status).toBe(400)
  })

  it("returns 400 for a spacing of 0", async () => {
    const res = await makeApp().request("/fields/field-1/drainages", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_type: "conventional", b_drainage_spacing: 0 }),
    })
    expect(res.status).toBe(400)
  })

  it("returns 415 without Content-Type: application/json", async () => {
    const res = await makeApp().request("/fields/field-1/drainages", {
      method: "POST",
      headers,
      body: JSON.stringify({ b_drainage_type: "none" }),
    })
    expect(res.status).toBe(415)
  })

  it("returns 422 when the change breaks a drainage rule", async () => {
    const app = makeApp({
      addDrainage: vi
        .fn()
        .mockRejectedValue(
          coreError("DrainageRuleError", "The field already has a drainage in this period"),
        ),
    })
    const res = await app.request("/fields/field-1/drainages", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_type: "none" }),
    })
    expect(res.status).toBe(422)
    expect(res.headers.get("content-type")).toContain("application/problem+json")
    const body = await res.json()
    expect(body.type).toContain("unprocessable-entity")
    expect(body.detail).toBe("The field already has a drainage in this period")
  })
})

describe("GET /drainages/:b_id_drainage", () => {
  beforeEach(validKey)

  it("returns 200 with the drainage", async () => {
    const app = makeApp({ getDrainage: vi.fn().mockResolvedValue(drainage) })
    const res = await app.request("/drainages/drain-1", { headers })
    expect(res.status).toBe(200)
    expect((await res.json()).b_id_drainage).toBe("drain-1")
  })

  it("returns 404 when the drainage does not exist", async () => {
    const app = makeApp({
      getDrainage: vi
        .fn()
        .mockRejectedValue(coreError("DrainageNotFoundError", "Drainage does not exist")),
    })
    const res = await app.request("/drainages/missing", { headers })
    expect(res.status).toBe(404)
    expect((await res.json()).type).toContain("not-found")
  })
})

describe("PATCH /drainages/:b_id_drainage", () => {
  beforeEach(validKey)

  it("passes null to clear a value and leaves out what the body leaves out", async () => {
    const updateDrainage = vi.fn().mockResolvedValue(undefined)
    const app = makeApp({ updateDrainage, getDrainage: vi.fn().mockResolvedValue(drainage) })
    const res = await app.request("/drainages/drain-1", {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_end: "2025-12-31", b_drainage_envelope: null }),
    })
    expect(res.status).toBe(200)
    expect(updateDrainage).toHaveBeenCalledWith(mockFdm, "user-1", "drain-1", {
      b_drainage_envelope: null,
      b_drainage_type: undefined,
      b_drainage_start: undefined,
      b_drainage_end: new Date("2025-12-31"),
    })
  })

  it("returns 400 when the body is empty", async () => {
    const res = await makeApp().request("/drainages/drain-1", {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({}),
    })
    expect(res.status).toBe(400)
  })
})

describe("POST /drainages/:b_id_drainage/replace", () => {
  beforeEach(validKey)

  it("returns 201 with the new drainage", async () => {
    const replaceDrainage = vi.fn().mockResolvedValue("drain-2")
    const getDrainage = vi
      .fn()
      .mockResolvedValue({ ...drainage, b_id_drainage: "drain-2", levels: [], flushings: [] })
    const app = makeApp({ replaceDrainage, getDrainage })
    const res = await app.request("/drainages/drain-1/replace", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_type: "conventional", b_drainage_start: "2026-03-01" }),
    })
    expect(res.status).toBe(201)
    expect((await res.json()).b_id_drainage).toBe("drain-2")
    expect(replaceDrainage).toHaveBeenCalledWith(
      mockFdm,
      "user-1",
      "drain-1",
      "conventional",
      new Date("2026-03-01"),
      { b_drainage_end: undefined },
    )
    expect(getDrainage).toHaveBeenCalledWith(mockFdm, "user-1", "drain-2")
  })

  it("returns 400 without a start date", async () => {
    const res = await makeApp().request("/drainages/drain-1/replace", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_type: "conventional" }),
    })
    expect(res.status).toBe(400)
  })
})

describe("DELETE /drainages/:b_id_drainage", () => {
  beforeEach(validKey)

  it("returns 204 on success", async () => {
    const app = makeApp({ removeDrainage: vi.fn().mockResolvedValue(undefined) })
    const res = await app.request("/drainages/drain-1", { method: "DELETE", headers })
    expect(res.status).toBe(204)
  })

  it("returns 403 when the principal lacks permission", async () => {
    const app = makeApp({
      removeDrainage: vi.fn().mockRejectedValue(new Error("Permission denied")),
    })
    const res = await app.request("/drainages/drain-1", { method: "DELETE", headers })
    expect(res.status).toBe(403)
  })
})

describe("level settings", () => {
  beforeEach(validKey)

  it("lists the level settings of a drainage", async () => {
    const app = makeApp({ getDrainage: vi.fn().mockResolvedValue(drainage) })
    const res = await app.request("/drainages/drain-1/levels", { headers })
    expect(res.status).toBe(200)
    expect((await res.json()).data).toEqual([
      {
        b_id_drainage_level: "level-1",
        b_id_drainage: "drain-1",
        b_drainage_level_date: "2025-04-01",
        b_drainage_level: 30,
      },
    ])
  })

  it("adds a level setting and returns it", async () => {
    const addDrainageLevel = vi.fn().mockResolvedValue("level-1")
    const app = makeApp({ addDrainageLevel, getDrainageLevel: vi.fn().mockResolvedValue(level) })
    const res = await app.request("/drainages/drain-1/levels", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_level_date: "2025-04-01", b_drainage_level: 30 }),
    })
    expect(res.status).toBe(201)
    expect(addDrainageLevel).toHaveBeenCalledWith(
      mockFdm,
      "user-1",
      "drain-1",
      new Date("2025-04-01"),
      30,
    )
  })

  it("refuses a level above the surface", async () => {
    const res = await makeApp().request("/drainages/drain-1/levels", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_level_date: "2025-04-01", b_drainage_level: -5 }),
    })
    expect(res.status).toBe(400)
  })

  it("corrects and deletes a level setting", async () => {
    const updateDrainageLevel = vi.fn().mockResolvedValue(undefined)
    const app = makeApp({
      updateDrainageLevel,
      getDrainageLevel: vi.fn().mockResolvedValue({ ...level, b_drainage_level: 40 }),
      removeDrainageLevel: vi.fn().mockResolvedValue(undefined),
    })
    const patched = await app.request("/drainage-levels/level-1", {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_level: 40 }),
    })
    expect(patched.status).toBe(200)
    expect((await patched.json()).b_drainage_level).toBe(40)
    expect(updateDrainageLevel).toHaveBeenCalledWith(mockFdm, "user-1", "level-1", {
      b_drainage_level_date: undefined,
      b_drainage_level: 40,
    })

    const deleted = await app.request("/drainage-levels/level-1", { method: "DELETE", headers })
    expect(deleted.status).toBe(204)
  })

  it("returns 404 for a missing level setting", async () => {
    const app = makeApp({
      updateDrainageLevel: vi
        .fn()
        .mockRejectedValue(
          coreError("DrainageNotFoundError", "Drainage level setting does not exist"),
        ),
    })
    const res = await app.request("/drainage-levels/missing", {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_level: 40 }),
    })
    expect(res.status).toBe(404)
  })
})

describe("flushings", () => {
  beforeEach(validKey)

  it("lists, adds, corrects and deletes flushings", async () => {
    const addDrainageFlushing = vi.fn().mockResolvedValue("flush-1")
    const updateDrainageFlushing = vi.fn().mockResolvedValue(undefined)
    const app = makeApp({
      getDrainage: vi.fn().mockResolvedValue(drainage),
      addDrainageFlushing,
      updateDrainageFlushing,
      getDrainageFlushing: vi.fn().mockResolvedValue(flushing),
      removeDrainageFlushing: vi.fn().mockResolvedValue(undefined),
    })

    const listed = await app.request("/drainages/drain-1/flushings", { headers })
    expect((await listed.json()).data[0].b_drainage_flushing_date).toBe("2024-03-01")

    const created = await app.request("/drainages/drain-1/flushings", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_flushing_date: "2024-03-01" }),
    })
    expect(created.status).toBe(201)
    expect(addDrainageFlushing).toHaveBeenCalledWith(
      mockFdm,
      "user-1",
      "drain-1",
      new Date("2024-03-01"),
    )

    const patched = await app.request("/drainage-flushings/flush-1", {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ b_drainage_flushing_date: "2024-03-02" }),
    })
    expect(patched.status).toBe(200)
    expect(updateDrainageFlushing).toHaveBeenCalledWith(mockFdm, "user-1", "flush-1", {
      b_drainage_flushing_date: new Date("2024-03-02"),
    })

    const deleted = await app.request("/drainage-flushings/flush-1", {
      method: "DELETE",
      headers,
    })
    expect(deleted.status).toBe(204)
  })

  it("returns 400 when the body of a correction is empty", async () => {
    const res = await makeApp().request("/drainage-flushings/flush-1", {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({}),
    })
    expect(res.status).toBe(400)
  })
})

describe("onderbemaling statuses", () => {
  beforeEach(validKey)

  it("lists, records, corrects and deletes statuses", async () => {
    const getSubpolderStatuses = vi.fn().mockResolvedValue([status])
    const addSubpolderStatus = vi.fn().mockResolvedValue("sub-1")
    const updateSubpolderStatus = vi.fn().mockResolvedValue(undefined)
    const app = makeApp({
      getSubpolderStatuses,
      addSubpolderStatus,
      updateSubpolderStatus,
      getSubpolderStatus: vi.fn().mockResolvedValue(status),
      removeSubpolderStatus: vi.fn().mockResolvedValue(undefined),
    })

    const listed = await app.request("/fields/field-1/subpolder-statuses", { headers })
    expect((await listed.json()).data).toEqual([
      {
        b_id_subpolder: "sub-1",
        b_id: "field-1",
        b_subpolder: true,
        b_subpolder_date: "2018-01-01",
      },
    ])

    const created = await app.request("/fields/field-1/subpolder-statuses", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_subpolder: true, b_subpolder_date: "2018-01-01" }),
    })
    expect(created.status).toBe(201)
    expect(addSubpolderStatus).toHaveBeenCalledWith(
      mockFdm,
      "user-1",
      "field-1",
      true,
      new Date("2018-01-01"),
    )

    const patched = await app.request("/subpolder-statuses/sub-1", {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ b_subpolder: false }),
    })
    expect(patched.status).toBe(200)
    expect(updateSubpolderStatus).toHaveBeenCalledWith(mockFdm, "user-1", "sub-1", {
      b_subpolder: false,
      b_subpolder_date: undefined,
    })

    const deleted = await app.request("/subpolder-statuses/sub-1", { method: "DELETE", headers })
    expect(deleted.status).toBe(204)
  })

  it("returns 422 for a second status on the same day", async () => {
    const app = makeApp({
      addSubpolderStatus: vi
        .fn()
        .mockRejectedValue(
          coreError(
            "DrainageRuleError",
            "The field already has an onderbemaling status on this date",
          ),
        ),
    })
    const res = await app.request("/fields/field-1/subpolder-statuses", {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ b_subpolder: false, b_subpolder_date: "2018-01-01" }),
    })
    expect(res.status).toBe(422)
  })
})
