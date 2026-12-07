import { Trash2 } from "lucide-react"
import { useFetcher } from "react-router"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
import { Spinner } from "~/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"

/**
 * "Verwijderen" for a data request of an organization, with a confirmation. Posts to the page of
 * the request, which deletes it and goes back to the list. `compact` shows an icon button for a
 * table row; otherwise a button with a label. `canEnd` points to "Beëindigen" for an open
 * request, which keeps the submitted reports.
 */
export function RemoveRequestDialog({
  slug,
  b_id_request,
  title,
  compact = false,
  canEnd = false,
}: {
  slug: string
  b_id_request: string
  title: string
  compact?: boolean
  canEnd?: boolean
}) {
  const fetcher = useFetcher()
  const isDeleting = fetcher.state !== "idle"

  const trigger = compact ? (
    <Tooltip>
      <TooltipTrigger
        render={
          <AlertDialogTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive h-8 w-8"
                aria-label={`Uitvraag ${title} verwijderen`}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            }
          />
        }
      />
      <TooltipContent>Verwijderen</TooltipContent>
    </Tooltip>
  ) : (
    <AlertDialogTrigger
      render={
        <Button type="button" variant="outline">
          <Trash2 aria-hidden="true" />
          <span>Verwijderen</span>
        </Button>
      }
    />
  )

  return (
    <AlertDialog>
      {trigger}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Uitvraag "{title}" verwijderen?</AlertDialogTitle>
          <AlertDialogDescription>
            De uitvraag en de deelnames van bedrijven verdwijnen. Uw organisatie kan de ingediende
            rapporten daarna niet meer openen; ze blijven bij Rapporten staan als "Uitvraag
            verwijderd", zonder inhoud. De bedrijven houden hun rapporten en de eigenaren van de
            deelnemende bedrijven krijgen een e-mail. Dit kunt u niet ongedaan maken.
            {canEnd && (
              <span className="mt-2 block">
                Wilt u alleen stoppen? Kies dan Beëindigen: uw organisatie houdt de ingediende
                rapporten tot de toegang eindigt.
              </span>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Annuleren</AlertDialogCancel>
          {/* `?index`: the page of the request is an index route */}
          <fetcher.Form
            method="post"
            action={`/organization/${slug}/requests/${b_id_request}?index`}
          >
            <input type="hidden" name="intent" value="remove_request" />
            <Button type="submit" variant="destructive" disabled={isDeleting} className="w-full">
              {isDeleting && <Spinner />}
              <span>Uitvraag verwijderen</span>
            </Button>
          </fetcher.Form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
