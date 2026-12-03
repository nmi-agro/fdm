import { describe, expect, it } from "vitest"
import {
  buildApiKeyPermissions,
  isScopeDenied,
  parseApiKeyScope,
  SCOPE_DENIED,
} from "./api-key-scope"
import { BaseError } from "./error"

describe("parseApiKeyScope", () => {
  it("should give full access to a key without permissions", () => {
    for (const permissions of [undefined, null, "", "{}"]) {
      expect(parseApiKeyScope({ permissions })).toEqual({
        actions: ["read", "write", "share"],
        farm_ids: null,
        organization_ids: null,
      })
    }
  })

  it("should read the stored JSON string and the parsed object alike", () => {
    const permissions = { actions: ["read"], farm: ["farm-1", "farm-2"] }
    const expected = { actions: ["read"], farm_ids: ["farm-1", "farm-2"], organization_ids: null }
    expect(parseApiKeyScope({ permissions })).toEqual(expected)
    expect(parseApiKeyScope({ permissions: JSON.stringify(permissions) })).toEqual(expected)
  })

  it("should read organization restrictions", () => {
    expect(
      parseApiKeyScope({ permissions: { actions: ["read", "write"], organization: ["org-1"] } }),
    ).toEqual({ actions: ["read", "write"], farm_ids: null, organization_ids: ["org-1"] })
  })

  it("should ignore unknown actions, including list", () => {
    expect(
      parseApiKeyScope({ permissions: { actions: ["read", "list", "delete"] } }).actions,
    ).toEqual(["read"])
  })

  it("should grant nothing for a malformed field", () => {
    expect(parseApiKeyScope({ permissions: "{not json" }).actions).toEqual([])
  })
})

describe("buildApiKeyPermissions", () => {
  it("should build the stored permissions", () => {
    expect(
      buildApiKeyPermissions({
        actions: ["write", "read"],
        farm_ids: ["farm-1", "farm-1"],
        organization_ids: null,
      }),
    ).toEqual({ actions: ["read", "write"], farm: ["farm-1"] })
    expect(
      buildApiKeyPermissions({ actions: ["read"], farm_ids: null, organization_ids: ["org-1"] }),
    ).toEqual({ actions: ["read"], organization: ["org-1"] })
  })

  it("should round-trip through parseApiKeyScope", () => {
    const scope = { actions: ["read" as const], farm_ids: null, organization_ids: ["org-1"] }
    expect(parseApiKeyScope({ permissions: buildApiKeyPermissions(scope) })).toEqual(scope)
  })

  it("should reject a scope with both farms and organizations", () => {
    expect(() =>
      buildApiKeyPermissions({ actions: ["read"], farm_ids: ["f"], organization_ids: ["o"] }),
    ).toThrowError()
  })

  it("should reject a scope without actions", () => {
    expect(() =>
      buildApiKeyPermissions({ actions: [], farm_ids: null, organization_ids: null }),
    ).toThrowError()
  })
})

describe("isScopeDenied", () => {
  it("should find the scope denial in the cause chain", () => {
    const err = new BaseError("Exception for getFarm", { cause: new Error(SCOPE_DENIED) })
    expect(isScopeDenied(err)).toBe(true)
    expect(isScopeDenied(new Error("Permission denied"))).toBe(false)
    expect(isScopeDenied("not an error")).toBe(false)
  })
})
