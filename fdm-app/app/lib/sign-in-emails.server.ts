import { auth } from "~/lib/auth.server"
import { getSignInEmailWait, SignInEmailThrottledError } from "~/lib/sign-in-email-limit.server"

export { getSignInEmailWait } from "~/lib/sign-in-email-limit.server"

/**
 * Requests a sign-in email with a code and a magic link. When one went to the same address within
 * `MAGIC_LINK_EMAIL_INTERVAL` seconds, nothing is sent: the code already sent stays valid, and a
 * slow mail server can't leave the user with several codes. The limit itself is applied where the
 * email is sent (`withSignInEmailLimit`), so it also holds for other ways of requesting one.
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
  } catch (error) {
    if (error instanceof SignInEmailThrottledError) {
      return { sent: false, wait: error.wait }
    }
    throw error
  }
  // Read after sending, so the time the mail service took is not counted twice
  return { sent: true, wait: await getSignInEmailWait(email) }
}
