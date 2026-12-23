import { cn } from "cn"
import { Import, X } from "lucide-react"
import { NavLink } from "react-router"
import type { PortalImportOfferFarm } from "~/hooks/use-portal-import-offer"
import { PortalFarmFacts } from "~/components/blocks/portal-import/farm-facts"
import { portalImportPath } from "~/components/blocks/portal-import/paths"
import { buttonVariants } from "~/components/ui/button"
import { clientConfig } from "~/lib/config"

/** Props of the offers to import a farm from NMI Portal. */
interface PortalImportOfferProps {
  /** The farm in NMI Portal that the user can import. */
  farm: PortalImportOfferFarm
  /** Calendar year of the page, for the link to the import. */
  calendar: string | undefined
}

/**
 * The offer to import a farm from NMI Portal as the main content of Mijn bedrijven, for a user
 * who has no farms yet. Creating a farm by hand stays available as a quieter alternative.
 */
export function PortalImportWelcome({ farm, calendar }: PortalImportOfferProps) {
  return (
    <section
      role="status"
      aria-labelledby="portal-import-welcome-title"
      className="bg-card motion-safe:animate-in motion-safe:fade-in w-full space-y-6 rounded-xl border p-6 text-left shadow-sm duration-300 ease-out sm:p-8"
    >
      <div className="space-y-2">
        <p className="text-primary flex items-center gap-2 text-sm font-medium">
          <Import aria-hidden="true" className="size-4" />
          <span>Gevonden in NMI Portal</span>
        </p>
        <h2
          id="portal-import-welcome-title"
          className="text-2xl font-semibold tracking-tight wrap-break-word"
        >
          {farm.b_name_farm ?? "Uw bedrijf"}
        </h2>
        <p className="text-muted-foreground max-w-prose">
          Neem uw bedrijf in één keer mee naar {clientConfig.name}, met de percelen, oogsten,
          bemestingen, maatregelen en bodemanalyses uit NMI Portal en de gewassen uit de BRP. Daarna
          kunt u direct verder.
        </p>
      </div>
      <PortalFarmFacts farm={farm} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <NavLink to={portalImportPath(calendar)} className={buttonVariants({ size: "lg" })}>
          Importeer uit NMI Portal
        </NavLink>
        <NavLink to="/farm/create" className={buttonVariants({ variant: "ghost", size: "lg" })}>
          Toch zelf een nieuw bedrijf aanmaken
        </NavLink>
      </div>
    </section>
  )
}

/**
 * A banner that offers to import the user's farm from NMI Portal, with the farm's name.
 *
 * @param onDismiss - When given, the banner gets a close button that calls it.
 */
export function PortalImportBanner({
  farm,
  calendar,
  onDismiss,
}: PortalImportOfferProps & { onDismiss?: () => void }) {
  return (
    <div
      role="status"
      className="bg-card motion-safe:animate-in motion-safe:fade-in relative flex flex-col items-start gap-4 rounded-xl border p-5 shadow-sm duration-300 ease-out sm:flex-row sm:items-center sm:justify-between"
    >
      {/* Room for the close button: next to the text on phones, next to the action above. */}
      <div className={cn("flex items-start gap-3", onDismiss && "pr-8 sm:pr-0")}>
        <div
          aria-hidden="true"
          className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg"
        >
          <Import className="size-5" />
        </div>
        <div className="space-y-1">
          <p className="font-semibold wrap-break-word">
            {farm.b_name_farm
              ? `Neem ${farm.b_name_farm} mee uit NMI Portal`
              : "Neem uw bedrijf mee uit NMI Portal"}
          </p>
          <p className="text-muted-foreground text-sm">
            Percelen, bemestingen, maatregelen en bodemanalyses komen in één keer over, zodat u
            niets opnieuw hoeft in te voeren.
          </p>
        </div>
      </div>
      <NavLink
        to={portalImportPath(calendar)}
        className={buttonVariants({ className: cn("shrink-0", onDismiss && "sm:mr-8") })}
      >
        Importeer uit NMI Portal
      </NavLink>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Melding over importeren uit NMI Portal sluiten"
          className="text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring absolute top-2 right-2 flex size-8 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  )
}
