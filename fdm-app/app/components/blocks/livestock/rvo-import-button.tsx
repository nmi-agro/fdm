import { CloudDownload } from "lucide-react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { NavLink } from "react-router"
import { Button } from "~/components/ui/button"

/**
 * Whether "Dieren ophalen bij RVO" is offered: the feature flag `rvo-animal-import` is on for the
 * user and a year is selected. The page itself checks the flag again on the server.
 */
export function useRvoAnimalImportEnabled(calendar: string): boolean {
  // Bootstrapped as off, so the import only appears once PostHog turns the flag on
  const isEnabled = useFeatureFlagEnabled("rvo-animal-import") === true
  return isEnabled && /^\d{4}$/.test(calendar)
}

interface RvoAnimalImportButtonProps {
  b_id_farm: string
  calendar: string
  /** Outline in a row of buttons; the default variant on its own, as in an empty state. */
  variant?: "default" | "outline"
  size?: "sm" | "default"
  className?: string
}

/** Link to "Dieren ophalen bij RVO", shown only while {@link useRvoAnimalImportEnabled}. */
export function RvoAnimalImportButton({
  b_id_farm,
  calendar,
  variant = "outline",
  size = "sm",
  className,
}: RvoAnimalImportButtonProps) {
  const isEnabled = useRvoAnimalImportEnabled(calendar)
  if (!isEnabled) return null

  return (
    <Button
      variant={variant}
      size={size}
      className={className ?? "gap-1.5 text-xs"}
      nativeButton={false}
      render={<NavLink to={`/farm/${b_id_farm}/${calendar}/livestock/rvo`} />}
    >
      <CloudDownload className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden="true" />
      <span>Ophalen bij RVO</span>
    </Button>
  )
}
