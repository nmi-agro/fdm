/**
 * Tests for rate limits, the audit context and the key scope: MCP calls share the per-key buckets
 * of the REST API, changes are recorded with audit channel `mcp`, and a read-only key can still
 * call read tools.
 */
import { getAuditContext } from "@nmi-agro/fdm-core"
import { afterEach, describe, expect, it, vi } from "vitest"
import { connect, makeApp, rateLimitCounts } from "./helpers"

afterEach(() => {
  for (const key of Object.keys(rateLimitCounts)) delete rateLimitCounts[key]
})

const farm = {
  b_id_farm: "farm-1",
  b_name_farm: "Proefbedrijf",
  b_businessid_farm: null,
  b_address_farm: null,
  b_postalcode_farm: null,
}

describe("rate limits", () => {
  it("counts a tool call in the bucket of its operation, under the same key as REST", async () => {
    const { app, fdm } = makeApp({
      getFarm: vi.fn().mockResolvedValue(farm),
      updateFarm: vi.fn().mockResolvedValue(farm),
    })
    const client = await connect(app)
    await client.callTool({
      name: "update_farm",
      arguments: { b_id_farm: "farm-1", b_name_farm: "Nieuw" },
    })
    expect(fdm.values).toHaveBeenCalledWith(expect.objectContaining({ key: "fdm-api:key-1:write" }))
    await client.close()
  })

  it("counts protocol requests such as tools/list in the general bucket", async () => {
    const { app, fdm } = makeApp()
    const client = await connect(app)
    fdm.values.mockClear()
    await client.listTools()
    expect(fdm.values).toHaveBeenCalledWith(
      expect.objectContaining({ key: "fdm-api:key-1:general" }),
    )
    await client.close()
  })

  it("counts every other message of a batch that also holds a tool call", async () => {
    const { app, fdm } = makeApp({
      getFarm: vi.fn().mockResolvedValue(farm),
      updateFarm: vi.fn().mockResolvedValue(farm),
    })
    const read = (id: number) => ({
      jsonrpc: "2.0",
      id,
      method: "resources/read",
      params: { uri: "fdm://farms/farm-1" },
    })
    await app.request("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "x-api-key": "key",
      },
      body: JSON.stringify([
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          // A write tool, so its own count goes to the write bucket and not to the general one.
          params: { name: "update_farm", arguments: { b_id_farm: "farm-1", b_name_farm: "Nieuw" } },
        },
        read(2),
        read(3),
      ]),
    })
    const generalCounts = fdm.values.mock.calls.filter(
      ([row]: [{ key: string }]) => row.key === "fdm-api:key-1:general",
    )
    expect(generalCounts).toHaveLength(2)
  })

  it("returns a tool error with the seconds to wait when the bucket is full", async () => {
    const getFarm = vi.fn()
    const { app } = makeApp({ getFarm })
    const client = await connect(app)
    rateLimitCounts["fdm-api:key-1:general"] = 121
    const result = await client.callTool({ name: "get_farm", arguments: { b_id_farm: "farm-1" } })
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result.content)).toMatch(/Retry after \d+ s/)
    expect(getFarm).not.toHaveBeenCalled()
    await client.close()
  })

  it("answers 429 with Retry-After when protocol requests exceed the general bucket", async () => {
    const { app } = makeApp()
    rateLimitCounts["fdm-api:key-1:general"] = 121
    const res = await app.request("/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "x-api-key": "key",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    })
    expect(res.status).toBe(429)
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0)
  })
})

describe("audit context", () => {
  it("runs tools with audit channel mcp and the API key as credential", async () => {
    let audit: unknown
    const getFarm = vi.fn(async () => {
      audit = getAuditContext()
      return farm
    })
    const { app } = makeApp({ getFarm })
    const client = await connect(app)
    const result = await client.callTool({ name: "get_farm", arguments: { b_id_farm: "farm-1" } })
    expect(result.isError).toBeFalsy()
    expect(audit).toEqual({
      channel: "mcp",
      credential_id: "key-1",
      scope: { write: true, farm_ids: null, farm_group_ids: null, organization_ids: null },
    })
    await client.close()
  })
})

describe("key scope", () => {
  function readOnlyAuth() {
    return {
      api: {
        verifyApiKey: vi.fn().mockResolvedValue({
          valid: true,
          error: null,
          key: {
            id: "key-1",
            referenceId: "user-1",
            name: "Assistant",
            permissions: { actions: ["read"] },
          },
        }),
      },
    } as any
  }

  it("lets a read-only key call read tools, although every MCP message is a POST", async () => {
    const getFarm = vi.fn().mockResolvedValue(farm)
    const { app } = makeApp({ getFarm }, { auth: readOnlyAuth() })
    const client = await connect(app)
    const result = await client.callTool({ name: "get_farm", arguments: { b_id_farm: "farm-1" } })
    expect(result.isError).toBeFalsy()
    expect(getFarm).toHaveBeenCalled()
    await client.close()
  })

  it("passes the key scope to fdm-core, which denies the write", async () => {
    let scope: unknown
    const updateFarm = vi.fn().mockImplementation(async () => {
      scope = getAuditContext().scope
      throw new Error("Exception for updateFarm", {
        cause: new Error("Principal does not have permission to perform this action"),
      })
    })
    const { app } = makeApp(
      { getFarm: vi.fn().mockResolvedValue(farm), updateFarm },
      { auth: readOnlyAuth() },
    )
    const client = await connect(app)
    const result = await client.callTool({
      name: "update_farm",
      arguments: { b_id_farm: "farm-1", b_name_farm: "Nieuw" },
    })
    expect(result.isError).toBe(true)
    expect(scope).toEqual({
      write: false,
      farm_ids: null,
      farm_group_ids: null,
      organization_ids: null,
    })
    expect(JSON.stringify(result.content)).toContain("permission")
    await client.close()
  })
})
