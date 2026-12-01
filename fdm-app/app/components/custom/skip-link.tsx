import type { MouseEvent } from "react"

/** The id of the main content region that the skip link jumps to. */
export const MAIN_CONTENT_ID = "main-content"

/**
 * A "skip to content" link for keyboard and screen-reader users. It is hidden until it receives
 * focus, as the first focusable element on the page, and moves focus past the sidebar and header to
 * the main content.
 *
 * Pages with a sidebar mark their content with {@link MAIN_CONTENT_ID}; on other pages the link
 * falls back to the first `<main>` element.
 */
export function SkipLink() {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    const target =
      document.getElementById(MAIN_CONTENT_ID) ?? document.querySelector<HTMLElement>("main")
    if (!target) return
    event.preventDefault()
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1")
    target.focus()
    target.scrollIntoView()
  }

  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      onClick={handleClick}
      className="bg-background text-foreground focus-visible:ring-ring/50 sr-only z-50 rounded-md border text-sm font-medium shadow-sm outline-none focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:px-4 focus:py-2 focus-visible:ring-[3px]"
    >
      Naar de inhoud
    </a>
  )
}
