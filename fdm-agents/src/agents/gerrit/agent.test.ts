import { AIMessage } from "@langchain/core/messages"
import { describe, expect, it, vi } from "vitest"
import {
  countToolRoundtrips,
  createFertilizerPlannerAgent,
  DEFAULT_TOOL_ROUND_LIMIT,
  GERRIT_DESCRIPTION,
  GERRIT_INSTRUCTION,
  GERRIT_NAME,
  TOOL_LIMIT_WARNING,
} from "./agent"

// Mock models and tools to avoid external calls
vi.mock("../../models/default", () => ({
  createDefaultModel: vi.fn().mockReturnValue({}),
}))

vi.mock("../../tools/fertilizer-planner", () => ({
  createFertilizerPlannerTools: vi.fn().mockReturnValue([]),
}))

describe("Gerrit Agent", () => {
  it("should have the correct name and description", () => {
    expect(GERRIT_NAME).toBe("Gerrit")
    expect(GERRIT_DESCRIPTION).toContain("AI-agronoom")
  })

  it("should have instruction containing critical constraints", () => {
    expect(GERRIT_INSTRUCTION).toContain("AI-assistent")
    expect(GERRIT_INSTRUCTION).toContain("agronoom-expert")
    expect(GERRIT_INSTRUCTION).toContain("WETTELIJKE NORMEN")
    expect(GERRIT_INSTRUCTION).toContain("BUFFERSTROKEN")
    expect(GERRIT_INSTRUCTION).toContain("BOUWPLANNIVEAU")
    expect(GERRIT_INSTRUCTION).toContain("BEVEILIGING & CONTEXTGRENZEN")
    expect(GERRIT_INSTRUCTION).toContain("handleiding-conformiteitscontrole")
    expect(GERRIT_INSTRUCTION).toContain("getCropFertilizerGuide")
    expect(GERRIT_INSTRUCTION).toContain("NPK-ADVIESCONTROLE")
  })

  it("should treat field groups as notation only, not as a reason for identical applications", () => {
    expect(GERRIT_INSTRUCTION).toContain("fieldGroups")
    expect(GERRIT_INSTRUCTION).toContain("Bepaal EERST per perceel de giften")
    expect(GERRIT_INSTRUCTION).toContain(
      "pas NOOIT de giften van een perceel aan om het in een groep te laten passen",
    )
    expect(GERRIT_INSTRUCTION).toContain(
      "laatste simulateFarmPlan-aanroep wordt het definitieve plan",
    )
  })

  it("should throw when no API key is provided and GEMINI_API_KEY env is not set", () => {
    const mockFdm = {} as any
    vi.stubEnv("GEMINI_API_KEY", "")
    expect(() => createFertilizerPlannerAgent(mockFdm)).toThrow("Missing Gemini API key")
    vi.unstubAllEnvs()
  })

  it("should export a default tool round limit", () => {
    expect(DEFAULT_TOOL_ROUND_LIMIT).toBe(40)
  })

  it("should export a tool limit warning message", () => {
    expect(TOOL_LIMIT_WARNING).toContain("definitieve bemestingsplan opleveren")
  })
})

describe("countToolRoundtrips", () => {
  it("should return 0 for empty messages", () => {
    expect(countToolRoundtrips([])).toBe(0)
  })

  it("should count AI messages with tool calls", () => {
    const messages = [
      new AIMessage({
        content: "",
        tool_calls: [
          {
            name: "getFarmFields",
            args: {},
            id: "1",
            type: "tool_call",
          },
        ],
      }),
      new AIMessage({
        content: "",
        tool_calls: [
          {
            name: "simulateFarmPlan",
            args: {},
            id: "2",
            type: "tool_call",
          },
        ],
      }),
      new AIMessage({ content: "Final answer" }),
    ]
    expect(countToolRoundtrips(messages)).toBe(2)
  })

  it("should not count AI messages without tool calls", () => {
    const messages = [new AIMessage({ content: "Just talking" })]
    expect(countToolRoundtrips(messages)).toBe(0)
  })

  it("should count a single AI message with multiple parallel tool calls as one roundtrip", () => {
    const messages = [
      new AIMessage({
        content: "",
        tool_calls: [
          { name: "toolA", args: {}, id: "1", type: "tool_call" },
          { name: "toolB", args: {}, id: "2", type: "tool_call" },
        ],
      }),
    ]
    expect(countToolRoundtrips(messages)).toBe(1)
  })
})
