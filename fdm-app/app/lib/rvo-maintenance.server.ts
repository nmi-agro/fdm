import PostHogClient from "~/posthog.server"
import { RVO_MAINTENANCE_FLAG, type RvoMaintenance, resolveRvoMaintenance } from "./rvo-maintenance"

/**
 * Reads the `rvo_maintenance` PostHog flag for the user and returns the maintenance of the RVO
 * fields service, if any (see `resolveRvoMaintenance` for the payload).
 *
 * Fails open: when PostHog is not configured or can't be reached, fetching fields from RVO stays
 * available, and an outage at RVO shows up as the usual RVO error.
 *
 * @param principal_id - Principal of the current session, used as the PostHog distinct id.
 * @param now - The current moment.
 * @returns The maintenance, or `null` when fields can be fetched as usual.
 */
export async function getRvoMaintenance(
  principal_id: string,
  now: Date = new Date(),
): Promise<RvoMaintenance | null> {
  const posthog = PostHogClient()
  if (!posthog) return null
  try {
    const flags = await posthog.evaluateFlags(principal_id, {
      flagKeys: [RVO_MAINTENANCE_FLAG],
    })
    return resolveRvoMaintenance(
      flags.isEnabled(RVO_MAINTENANCE_FLAG),
      flags.getFlagPayload(RVO_MAINTENANCE_FLAG),
      now,
    )
  } catch (error) {
    console.warn("Could not read the RVO maintenance flag:", error)
    return null
  }
}
