import { APIError } from "better-auth/api"
import { createHash } from "node:crypto"
import { serverConfig } from "~/lib/config.server"
import { reportError } from "~/lib/error"
import { getRateLimitWait, releaseRateLimit, reserveRateLimit } from "~/lib/rate-limit.server"

/** The key prefix of sent sign-in emails in the shared `rate_limit` table. */
const KEY_PREFIX = "signin-email"

/**
 * Thrown by {@link withSignInEmailLimit} when a sign-in email went to the same address within
 * `MAGIC_LINK_EMAIL_INTERVAL` seconds, so nothing was sent. It is a better-auth `APIError`, so a
 * direct request to better-auth gets `429 Too Many Requests` instead of a server error.
 */
export class SignInEmailThrottledError extends APIError {
  /** The seconds until the next sign-in email to this address can be sent. */
  readonly wait: number

  constructor(wait: number) {
    super("TOO_MANY_REQUESTS", { message: "A sign-in email was sent to this address moments ago" })
    this.wait = wait
  }
}

/**
 * The rate-limit key of sign-in emails to `email`. The address is stored as a hash, so the table
 * holds no plaintext addresses, and in lower case, so "Jan@example.com" and "jan@example.com"
 * share one limit.
 *
 * @param email - The address the sign-in email goes to.
 * @returns The key, namespaced so it never collides with other keys in the table.
 */
export function signInEmailKey(email: string): string {
  const hash = createHash("sha256").update(email.trim().toLowerCase()).digest("hex")
  return `${KEY_PREFIX}:${hash}`
}

function intervalMs(): number {
  return serverConfig.auth.magic_link_email_interval * 1000
}

/**
 * Delivers a sign-in email, unless one went to the same address within `MAGIC_LINK_EMAIL_INTERVAL`
 * seconds. The limit sits at the mail boundary, so it holds for every way of requesting a sign-in
 * email, and only delivery decides whether the interval starts: when `deliver` fails, it is taken
 * back so the user can try again straight away. It is counted per address, so users who sign in
 * from one network don't block each other.
 *
 * @param email - The address the email goes to.
 * @param deliver - Sends the email.
 * @throws {SignInEmailThrottledError} When an email went to this address moments ago.
 * @throws The error of `deliver` when sending fails.
 */
export async function withSignInEmailLimit(
  email: string,
  deliver: () => Promise<void>,
): Promise<void> {
  const result = await reserveRateLimit(signInEmailKey(email), intervalMs(), 1)
  if (!result.allowed) {
    throw new SignInEmailThrottledError(result.wait)
  }

  try {
    await deliver()
  } catch (error) {
    // Keep the original error, so the caller can still recognise an inactive recipient
    await releaseRateLimit(result.reservation).catch((releaseError) =>
      reportError(releaseError, { scope: "signin-email" }),
    )
    throw error
  }
}

/**
 * Reads how long the user has to wait before another sign-in email can be sent to `email`.
 *
 * @param email - The address.
 * @returns The seconds until the next email can be sent, or 0 when one can be sent now.
 */
export function getSignInEmailWait(email: string): Promise<number> {
  return getRateLimitWait(signInEmailKey(email), intervalMs(), 1)
}
