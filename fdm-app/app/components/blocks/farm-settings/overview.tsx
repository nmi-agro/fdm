import type { ReactNode } from "react"
import { cn } from "cn"
import { ChevronRight } from "lucide-react"
import { NavLink } from "react-router"
import { Badge } from "~/components/ui/badge"

/**
 * A group of settings on the settings overview: a small heading and its explanation above the
 * rows in one bordered list.
 */
export function FarmSettingsSection({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-2">
      <div>
        <h3 id={`${id}-heading`} className="text-sm font-semibold">
          {title}
        </h3>
        {description ? (
          <p className="text-muted-foreground text-sm text-pretty">{description}</p>
        ) : null}
      </div>
      <ul className="divide-y overflow-hidden rounded-xl border">{children}</ul>
    </section>
  )
}

/**
 * One setting on the overview: its name, its current value and a link to the page where it is
 * changed. The whole row is the link.
 */
export function FarmSettingsRow({
  to,
  title,
  value,
  badge,
  actionLabel,
  destructive = false,
}: {
  to: string
  title: string
  /** The current value, in one or two short lines. */
  value: ReactNode
  /** An optional label next to the title, such as "t/m 2025". */
  badge?: string
  /** What the link does: "Wijzigen" or "Bekijken". */
  actionLabel: string
  destructive?: boolean
}) {
  return (
    <li>
      <NavLink
        to={to}
        prefetch="intent"
        className={cn(
          "group focus-visible:ring-ring/50 flex items-center gap-4 p-4 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-inset",
          destructive ? "hover:bg-destructive/5" : "hover:bg-muted/50",
        )}
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("font-medium", destructive && "text-destructive")}>{title}</span>
            {badge ? (
              <Badge variant="outline" className="text-muted-foreground font-normal">
                {badge}
              </Badge>
            ) : null}
          </div>
          <div className="text-muted-foreground text-sm">{value}</div>
        </div>
        <span
          className={cn(
            "flex shrink-0 items-center gap-1 text-sm",
            destructive ? "text-destructive" : "text-muted-foreground group-hover:text-foreground",
          )}
        >
          <span className="hidden sm:inline">{actionLabel}</span>
          <ChevronRight
            className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </span>
      </NavLink>
    </li>
  )
}
