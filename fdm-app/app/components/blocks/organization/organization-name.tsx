import { cn } from "cn"
import { BadgeCheck } from "lucide-react"
import { OrganizationAvatar } from "./organization-avatar"

/** The sign after the name of an organization that the platform operator verified. */
export function VerifiedMark({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center", className)}
      title="Geverifieerde organisatie"
    >
      {/* A black badge with a white check */}
      <BadgeCheck className="fill-foreground text-background size-4" aria-hidden="true" />
      <span className="sr-only"> (geverifieerd)</span>
    </span>
  )
}

/**
 * The name of an organization, with the verified sign after it when the platform operator verified
 * the organization, and optionally its logo before it. Use it wherever an organization is shown as
 * an item (a row, card, chip or option), so users recognize verified organizations everywhere.
 */
export function OrganizationName({
  name,
  isVerified,
  logo,
  showLogo = false,
  className,
  logoClassName,
}: {
  name: string
  isVerified: boolean | null | undefined
  logo?: string | null
  /** Show the logo before the name; nothing is shown when the organization has none. */
  showLogo?: boolean
  className?: string
  logoClassName?: string
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      {showLogo && logo ? (
        <OrganizationAvatar src={logo} alt="" className={cn("size-5", logoClassName)} />
      ) : null}
      <span className="truncate">{name}</span>
      {isVerified ? <VerifiedMark /> : null}
    </span>
  )
}
