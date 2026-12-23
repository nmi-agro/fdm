import { ChatGoogle } from "@langchain/google"

/**
 * Gemini thinking level accepted by {@link createDefaultModel}. `ChatGoogle`
 * maps `"xhigh"` to `"high"` on models that don't support it.
 */
export type ThinkingLevel = "low" | "medium" | "high" | "xhigh"

/** Default Gemini model for the fdm-agents workspace. */
export const DEFAULT_MODEL = "gemini-4-hydrogen"

/** Default thinking level for the fdm-agents workspace. */
export const DEFAULT_THINKING_LEVEL: ThinkingLevel = "medium"

/**
 * Creates a ChatGoogle model configuration for the fdm-agents workspace.
 *
 * When a thinking level is set, the model also returns its thoughts as text
 * content parts marked `thought: true`, which the streaming runner forwards
 * so the UI can show the agent's thinking steps.
 *
 * @param apiKey Optional Gemini API key. If not provided, `ChatGoogle` falls back to `GOOGLE_API_KEY`.
 * @param model Optional model name. Defaults to {@link DEFAULT_MODEL}.
 * @param thinkingLevel Thinking level of the model. Defaults to {@link DEFAULT_THINKING_LEVEL}. Pass `null` to send no thinking configuration, so the model uses its own default level and returns no reasoning.
 * @returns A ChatGoogle model instance.
 */
export function createDefaultModel(
  apiKey?: string,
  model: string = DEFAULT_MODEL,
  thinkingLevel: ThinkingLevel | null = DEFAULT_THINKING_LEVEL,
) {
  return new ChatGoogle({
    model,
    apiKey,
    maxOutputTokens: 65536,
    ...(thinkingLevel ? { thinkingLevel } : {}),
  })
}
