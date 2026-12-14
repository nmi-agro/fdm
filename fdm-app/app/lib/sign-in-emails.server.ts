import { createHash } from "node:crypto"
import { auth } from "~/lib/auth.server"
import { serverConfig } from "~/lib/config.server"
import { reportError } from "~/lib/error"
import { checkRateLimit, getRateLimitWait, releaseRateLimit } from "~/lib/rate-limit.server"

/** The key prefix of sent sign-in emails in the shared `rate_limit` table. */
const KEY_PREFIX = "signin-email"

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
 * Sends a sign-in email with a code and a magic link, unless one was sent to the same address within
 * `MAGIC_LINK_EMAIL_INTERVAL` seconds. Then nothing is sent: the code already sent stays valid, and
 * a slow mail server can't leave the user with several codes. The limit is per address, so users
 * who sign in from one network don't block each other.
 *
 * When sending fails, the attempt is taken back, so the user can try again straight away.
 *
 * @param email - The address to send the email to.
 * @param callbackURL - Where the magic link leads after signing in.
 * @param headers - The headers of the user's request.
 * @returns Whether an email was sent, and the seconds until the next one can be sent.
 * @throws The error of better-auth or the mail service when sending fails.
 */
export async function sendSignInEmail(
  email: string,
  callbackURL: string,
  headers: Headers,
): Promise<{ sent: boolean; wait: number }> {
  const key = signInEmailKey(email)
  const slot = await checkRateLimit(key, intervalMs(), 1)
  if (!slot.allowed) {
    return { sent: false, wait: Math.max(slot.resetIn, 1) }
  }

  try {
    // This triggers the sendMagicLink hook in fdm-core, which sends the email
    await auth.api.signInMagicLink({ body: { email, callbackURL }, headers })
  } catch (error) {
    // Keep the original error, so the caller can still recognise an inactive recipient
    await releaseRateLimit(key).catch((releaseError) =>
      reportError(releaseError, { scope: "signin-email" }),
    )
    throw error
  }
  return { sent: true, wait: serverConfig.auth.magic_link_email_interval }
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
