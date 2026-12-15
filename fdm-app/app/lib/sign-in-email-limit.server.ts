import { APIError } from "better-auth/api"
import { createHash } from "node:crypto"
import { checkRateLimit } from "~/lib/rate-limit.server"

/** At most one sign-in email goes to an address per this many seconds. */
export const SIGN_IN_EMAIL_INTERVAL_SECONDS = 120

/**
 * Thrown by {@link checkSignInEmailLimit} when a sign-in email went to the same address moments
 * ago. It is a better-auth `APIError`, so a direct request to better-auth gets
 * `429 Too Many Requests` instead of a server error.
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
  return `signin-email:${hash}`
}

/**
 * Allows one sign-in email per address per {@link SIGN_IN_EMAIL_INTERVAL_SECONDS}. A user who
 * waits on a slow email and asks again gets no second code, so the code already sent stays the
 * one to use. The limit is counted per address, so users on one network don't block each other.
 * Called where the email is sent, so it holds for every way of requesting one.
 *
 * @param email - The address the email goes to.
 * @throws {SignInEmailThrottledError} When a sign-in email went to this address moments ago.
 */
export async function checkSignInEmailLimit(email: string): Promise<void> {
  const result = await checkRateLimit(
    signInEmailKey(email),
    SIGN_IN_EMAIL_INTERVAL_SECONDS * 1000,
    1,
  )
  if (!result.allowed) {
    throw new SignInEmailThrottledError(Math.max(1, result.resetIn))
  }
}
