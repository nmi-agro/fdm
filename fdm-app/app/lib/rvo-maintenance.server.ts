import PostHogClient from "~/posthog.server"
import {
  RVO_MAINTENANCE_FLAG,
  type RvoMaintenance,
  type RvoService,
  resolveRvoMaintenance,
} from "./rvo-maintenance"

/**
 * Reads the `rvo_maintenance` PostHog flag for the user and returns the maintenance of an RVO
 * service, if any (see `resolveRvoMaintenance` for the payload).
 *
 * Fails open: when PostHog is not configured or can't be reached, the service stays available,
 * and an outage at RVO shows up as the usual RVO error.
 *
 * @param principal_id - Principal of the current session, used as the PostHog distinct id.
 * @param service - The RVO service to check, such as `edicrop` for fetching fields.
 * @param now - The current moment.
 * @returns The maintenance, or `null` when the service can be used as usual.
 */
export async function getRvoMaintenance(
  principal_id: string,
  service: RvoService,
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
      service,
      now,
    )
  } catch (error) {
    console.warn("Could not read the RVO maintenance flag:", error)
    return null
  }
}
