import { LangChainCallbackHandler } from "@posthog/ai/langchain"

/** PostHog AI observability for an agent run. */
export interface PostHogTracking {
  /** The PostHog client. */
  client: any
  /** The distinct ID of the user who started the run. */
  distinctId: string
  /** Groups several runs, such as the clarify and the plan run of Gerrit, into one AI session. */
  sessionId?: string
  /** Extra properties for every event of the run, such as the phase or the number of fields. */
  properties?: Record<string, unknown>
}

/**
 * Builds the PostHog callback handler for an agent run. The PostHog trace gets the run ID, so a
 * trace in PostHog and in LangSmith can be matched.
 *
 * @param posthog The PostHog tracking, or `undefined` when PostHog is not used.
 * @param runId The ID of the run.
 * @param context The run context; its `b_id_farm` is added to every event.
 * @returns The callbacks, or `undefined` when PostHog is not used or the handler can't be built.
 */
export function buildPostHogCallbacks(
  posthog: PostHogTracking | undefined,
  runId: string,
  context?: Record<string, any>,
): LangChainCallbackHandler[] | undefined {
  if (!posthog?.client) return undefined
  try {
    return [
      new LangChainCallbackHandler({
        client: posthog.client,
        distinctId: posthog.distinctId,
        traceId: runId,
        properties: {
          b_id_farm: context?.b_id_farm,
          ...(posthog.sessionId ? { $ai_session_id: posthog.sessionId } : {}),
          ...posthog.properties,
        },
      }),
    ]
  } catch (err) {
    console.warn("Failed to build PostHog LangChain callback handler:", err)
    return undefined
  }
}
