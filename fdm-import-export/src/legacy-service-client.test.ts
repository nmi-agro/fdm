import { describe, expect, it, vi } from "vitest"
import { authorized, endpoint } from "./legacy-service-client"

describe("endpoint", () => {
  it("should use the configured base URL", () => {
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "http://localhost:8084")
    expect(endpoint("/health")).toBe("http://localhost:8084/health")
    vi.unstubAllEnvs()
  })

  it("should remove one / as necassary", () => {
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "http://localhost:8084/")
    expect(endpoint("/health")).toBe("http://localhost:8084/health")
    vi.unstubAllEnvs()
  })

  it("should not add or remove / when not necessary when there is one in the rest of the URL", () => {
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "http://localhost:8084")
    expect(endpoint("/health")).toBe("http://localhost:8084/health")
    vi.unstubAllEnvs()
  })

  it("should not add or remove / when there is one in the base URL", () => {
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "http://localhost:8084/")
    expect(endpoint("health")).toBe("http://localhost:8084/health")
    vi.unstubAllEnvs()
  })

  it("should insert one / as necessary", () => {
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "http://localhost:8084")
    expect(endpoint("health")).toBe("http://localhost:8084/health")
    vi.unstubAllEnvs()
  })

  it("should use http://localhost:8080 by default", () => {
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "")
    expect(endpoint("health")).toBe("http://localhost:8080/health")
    vi.unstubAllEnvs()
  })
})

describe("authorized", () => {
  it("should return RequestInit as is if it is not an object", () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "legacy-service-id-token")
    expect(authorized(null as unknown as RequestInit)).toBeNull()
    vi.unstubAllEnvs()
  })

  it("should return RequestInit as is without a configured token", () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "")
    const init = { method: "GET" }
    expect(authorized(init)).toBe(init)
    vi.unstubAllEnvs()
  })

  it("should add the Authorization header when there are no headers", () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "tok")
    expect(authorized({ method: "POST" })).toEqual({
      method: "POST",
      headers: { Authorization: "Bearer tok" },
    })
    vi.unstubAllEnvs()
  })

  it.each([
    ["plain object", { "Content-Type": "application/json" }],
    ["array of pairs", [["Content-Type", "application/json"]] as [string, string][]],
    ["Headers instance", new Headers({ "Content-Type": "application/json" })],
  ])("should keep existing headers given as %s", (_name, headers) => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "tok")
    expect(authorized({ headers }).headers).toEqual({
      Authorization: "Bearer tok",
      "content-type": "application/json",
    })
    vi.unstubAllEnvs()
  })

  it("should let a caller-provided Authorization header win", () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "tok")
    expect(authorized({ headers: { authorization: "Bearer other" } }).headers).toEqual({
      Authorization: "Bearer other",
    })
    vi.unstubAllEnvs()
  })
})
