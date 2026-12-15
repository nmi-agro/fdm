import { auth } from "~/lib/auth.server"
import {
  SIGN_IN_EMAIL_INTERVAL_SECONDS,
  SignInEmailThrottledError,
} from "~/lib/sign-in-email-limit.server"

/**
 * Requests a sign-in email with a code and a magic link. When one went to the same address
 * moments ago, nothing is sent and the code already sent stays valid (see
 * `checkSignInEmailLimit`).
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
  try {
    // This triggers the sendMagicLink hook in fdm-core, which sends the email
    await auth.api.signInMagicLink({ body: { email, callbackURL }, headers })
    return { sent: true, wait: SIGN_IN_EMAIL_INTERVAL_SECONDS }
  } catch (error) {
    if (error instanceof SignInEmailThrottledError) {
      return { sent: false, wait: error.wait }
    }
    throw error
  }
}
