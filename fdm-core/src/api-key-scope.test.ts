import { describe, expect, it } from "vitest"
import { type ApiKeyScope, buildApiKeyPermissions, parseApiKeyScope } from "./api-key-scope"

describe("parseApiKeyScope", () => {
  it("should give full access to a key without permissions", () => {
    for (const permissions of [undefined, null, "", "{}"]) {
      expect(parseApiKeyScope({ permissions })).toEqual({ write: true, resources: null })
    }
  })

  it("should read the stored JSON string and the parsed object alike", () => {
    const permissions = { actions: ["read"], farm: ["farm-1", "farm-2"] }
    const expected: ApiKeyScope = {
      write: false,
      resources: { farm_ids: ["farm-1", "farm-2"], farm_group_ids: [], organization_ids: [] },
    }
    expect(parseApiKeyScope({ permissions })).toEqual(expected)
    expect(parseApiKeyScope({ permissions: JSON.stringify(permissions) })).toEqual(expected)
  })

  it("should read farm groups and organizations", () => {
    expect(
      parseApiKeyScope({
        permissions: {
          actions: ["read", "write"],
          farm_group: ["group-1"],
          organization: ["org-1"],
        },
      }),
    ).toEqual({
      write: true,
      resources: { farm_ids: [], farm_group_ids: ["group-1"], organization_ids: ["org-1"] },
    })
  })

  it("should let a key with write also share", () => {
    expect(parseApiKeyScope({ permissions: { actions: ["read", "write", "share"] } })).toEqual({
      write: true,
      resources: null,
    })
  })

  it("should reject a malformed field rather than grant access", () => {
    expect(() => parseApiKeyScope({ permissions: "{not json" })).toThrow()
    expect(() => parseApiKeyScope({ permissions: { farm: "farm-1" } as never })).toThrow()
  })
})

describe("buildApiKeyPermissions", () => {
  it("should store a key for all farms without a restriction", () => {
    expect(buildApiKeyPermissions({ write: true, resources: null })).toEqual({
      actions: ["read", "write"],
    })
    expect(buildApiKeyPermissions({ write: false, resources: null })).toEqual({
      actions: ["read"],
    })
  })

  it("should store the restriction without duplicates", () => {
    expect(
      buildApiKeyPermissions({
        write: false,
        resources: {
          farm_ids: ["farm-1", "farm-1"],
          farm_group_ids: ["group-1"],
          organization_ids: [],
        },
      }),
    ).toEqual({ actions: ["read"], farm: ["farm-1"], farm_group: ["group-1"], organization: [] })
  })

  it("should round-trip through parseApiKeyScope", () => {
    const scope: ApiKeyScope = {
      write: true,
      resources: { farm_ids: [], farm_group_ids: [], organization_ids: ["org-1"] },
    }
    expect(parseApiKeyScope({ permissions: buildApiKeyPermissions(scope) })).toEqual(scope)
  })
})
