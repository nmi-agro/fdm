import { RvoClient } from "@nmi-agro/rvo-connector"
import { describe, expect, it, vi } from "vitest"
import {
  createRvoAbaClient,
  createRvoClient,
  exchangeToken,
  generateAuthUrl,
  RVO_ANIMAL_SERVICES,
} from "./auth"

// Mock the external library
vi.mock("@nmi-agro/rvo-connector", () => {
  const RvoClient = vi.fn()
  RvoClient.prototype.getAuthorizationUrl = vi.fn().mockReturnValue("https://example.com/auth")
  RvoClient.prototype.exchangeAuthCode = vi.fn().mockResolvedValue({ access_token: "fake-token" })
  return { RvoClient }
})

describe("auth", () => {
  it("createRvoClient should instantiate RvoClient", () => {
    const client = createRvoClient("id", "name", "uri", "key")
    expect(RvoClient).toHaveBeenCalledWith(expect.objectContaining({ logXml: "none" }))
    expect(client).toBeDefined()
  })

  it("createRvoClient should pass logXml to RvoClient", () => {
    createRvoClient("id", "name", "uri", "key", "acceptance", "both")
    expect(RvoClient).toHaveBeenLastCalledWith(
      expect.objectContaining({ environment: "acceptance", logXml: "both" }),
    )
  })

  it("generateAuthUrl should call getAuthorizationUrl", () => {
    const mockClient = new RvoClient({} as any)
    const url = generateAuthUrl(mockClient, "state123")
    expect(mockClient.getAuthorizationUrl).toHaveBeenCalledWith({
      state: "state123",
      services: ["opvragenBedrijfspercelen", "opvragenRegelingspercelenMest"],
    })
    expect(url).toBe("https://example.com/auth")
  })

  it("generateAuthUrl should request the given services", () => {
    const mockClient = new RvoClient({} as any)
    generateAuthUrl(mockClient, "state123", RVO_ANIMAL_SERVICES)
    expect(mockClient.getAuthorizationUrl).toHaveBeenLastCalledWith({
      state: "state123",
      services: RVO_ANIMAL_SERVICES,
    })
  })

  it("createRvoAbaClient should make an ABA client on acceptance", () => {
    createRvoAbaClient("user", "secret", "name")
    expect(RvoClient).toHaveBeenLastCalledWith({
      authMode: "ABA",
      clientName: "name",
      environment: "acceptance",
      logXml: "none",
      aba: { username: "user", password: "secret" },
    })
  })

  it("exchangeToken should return access token", async () => {
    const mockClient = new RvoClient({} as any)
    const token = await exchangeToken(mockClient, "code123")
    expect(mockClient.exchangeAuthCode).toHaveBeenCalledWith("code123")
    expect(token).toBe("fake-token")
  })
})
