import { CloudDownload } from "lucide-react"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { NavLink } from "react-router"
import { Button } from "~/components/ui/button"

interface RvoAnimalImportButtonProps {
  b_id_farm: string
  calendar: string
  /** Outline in a row of buttons; the default variant on its own, as in an empty state. */
  variant?: "default" | "outline"
  className?: string
}

/**
 * Link to "Dieren ophalen bij RVO". Shown only while the feature flag `rvo-animal-import` is on
 * for the user and a year is selected; the page itself checks the flag again on the server.
 */
export function RvoAnimalImportButton({
  b_id_farm,
  calendar,
  variant = "outline",
  className,
}: RvoAnimalImportButtonProps) {
  // Bootstrapped as off, so the button only appears once PostHog turns the flag on
  const isEnabled = useFeatureFlagEnabled("rvo-animal-import") === true
  if (!isEnabled || !/^\d{4}$/.test(calendar)) return null

  return (
    <Button
      variant={variant}
      size="sm"
      className={className ?? "gap-1.5 text-xs"}
      nativeButton={false}
      render={<NavLink to={`/farm/${b_id_farm}/${calendar}/livestock/rvo`} />}
    >
      <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Ophalen bij RVO</span>
    </Button>
  )
}
