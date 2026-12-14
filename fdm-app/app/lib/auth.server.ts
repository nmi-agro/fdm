import type { Session } from "better-auth"
import { createDisplayUsername, createFdmAuth, type FdmAuth } from "@nmi-agro/fdm-core"
import { moveInboundEmailTicketsToPrincipalUnchecked } from "@nmi-agro/fdm-helpdesk"
import { ATTR, principalAttributes, setRequestAttributes } from "@nmi-agro/fdm-otel"
import { redirect } from "react-router"
import type { ExtendedUser } from "~/types/extended-user"
import { fdm } from "~/lib/fdm.server"
import { serverConfig } from "./config.server"
import { sendMagicLinkEmailToUser, sendWelcomeEmailToUser } from "./email.server"

// Initialize better-auth instance for FDM
export const auth: FdmAuth = createFdmAuth(
  fdm,
  serverConfig.auth.google,
  serverConfig.auth.microsoft,
  sendMagicLinkEmailToUser,
  false,
  async (user) => {
    const results = await Promise.allSettled([
      sendWelcomeEmailToUser(user),
      moveInboundEmailTicketsToPrincipalUnchecked(fdm, user.id, user.email),
    ])

    const rejection = results.find((result) => result.status === "rejected")
    if (rejection) {
      throw rejection.reason
    }
  },
  serverConfig.auth.magic_link_verify,
)

// Get the session
export async function getSession(request: Request): Promise<FdmSession> {
  const session = await auth.api.getSession({
    headers: request.headers,
  })

  if (!session) {
    throw new Response("Unauthorized", { status: 401 })
  }

  // Cast session.user to ExtendedUser for type safety
  const user = session.user as ExtendedUser

  // Link the trace of this request to the user (also as PostHog person) and the browser session
  setRequestAttributes({
    ...principalAttributes(user.id),
    [ATTR.SESSION_ID]: session.session.id,
  })

  // Determine avatar initials
  let initials = user.email[0]
  if (user.firstname && user.surname) {
    initials = user.firstname[0] + user.surname[0]
  } else if (user.firstname) {
    initials = user.firstname[0]
  } else if (user.name) {
    initials = user.name[0]
  }

  // Determine userName
  const displayUserName =
    user.displayUsername ||
    createDisplayUsername(user.firstname, user.surname) ||
    user.name ||
    user.email

  // Expand session
  const sessionWithUserName = {
    ...session,
    userName: displayUserName,
    principal_id: user.id,
    initials: initials,
  }

  return sessionWithUserName
}

interface FdmSession {
  session: Session
  user: ExtendedUser
  userName: string
  principal_id: string
  initials: string
}

export async function checkSession(session: FdmSession, url: URL): Promise<undefined | Response> {
  if (!session?.user) {
    // Get the original URL the user tried to access
    const currentPath = url.pathname
    // Construct the sign-in URL with the redirectTo parameter
    const signInUrl = `/signin?redirectTo=${encodeURIComponent(currentPath)}`
    // Perform the redirect
    return redirect(signInUrl)
  }
  // Check if profile is complete, otherwise redirect to welcome page
  if (!session.user.firstname || !session.user.surname) {
    // Get the original URL the user tried to access
    const currentPath = url.pathname
    // Construct the welcome URL with the redirectTo parameter
    const welcomeUrl = `/welcome?redirectTo=${encodeURIComponent(currentPath)}`
    console.log(`Redirecting to ${welcomeUrl}`)
    // Perform the redirect
    return redirect(welcomeUrl)
  }
}
