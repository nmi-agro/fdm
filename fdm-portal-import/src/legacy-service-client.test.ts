import type { IdTokenClient } from "google-auth-library"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { authorized, endpoint, googleAuth, resetIdTokenClients } from "./legacy-service-client"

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
  beforeEach(() => {
    resetIdTokenClients()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  /** Makes the Google auth client return the given ID token, or fail when it is an Error. */
  function mockIdTokenClient(token: string | Error) {
    return vi.spyOn(googleAuth, "getIdTokenClient").mockImplementation(async () => {
      if (token instanceof Error) {
        throw token
      }
      return {
        getRequestHeaders: async () => new Headers({ Authorization: `Bearer ${token}` }),
      } as unknown as IdTokenClient
    })
  }

  it("should return RequestInit as is if it is not an object", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "legacy-service-id-token")
    await expect(authorized(null as unknown as RequestInit)).resolves.toBeNull()
  })

  it("should return RequestInit as is for a local service without a configured token", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "")
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "http://localhost:8084")
    const getIdTokenClient = mockIdTokenClient("unused")
    const init = { method: "GET" }
    await expect(authorized(init)).resolves.toBe(init)
    expect(getIdTokenClient).not.toHaveBeenCalled()
  })

  it("should add the Authorization header when there are no headers", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "tok")
    await expect(authorized({ method: "POST" })).resolves.toEqual({
      method: "POST",
      headers: { Authorization: "Bearer tok" },
    })
  })

  it.each([
    ["plain object", { "Content-Type": "application/json" }],
    ["array of pairs", [["Content-Type", "application/json"]] as [string, string][]],
    ["Headers instance", new Headers({ "Content-Type": "application/json" })],
  ])("should keep existing headers given as %s", async (_name, headers) => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "tok")
    expect((await authorized({ headers })).headers).toEqual({
      Authorization: "Bearer tok",
      "content-type": "application/json",
    })
  })

  it("should let a caller-provided Authorization header win", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "tok")
    expect((await authorized({ headers: { authorization: "Bearer other" } })).headers).toEqual({
      Authorization: "Bearer other",
    })
  })

  it("should get an ID token with the origin of a deployed service as audience", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "")
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "https://legacy.example.com/api/")
    const getIdTokenClient = mockIdTokenClient("id-token")

    expect((await authorized({ method: "POST" })).headers).toEqual({
      Authorization: "Bearer id-token",
    })
    expect(getIdTokenClient).toHaveBeenCalledWith("https://legacy.example.com")
  })

  it("should prefer the configured token over an ID token", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "tok")
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "https://legacy.example.com")
    const getIdTokenClient = mockIdTokenClient("id-token")

    expect((await authorized({})).headers).toEqual({ Authorization: "Bearer tok" })
    expect(getIdTokenClient).not.toHaveBeenCalled()
  })

  it("should reuse the ID token client of an audience", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "")
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "https://legacy.example.com")
    const getIdTokenClient = mockIdTokenClient("id-token")

    await authorized({})
    await authorized({})
    expect(getIdTokenClient).toHaveBeenCalledTimes(1)
  })

  it("should stop waiting for an ID token when the signal aborts", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "")
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "https://legacy.example.com")
    // A credential lookup that never finishes.
    vi.spyOn(googleAuth, "getIdTokenClient").mockReturnValue(new Promise<never>(() => {}))
    const controller = new AbortController()

    const result = authorized({ signal: controller.signal })
    controller.abort(new Error("deadline"))

    await expect(result).rejects.toThrow("deadline")
  })

  it("should reject when the signal has already aborted", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "")
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "https://legacy.example.com")
    mockIdTokenClient("id-token")

    await expect(authorized({ signal: AbortSignal.abort(new Error("late")) })).rejects.toThrow(
      "late",
    )
  })

  it("should throw and retry later when no ID token can be obtained", async () => {
    vi.stubEnv("LEGACY_SERVICE_ID_TOKEN", "")
    vi.stubEnv("LEGACY_SERVICE_BASE_URL", "https://legacy.example.com")
    mockIdTokenClient(new Error("no credentials"))
    await expect(authorized({})).rejects.toThrow("no credentials")

    // The same spy is returned, so it counts the failed attempt too.
    const getIdTokenClient = mockIdTokenClient("id-token")
    expect((await authorized({})).headers).toEqual({ Authorization: "Bearer id-token" })
    expect(getIdTokenClient).toHaveBeenCalledTimes(2)
  })
})
