import { CircleCheck, X } from "lucide-react"
import { useSyncExternalStore } from "react"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { formatPortalImportCounts } from "~/lib/portal-import-summary"
import { usePortalImportSummaryStore } from "~/store/portal-import-summary"

const { persist } = usePortalImportSummaryStore

/** Whether the persisted summaries have been read from sessionStorage; never on the server. */
function useHasHydrated() {
  return useSyncExternalStore(
    (onChange) => persist.onFinishHydration(onChange),
    () => persist.hasHydrated(),
    () => false,
  )
}

/**
 * Tells the user what the NMI Portal import added to the new farm and what it left out, so they
 * know what to check. Shown on the field pages of the farm creation wizard until the user closes
 * it; nothing is shown for a farm that was not imported.
 *
 * @param b_id_farm - ID of the farm whose import to summarize.
 */
export function PortalImportSummaryAlert({ b_id_farm }: { b_id_farm: string }) {
  const hasHydrated = useHasHydrated()
  const summary = usePortalImportSummaryStore((state) => state.summaries[b_id_farm])
  const dismiss = usePortalImportSummaryStore((state) => state.dismiss)

  if (!hasHydrated || !summary) return null

  const imported = formatPortalImportCounts(summary.imported)
  const skipped = formatPortalImportCounts(summary.skipped)

  return (
    <Alert role="status" className="pr-12">
      {/* Before the icon, so the Alert's padding for the content after its icon skips it. */}
      <button
        type="button"
        onClick={() => dismiss(b_id_farm)}
        aria-label="Melding over het importeren sluiten"
        className="text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring absolute top-2 right-2 flex size-8 items-center justify-center rounded-md transition-colors outline-none focus-visible:ring-2"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
      <CircleCheck aria-hidden="true" className="size-4" />
      <AlertTitle>Bedrijf geïmporteerd uit NMI Portal</AlertTitle>
      <AlertDescription className="space-y-1">
        <p>
          {imported
            ? `Overgenomen: ${imported}.`
            : "Er zijn geen percelen of andere gegevens overgenomen."}
        </p>
        {skipped ? (
          <p>
            Niet overgenomen: {skipped}. Deze gegevens konden niet worden toegevoegd, bijvoorbeeld
            door een onbekende meststof, of omdat ze niet passen bij het gewas uit de BRP.
            Controleer uw percelen en vul aan wat ontbreekt.
          </p>
        ) : (
          <p className="text-muted-foreground">Alle gegevens van het bedrijf zijn overgenomen.</p>
        )}
        {summary.failedFields > 0 && (
          <p>
            {summary.failedFields === 1
              ? "Van 1 perceel kon het gewas niet uit de BRP worden opgehaald. Vul de hoofdteelt daar zelf in."
              : `Van ${summary.failedFields} percelen kon het gewas niet uit de BRP worden opgehaald. Vul de hoofdteelt daar zelf in.`}
          </p>
        )}
      </AlertDescription>
    </Alert>
  )
}
