import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  crossesSessionBoundary,
  SESSION_CHANNEL,
  SESSION_PRINCIPAL_KEY,
  type SessionMessage,
} from "./use-session-boundary"

// Run the hook as a plain function: the effect runs at once and its cleanup is kept
const cleanups = vi.hoisted(() => [] as Array<() => void>)
vi.mock("react", () => ({
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect()
    if (cleanup) cleanups.push(cleanup)
  },
}))

/** An in-memory stand-in for the channels of one browser: every open channel receives a post. */
class FakeChannel {
  static open: FakeChannel[] = []
  static posted: SessionMessage[] = []
  onmessage: ((event: MessageEvent<SessionMessage>) => void) | null = null
  constructor(readonly name: string) {
    FakeChannel.open.push(this)
  }
  postMessage(message: SessionMessage) {
    FakeChannel.posted.push(message)
    for (const channel of FakeChannel.open) {
      if (channel !== this && channel.name === this.name) {
        channel.onmessage?.({ data: message } as MessageEvent<SessionMessage>)
      }
    }
  }
  close() {
    FakeChannel.open = FakeChannel.open.filter((channel) => channel !== this)
  }
}

/** Delivers a message as if another tab posted it. */
function receive(message: SessionMessage) {
  new FakeChannel(SESSION_CHANNEL).postMessage(message)
}

describe("crossesSessionBoundary", () => {
  it("does not cross for the first user of the tab", () => {
    expect(crossesSessionBoundary(null, "user-a")).toBe(false)
  })

  it("does not cross for the same user", () => {
    expect(crossesSessionBoundary("user-a", "user-a")).toBe(false)
  })

  it("crosses when another user signed in", () => {
    expect(crossesSessionBoundary("user-a", "user-b")).toBe(true)
  })
})

describe("useSessionBoundary and the sign-out", () => {
  let store: Map<string, string>
  let reload: ReturnType<typeof vi.fn>
  let pagehideListeners: Array<() => void>

  beforeEach(() => {
    vi.resetModules()
    store = new Map()
    reload = vi.fn()
    pagehideListeners = []
    FakeChannel.open = []
    FakeChannel.posted = []
    cleanups.length = 0
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        clear: () => store.clear(),
      },
      location: { reload },
      addEventListener: (type: string, listener: () => void) => {
        if (type === "pagehide") pagehideListeners.push(listener)
      },
    })
    vi.stubGlobal("BroadcastChannel", FakeChannel)
  })

  afterEach(() => {
    for (const cleanup of cleanups) cleanup()
    vi.unstubAllGlobals()
  })

  it("remembers the user and announces it to the other tabs", async () => {
    const { useSessionBoundary } = await import("./use-session-boundary")
    useSessionBoundary("user-a")
    expect(store.get(SESSION_PRINCIPAL_KEY)).toBe("user-a")
    expect(FakeChannel.posted).toEqual([{ principalId: "user-a" }])
    expect(reload).not.toHaveBeenCalled()
  })

  it("keeps the stored state of the same user", async () => {
    store.set(SESSION_PRINCIPAL_KEY, "user-a")
    store.set("selected-field-storage", "{}")
    const { useSessionBoundary } = await import("./use-session-boundary")
    useSessionBoundary("user-a")
    expect(store.get("selected-field-storage")).toBe("{}")
    expect(reload).not.toHaveBeenCalled()
  })

  it("clears the stored state of the previous user and reloads", async () => {
    store.set(SESSION_PRINCIPAL_KEY, "user-a")
    store.set("selected-field-storage", "{}")
    const { useSessionBoundary } = await import("./use-session-boundary")
    useSessionBoundary("user-b")
    expect(store.size).toBe(0)
    expect(reload).toHaveBeenCalledOnce()
  })

  it("clears state that a store writes back before the page unloads", async () => {
    store.set(SESSION_PRINCIPAL_KEY, "user-a")
    const { useSessionBoundary } = await import("./use-session-boundary")
    useSessionBoundary("user-b")
    store.set("selected-field-storage", "{}")
    for (const listener of pagehideListeners) listener()
    expect(store.size).toBe(0)
  })

  it("reloads when another tab announces another user or a sign-out", async () => {
    const { useSessionBoundary } = await import("./use-session-boundary")
    useSessionBoundary("user-a")
    receive({ principalId: "user-a" })
    expect(reload).not.toHaveBeenCalled()
    receive({ principalId: "user-b" })
    expect(reload).toHaveBeenCalledOnce()
    receive({ principalId: null })
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it("clears the stored state when another tab announces a sign-out", async () => {
    const { useSessionBoundary } = await import("./use-session-boundary")
    useSessionBoundary("user-a")
    store.set("selected-field-storage", "{}")
    receive({ principalId: null })
    expect(store.size).toBe(0)
    expect(reload).toHaveBeenCalledOnce()
  })

  it("stops listening when the layout unmounts", async () => {
    const { useSessionBoundary } = await import("./use-session-boundary")
    useSessionBoundary("user-a")
    for (const cleanup of cleanups.splice(0)) cleanup()
    receive({ principalId: "user-b" })
    expect(reload).not.toHaveBeenCalled()
  })

  it("clears the stored state before signing out, without telling the other tabs yet", async () => {
    const { clearSessionState, useSessionBoundary } = await import("./use-session-boundary")
    useSessionBoundary("user-a")
    store.set("selected-field-storage", "{}")
    FakeChannel.posted = []
    clearSessionState()
    expect(store.size).toBe(0)
    expect(FakeChannel.posted).toEqual([])
    expect(reload).not.toHaveBeenCalled()
  })

  it("the sign-in page announces that no one is signed in", async () => {
    const { useAnnounceSignedOut } = await import("./use-session-boundary")
    useAnnounceSignedOut()
    expect(FakeChannel.posted).toEqual([{ principalId: null }])
    expect(FakeChannel.open).toEqual([])
  })

  it("works without BroadcastChannel", async () => {
    vi.stubGlobal("BroadcastChannel", undefined)
    const { clearSessionState, useAnnounceSignedOut, useSessionBoundary } =
      await import("./use-session-boundary")
    useSessionBoundary("user-a")
    useAnnounceSignedOut()
    clearSessionState()
    expect(store.size).toBe(0)
  })
})
