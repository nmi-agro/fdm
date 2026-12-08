import { ArrowRight, Import, X } from "lucide-react"
import { useSyncExternalStore } from "react"
import { Link } from "react-router"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { usePortalImportEnabled } from "~/hooks/use-portal-import-enabled"
import { useCalendarStore } from "~/store/calendar"
import { usePortalImportSeenStore } from "~/store/portal-import-seen"

const { persist } = usePortalImportSeenStore

/** Calendar year for the import when the user looks at all years. */
const CURRENT_YEAR = String(new Date().getFullYear())

/** Whether the persisted state has been read from localStorage; never on the server. */
function useHasHydrated() {
  return useSyncExternalStore(
    (onChange) => persist.onFinishHydration(onChange),
    () => persist.hasHydrated(),
    () => false,
  )
}

/**
 * Sidebar notice that announces the farm import from NMI Portal, with a link to the changelog.
 *
 * It shows until the user closes it, follows its link or opens the import page (see
 * {@link usePortalImportSeenStore}). It is not shown when the import is not available in this
 * environment or its feature flag is off (see {@link usePortalImportEnabled}), nor before the
 * stored state is read, so a user who has seen it doesn't see it flash.
 *
 * @param isPortalImportConfigured - Whether the NMI Portal import is available.
 */
export function PortalImportAnnouncement({
  isPortalImportConfigured,
}: {
  isPortalImportConfigured: boolean
}) {
  const isEnabled = usePortalImportEnabled(isPortalImportConfigured)
  const hasHydrated = useHasHydrated()
  const seen = usePortalImportSeenStore((state) => state.seen)
  const markAsSeen = usePortalImportSeenStore((state) => state.markAsSeen)
  // The import starts in the calendar year the user is looking at, or this year for all years.
  const selectedCalendar = useCalendarStore((state) => state.calendar)
  const calendar = /^\d{4}$/.test(selectedCalendar) ? selectedCalendar : CURRENT_YEAR

  if (!isEnabled || !hasHydrated || seen) {
    return null
  }

  return (
    <Alert
      // A standing notice, not an urgent message: screen readers should not announce it on load.
      role="note"
      className="bg-sidebar-accent/50 motion-safe:animate-in motion-safe:fade-in mx-2 mt-2 w-auto py-2.5 pr-10 pl-3 duration-300 ease-out group-data-[collapsible=icon]:hidden [&>svg]:top-3 [&>svg]:left-3 [&>svg~*]:pl-6"
    >
      {/* Before the icon, so the Alert's padding for the content after its icon skips it. */}
      <button
        type="button"
        onClick={markAsSeen}
        aria-label="Melding over importeren uit NMI Portal sluiten"
        className="text-muted-foreground hover:text-foreground hover:bg-sidebar-accent focus-visible:ring-sidebar-ring absolute top-1 right-1 flex size-8 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
      <Import aria-hidden="true" className="text-primary size-4" />
      <AlertTitle className="leading-5 font-semibold">Nieuw: importeren uit NMI Portal</AlertTitle>
      <AlertDescription className="text-muted-foreground text-xs leading-4">
        <p>Had u een bedrijf in NMI Portal? Dan kunt u het nu in één keer overnemen.</p>
        {/* Opening the import page marks the announcement as seen. */}
        <Link
          to={`/farm/create/${calendar}/import-from-portal`}
          onClick={markAsSeen}
          className="text-foreground focus-visible:ring-sidebar-ring mt-2 inline-flex items-center gap-1 rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2"
        >
          Naar importeren
          <ArrowRight aria-hidden="true" className="size-3" />
        </Link>
      </AlertDescription>
    </Alert>
  )
}
