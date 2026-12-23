import { LangChainCallbackHandler } from "@posthog/ai/langchain"
import { describe, expect, it } from "vitest"
import { buildPostHogCallbacks } from "./posthog"

describe("buildPostHogCallbacks", () => {
  it("should return no callbacks without a PostHog client", () => {
    expect(buildPostHogCallbacks(undefined, "run-1")).toBeUndefined()
  })

  it("should use the run ID as trace ID and add the session and properties", () => {
    const callbacks = buildPostHogCallbacks(
      {
        client: { capture: () => {} },
        distinctId: "user-1",
        sessionId: "session-1",
        properties: { gerrit_phase: "plan", field_count: 32 },
      },
      "run-1",
      { b_id_farm: "farm-1" },
    )
    expect(callbacks).toHaveLength(1)
    const handler = callbacks?.[0] as any
    expect(handler).toBeInstanceOf(LangChainCallbackHandler)
    expect(handler.traceId).toBe("run-1")
    expect(handler.properties).toEqual({
      b_id_farm: "farm-1",
      $ai_session_id: "session-1",
      gerrit_phase: "plan",
      field_count: 32,
    })
  })

  it("should leave out the session when none is given", () => {
    const handler = buildPostHogCallbacks(
      { client: { capture: () => {} }, distinctId: "user-1" },
      "run-1",
    )?.[0] as any
    expect(handler.properties).not.toHaveProperty("$ai_session_id")
  })
})
