import { useEffect } from "react"

/** The `sessionStorage` key that holds the user whose data this tab last showed. */
export const SESSION_PRINCIPAL_KEY = "fdm-session-principal"

/** The `BroadcastChannel` on which the tabs of this browser announce their user. */
export const SESSION_CHANNEL = "fdm-session"

/** A message on {@link SESSION_CHANNEL}: the signed-in user, or `null` after signing out. */
export interface SessionMessage {
  principalId: string | null
}

/**
 * Whether the tab moved from one user to another, so the data it keeps of the previous user
 * must go.
 *
 * @param previous - The user this tab last showed, or `null` when it showed none.
 * @param current - The signed-in user.
 */
export function crossesSessionBoundary(previous: string | null, current: string): boolean {
  return previous !== null && previous !== current
}

/** Opens the session channel, or returns `null` when the browser offers none. */
function openChannel(): BroadcastChannel | null {
  try {
    return typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(SESSION_CHANNEL)
  } catch {
    return null
  }
}

/** Posts a message on the session channel; the other tabs of this browser receive it. */
function announce(message: SessionMessage): void {
  const channel = openChannel()
  if (!channel) return
  try {
    channel.postMessage(message)
  } catch {
    // Without the channel the other tabs notice the change at their next full load
  } finally {
    channel.close()
  }
}

/**
 * Removes what this tab keeps in `sessionStorage`. Call it just before loading a new document, so
 * the state in memory goes too: the sign-out request, or the reload after a sign-out in another tab.
 * The other tabs hear of a sign-out from the sign-in page it lands on (see
 * {@link useAnnounceSignedOut}).
 *
 * It clears again when the page unloads: until then the page still runs, so a store can write state
 * of the previous user back, for example from an effect or a request that finishes late.
 */
export function clearSessionState(): void {
  const clear = () => {
    try {
      window.sessionStorage.clear()
    } catch {
      // Without storage there is nothing to remove
    }
  }
  clear()
  window.addEventListener("pagehide", clear, { once: true })
}

/**
 * Tells the other tabs of this browser that no one is signed in, so a tab that still shows a user
 * reloads and lands on the sign-in page too. Render it on the sign-in page: its loader sends a
 * signed-in user on, so the page renders only once the session has ended. Announcing earlier, when
 * the sign-out starts, would let another tab reload while the session is still valid.
 */
export function useAnnounceSignedOut(): void {
  useEffect(() => {
    announce({ principalId: null })
  }, [])
}

/**
 * Keeps the data of one user out of the session of the next one in this browser.
 *
 * The layouts keep their loader data while the user moves between pages, and the client stores
 * keep state in memory and in `sessionStorage`. So when another user signs in, in this tab (after
 * the session expired) or in another tab, this tab would go on showing the previous user's data.
 * This hook resets the tab at that boundary:
 * - When the tab last showed another user, it clears `sessionStorage` and reloads the page, which
 *   also clears the loader data and the stores in memory.
 * - When another tab announces another user, or a sign-out, it reloads the page: the server then
 *   shows the signed-in user, or sends the browser to the sign-in page. After a sign-out it clears
 *   `sessionStorage` first.
 *
 * Call it from every signed-in layout component itself, not from the sidebar: on a narrow screen
 * the sidebar content is mounted only while it is open.
 *
 * @param principalId - ID of the signed-in user.
 */
export function useSessionBoundary(principalId: string): void {
  useEffect(() => {
    try {
      const previous = window.sessionStorage.getItem(SESSION_PRINCIPAL_KEY)
      if (crossesSessionBoundary(previous, principalId)) {
        // The reloaded page remembers the new user
        clearSessionState()
        window.location.reload()
        return
      }
      window.sessionStorage.setItem(SESSION_PRINCIPAL_KEY, principalId)
    } catch {
      // Without storage only the other tabs can tell this one about a new user
    }

    announce({ principalId })

    const channel = openChannel()
    if (!channel) return
    channel.onmessage = (event: MessageEvent<SessionMessage>) => {
      if (event.data?.principalId === principalId) return
      // After a sign-out this tab may never show a user again, so its state must go now
      if (event.data?.principalId === null) clearSessionState()
      window.location.reload()
    }
    return () => channel.close()
  }, [principalId])
}
