import type { JSX } from "react"
import { cn } from "cn"
import { NavLink } from "react-router"
import { Button } from "../../ui/button"

export interface HeaderActionProps {
  label: string
  to: string
  disabled: boolean
  /**
   * `outline` when the page has a primary action of its own, so the way back does not compete
   * with it. Filled by default.
   */
  variant?: "default" | "outline"
}

export function HeaderAction({
  label,
  to,
  disabled,
  variant = "default",
}: HeaderActionProps): JSX.Element {
  return (
    <div className="ml-auto">
      {/* One element: a link drawn as a button, not a button inside a link */}
      <Button
        size="sm"
        variant={variant}
        disabled={disabled}
        nativeButton={false}
        render={<NavLink to={to} className={cn({ "pointer-events-none": disabled })} />}
      >
        {label}
      </Button>
    </div>
  )
}
