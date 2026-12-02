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
})
