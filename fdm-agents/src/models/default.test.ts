import { beforeEach, describe, expect, it, vi } from "vitest"
import { createDefaultModel } from "./default"

// Mock @langchain/google
const mockChatGoogle = vi.fn()
vi.mock("@langchain/google", () => ({
  ChatGoogle: class {
    constructor(opts: any) {
      mockChatGoogle(opts)
    }
  },
}))

describe("Default Model", () => {
  beforeEach(() => {
    mockChatGoogle.mockClear()
  })

  it("should create a ChatGoogle model with default values", () => {
    createDefaultModel("fake-api-key")

    expect(mockChatGoogle).toHaveBeenCalledTimes(1)
    expect(mockChatGoogle).toHaveBeenCalledWith({
      apiKey: "fake-api-key",
      model: "gemini-4-hydrogen",
      maxOutputTokens: 65536,
      thinkingLevel: "medium",
    })
  })

  it("should allow overriding the model name and thinking level", () => {
    createDefaultModel("fake-api-key", "custom-model", "high")

    expect(mockChatGoogle).toHaveBeenCalledTimes(1)
    expect(mockChatGoogle).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: "fake-api-key",
        model: "custom-model",
        maxOutputTokens: 65536,
        thinkingLevel: "high",
      }),
    )
  })

  it("should use the default model when the model name is undefined", () => {
    createDefaultModel("fake-api-key", undefined)

    expect(mockChatGoogle).toHaveBeenCalledWith(
      expect.objectContaining({ model: "gemini-4-hydrogen" }),
    )
  })

  it("should omit the thinking level when it is null", () => {
    createDefaultModel("fake-api-key", "gemini-3.5-flash-lite", null)

    expect(mockChatGoogle).toHaveBeenCalledTimes(1)
    expect(mockChatGoogle.mock.calls[0][0]).not.toHaveProperty("thinkingLevel")
  })
})
