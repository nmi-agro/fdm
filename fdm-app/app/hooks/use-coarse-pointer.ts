import * as React from "react"

const QUERY = "(pointer: coarse)"

function subscribe(onChange: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {}
  const mql = window.matchMedia(QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

function getSnapshot() {
  return window.matchMedia(QUERY).matches
}

function getServerSnapshot() {
  return false
}

/**
 * Whether the main pointer is a finger (a phone or tablet) instead of a mouse or trackpad.
 * Follows the input, not the screen size: a small laptop window is still a mouse.
 */
export function useIsCoarsePointer() {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
