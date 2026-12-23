import { cn } from "cn"
import { format } from "date-fns"
import { ChevronDown, ChevronUp, Loader2, Sparkles } from "lucide-react"
import { useState } from "react"
import { NavLink, useFetcher } from "react-router"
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
import { CultivationSuggestionStatusBanner } from "./suggestion"

/** A field without a main cultivation, with its BRP-based cultivation suggestion. */
export type FieldCultivationSuggestion = {
  b_id: string
  b_name: string
  result: CultivationSuggestionResult
}

/** The fetcher key of accepting the suggestions of a year, shared by the panel and its dialog. */
function acceptSuggestionsFetcherKey(cultivationYear: string) {
  return `accept-cultivation-suggestions:${cultivationYear}`
}

/**
 * The "Teeltassistent" panel: tells how many fields have no main cultivation in the year and lets
 * the user review and accept the BRP-based suggestions for them in one step, in the
 * {@link CultivationReviewDialog}.
 *
 * The suggestions come from the NMI API and may arrive after the page has rendered. While
 * `fields` is `undefined`, the panel shows the number of fields and that the suggestions are
 * being loaded.
 */
export function CultivationAssistant({
  b_id_farm,
  cultivationYear,
  fieldsMissingCultivation,
  fields,
  canWrite,
  manualCultivationPath = (b_id) => `${cultivationYear}/field/${b_id}/cultivation`,
}: {
  b_id_farm: string
  cultivationYear: string
  /** Link to add the main cultivation of a field by hand; by default relative to the farm page. */
  manualCultivationPath?: (b_id: string) => string
  /** Number of fields without a main cultivation in the year. */
  fieldsMissingCultivation: number
  /** The suggestion per field, or `undefined` while they are being loaded. */
  fields: FieldCultivationSuggestion[] | undefined
  canWrite: boolean
}) {
  const fetcher = useFetcher({ key: acceptSuggestionsFetcherKey(cultivationYear) })
  const isAccepting = fetcher.state !== "idle"
  const [showDetails, setShowDetails] = useState(false)
  // Each opening mounts a new dialog, so its selection starts fresh
  const [review, setReview] = useState<{ key: number; selected?: string[] } | null>(null)

  const suggestedFieldsCount = (fields ?? []).filter(
    (field) => field.result.status === "suggested",
  ).length

  const openReview = (selected?: string[]) =>
    setReview((prev) => ({ key: (prev?.key ?? 0) + 1, selected }))

  return (
    <>
      <div className="space-y-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5 transition-all">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 shrink-0 rounded-md bg-amber-500/15 p-1.5 text-amber-700">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-amber-950">Teeltassistent</p>
            <p className="mt-0.5 text-xs text-amber-800/90">
              {fieldsMissingCultivation}{" "}
              {fieldsMissingCultivation === 1 ? "perceel heeft" : "percelen hebben"} nog geen
              hoofdteelt voor dit jaar.
            </p>
          </div>
        </div>

        {fields === undefined ? (
          <div
            role="status"
            className="flex items-center gap-1.5 border-t border-amber-500/15 pt-2 text-xs text-amber-800/90"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>BRP-voorstellen ophalen...</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/15 pt-1">
            {suggestedFieldsCount > 0 && canWrite ? (
              <Button
                type="button"
                size="sm"
                onClick={() => openReview()}
                disabled={isAccepting}
                className="h-8 cursor-pointer gap-1.5 bg-amber-600 text-xs font-medium text-white shadow-xs transition-all hover:bg-amber-700"
              >
                Controleer & accepteer ({suggestedFieldsCount})
              </Button>
            ) : (
              <div />
            )}

            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="ml-auto flex cursor-pointer items-center gap-1 text-xs font-medium text-amber-800 underline underline-offset-2 hover:text-amber-950"
            >
              {showDetails ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span key="hide">Verberg details</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span key="show">Details per perceel</span>
                </>
              )}
            </button>
          </div>
        )}

        {fields !== undefined && showDetails && (
          <div className="max-h-80 space-y-2.5 overflow-y-auto border-t border-amber-500/20 pt-3">
            {fields.map((field) => (
              <div key={field.b_id} className="space-y-1">
                <CultivationSuggestionStatusBanner
                  b_id_farm={b_id_farm}
                  calendar={cultivationYear}
                  b_id={field.b_id}
                  b_name={field.b_name}
                  result={field.result}
                  onAccept={canWrite ? () => openReview([field.b_id]) : undefined}
                  canWrite={canWrite}
                />
                {field.result.status !== "suggested" && (
                  <NavLink
                    to={manualCultivationPath(field.b_id)}
                    className="block text-xs text-amber-800/80 underline underline-offset-2 hover:text-amber-950"
                  >
                    {field.b_name}: hoofdteelt handmatig toevoegen →
                  </NavLink>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {fields !== undefined && review !== null && (
        <CultivationReviewDialog
          key={review.key}
          open
          onOpenChange={(open) => {
            if (!open) setReview(null)
          }}
          cultivationYear={cultivationYear}
          fields={fields}
          initialSelectedFieldIds={review.selected}
        />
      )}
    </>
  )
}

/**
 * The review of the BRP-based main cultivation suggestions of a year: the user checks
 * the suggested crops, unticks fields and adds the rest in one step. The form posts the
 * `accept_all_suggestions` intent to the route that renders the dialog.
 *
 * Mount it again (with a new `key`) each time it opens, so the selection starts fresh.
 */
export function CultivationReviewDialog({
  open,
  onOpenChange,
  cultivationYear,
  fields,
  initialSelectedFieldIds,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cultivationYear: string
  fields: FieldCultivationSuggestion[]
  /** The fields selected when the dialog opens; by default all fields with a suggestion. */
  initialSelectedFieldIds?: string[]
}) {
  // Keyed, so a dialog mounted again while an earlier acceptance still runs sees it as busy
  const fetcher = useFetcher({ key: acceptSuggestionsFetcherKey(cultivationYear) })
  const isAccepting = fetcher.state !== "idle"
  const suggestedFields = fields.filter((field) => field.result.status === "suggested")

  // Pruned against the current suggestions during render, so a field that drops out of the list
  // (e.g. after a revalidation) can't linger as "selected"
  const [rawSelectedFieldIds, setSelectedFieldIds] = useState<string[]>(
    () => initialSelectedFieldIds ?? suggestedFields.map((field) => field.b_id),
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
