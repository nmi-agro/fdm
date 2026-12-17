import type { ReactNode } from "react"
import { cn } from "cn"
import { ArrowRight } from "lucide-react"
import { Link } from "react-router"

/**
 * The classes of the text links on the farm dashboard: medium weight, at least 24px tall as a
 * click target, with an underline on hover and a focus ring.
 */
export const inlineLinkClass =
  "text-foreground focus-visible:ring-ring/50 inline-flex min-h-6 shrink-0 pointer-coarse:min-h-10 items-center gap-1 rounded-sm text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px]"

/**
 * A text link to another page, with an arrow. The label starts with "Bekijk" to view something,
 * or is an imperative to do something ("Hoofdteelten vastleggen").
 */
export function InlineLink({
  to,
  prefetch,
  className,
  children,
}: {
  to: string
  prefetch?: "intent" | "none"
  className?: string
  children: ReactNode
}) {
  return (
    <Link to={to} prefetch={prefetch} className={cn(inlineLinkClass, className)}>
      <span>{children}</span>
      <ArrowRight className="size-3.5" aria-hidden="true" />
    </Link>
  )
}
