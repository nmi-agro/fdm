import { cn } from "cn"
import { format } from "date-fns"
import { Sparkles } from "lucide-react"
import { useState } from "react"
import { useFetcher } from "react-router"
import type { CultivationSuggestionResult } from "~/lib/cultivation-suggestion.server"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"

/** A field without a main cultivation, with its BRP-based cultivation suggestion. */
export type FieldCultivationSuggestion = {
  b_id: string
  b_name: string
  result: CultivationSuggestionResult
}

/**
 * The review of the BRP-based main cultivation suggestions on the farm dashboard: the user checks
 * the suggested crops, unticks fields and adds the rest in one step. The form posts the
 * `accept_all_suggestions` intent to the route that renders the dialog.
 *
 * Mount it again (with a new `key`) each time it opens, so all suggested fields start selected.
 */
export function CultivationReviewDialog({
  open,
  onOpenChange,
  cultivationYear,
  fields,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cultivationYear: string
  fields: FieldCultivationSuggestion[]
}) {
  // Keyed, so a dialog mounted again while an earlier acceptance still runs sees it as busy
  const fetcher = useFetcher({ key: `accept-cultivation-suggestions:${cultivationYear}` })
  const isAccepting = fetcher.state !== "idle"
  const suggestedFields = fields.filter((field) => field.result.status === "suggested")

  // Pruned against the current suggestions during render, so a field that drops out of the list
  // (e.g. after a revalidation) can't linger as "selected"
  const [rawSelectedFieldIds, setSelectedFieldIds] = useState<string[]>(() =>
    suggestedFields.map((field) => field.b_id),
  )
  const selectedFieldIds = rawSelectedFieldIds.filter((id) =>
    suggestedFields.some((field) => field.b_id === id),
  )

  const toggleFieldSelection = (b_id: string) => {
    setSelectedFieldIds((prev) =>
      prev.includes(b_id) ? prev.filter((id) => id !== b_id) : [...prev, b_id],
    )
  }

  const toggleAllFields = () => {
    setSelectedFieldIds(
      selectedFieldIds.length === suggestedFields.length
        ? []
        : suggestedFields.map((field) => field.b_id),
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="bg-muted text-foreground rounded-md p-2">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="text-left">
              <DialogTitle>Voorstellen voor de hoofdteelt controleren</DialogTitle>
              <DialogDescription className="mt-1 text-xs">
                {/* Keyed by the count, so a translated text is replaced when it changes */}
                <span key={suggestedFields.length}>
                  {`Controleer de BRP-schattingen voor ${suggestedFields.length} ${suggestedFields.length === 1 ? "perceel" : "percelen"}. Vink percelen aan of uit voordat u ze in één stap toevoegt.`}
                </span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="text-muted-foreground flex items-center justify-between border-b pb-2 text-xs">
            <span
              key={`${selectedFieldIds.length}/${suggestedFields.length}`}
              className="font-medium"
            >
              {`${selectedFieldIds.length} van ${suggestedFields.length} percelen geselecteerd`}
            </span>
            <button
              type="button"
              onClick={toggleAllFields}
              className="text-primary cursor-pointer text-xs font-medium hover:underline"
            >
              <span key={selectedFieldIds.length === suggestedFields.length ? "none" : "all"}>
                {selectedFieldIds.length === suggestedFields.length
                  ? "Alles deselecteren"
                  : "Alles selecteren"}
              </span>
            </button>
          </div>

          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {suggestedFields.map((field) => {
              const isChecked = selectedFieldIds.includes(field.b_id)
              const suggestion =
                field.result.status === "suggested" ? field.result.suggestion : undefined
              if (!suggestion) return null

              return (
                <div
                  key={field.b_id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isChecked}
                  onClick={() => toggleFieldSelection(field.b_id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      toggleFieldSelection(field.b_id)
                    }
                  }}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                    isChecked
                      ? "border-primary/30 bg-muted/40"
                      : "border-border opacity-60 hover:opacity-100",
                  )}
                >
                  <Checkbox
                    checked={isChecked}
                    tabIndex={-1}
                    className="pointer-events-none mt-0.5"
                  />
                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-foreground font-semibold">{field.b_name}</p>
                      <Badge variant="secondary" className="py-0 text-[10px] font-normal">
                        BRP-schatting
                      </Badge>
                    </div>
                    <p className="text-muted-foreground font-medium">
                      Voorgesteld gewas:{" "}
                      <span className="text-foreground font-semibold">{suggestion.b_lu_name}</span>
                    </p>
                    <div className="text-muted-foreground flex items-center gap-3 text-[11px]">
                      <span>
                        Start:{" "}
                        <span className="text-foreground font-medium">
                          {format(new Date(suggestion.b_lu_start), "dd-MM-yyyy")}
                        </span>
                      </span>
                      {suggestion.b_lu_end && (
                        <span>
                          Einde:{" "}
                          <span className="text-foreground font-medium">
                            {format(new Date(suggestion.b_lu_end), "dd-MM-yyyy")}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isAccepting}
          >
            Annuleren
          </Button>
          {/* The dialog closes on submit; the toast reports how many crops were added */}
          <fetcher.Form method="post" onSubmit={() => onOpenChange(false)}>
            <input type="hidden" name="intent" value="accept_all_suggestions" />
            <input type="hidden" name="calendar" value={cultivationYear} />
            {selectedFieldIds.map((b_id) => (
              <input key={b_id} type="hidden" name="selected_b_id" value={b_id} />
            ))}
            <Button type="submit" disabled={selectedFieldIds.length === 0 || isAccepting}>
              <span key={selectedFieldIds.length}>
                {`Bevestigen en toevoegen (${selectedFieldIds.length})`}
              </span>
            </Button>
          </fetcher.Form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
