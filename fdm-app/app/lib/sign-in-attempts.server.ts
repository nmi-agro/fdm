import { getIP } from "@better-auth/core/utils/ip"
import { auth } from "~/lib/auth.server"
import { serverConfig } from "~/lib/config.server"
import { releaseRateLimit, reserveRateLimit } from "~/lib/rate-limit.server"

/** The key prefix of failed sign-in code attempts in the shared `rate_limit` table. */
const KEY_PREFIX = "signin-verify-failed"

/** The key when no trusted client IP can be found, as better-auth does for its own limits. */
const NO_TRUSTED_IP = "no-trusted-ip"

/**
 * The rate-limit key of failed sign-in code attempts for the client of `request`. The client IP is
 * read the same way better-auth reads it for its own rate limits (`advanced.ipAddress` of the auth
 * options), so both limits count the same address.
 *
 * @param request - The request of the user who submits a code.
 * @returns The key, namespaced so it never collides with better-auth's own keys.
 */
export function failedSignInAttemptKey(request: Request): string {
  return `${KEY_PREFIX}:${getIP(request, auth.options) ?? NO_TRUSTED_IP}`
}

/**
 * Starts a sign-in code attempt and counts it as failed until it is released. Only rejected codes
 * should count, so call `release` when the attempt was not a rejected code: a successful sign-in, or
 * a failure that was not the user's (an error of better-auth or the database).
 *
 * Counting before verifying keeps the limit atomic: concurrent guesses from one address can't all
 * pass a check that runs before any of them is counted.
 *
 * At most `MAGIC_LINK_VERIFY_MAX_FAILED` attempts per `MAGIC_LINK_VERIFY_WINDOW` seconds are
 * allowed per client IP address. Once the limit is reached, every attempt is refused until the
 * window has passed, also one with a correct code.
 *
 * @param request - The request of the user who submits a code.
 * @returns Whether the attempt may go ahead, and a function that takes it back.
 */
export async function startSignInAttempt(
  request: Request,
): Promise<{ allowed: boolean; release: () => Promise<void> }> {
  const key = failedSignInAttemptKey(request)
  const { window, max_failed } = serverConfig.auth.magic_link_verify
  const result = await reserveRateLimit(key, window * 1000, max_failed)
  if (!result.allowed) {
    return { allowed: false, release: async () => {} }
  }
  return { allowed: true, release: () => releaseRateLimit(result.reservation) }
}
