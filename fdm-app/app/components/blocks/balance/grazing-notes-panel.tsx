import type { GrazingBalanceInfo } from "@nmi-agro/fdm-calculator"
import { ChevronDown, Info, TriangleAlert } from "lucide-react"
import { NavLink } from "react-router"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible"
import { type GrazingNotesBalance, type GrazingNoteTarget, getGrazingNotes } from "./grazing-notes"

/** The link of each page where a note can be resolved, as in the phosphate card. */
const TARGET_LABELS: Record<GrazingNoteTarget, string> = {
  grazing: "Beweiding",
  soil: "Bodemanalyses",
  cultivation: "Gewassen en oogsten",
  field: "Perceelgegevens",
  livestock: "Koppels",
}

/**
 * How the grazing terms of a field were calculated, below the terms of its balance: the basis of the
 * values (national defaults), a visible line when grazings are left out, and, collapsed, the points
 * to check with links to the pages where they are resolved. Rendered only for a field with grazing.
 *
 * @param info - The grazing information of the field balance (`balance.grazing`).
 * @param grazings - The grazings of the field input, for their periods and herds.
 * @param herds - The herds of the field input, for their animal categories.
 * @param balance - The balance the notes are for.
 * @param fieldHref - The page of the field, e.g. `/farm/…/2025/field/…`.
 * @param livestockHref - The livestock page of the farm, where the herds are.
 */
export function GrazingNotesPanel({
  info,
  grazings,
  herds,
  balance,
  fieldHref,
  livestockHref,
}: {
  info: GrazingBalanceInfo | undefined
  grazings: {
    l_id_grazing: string
    l_id_herd?: string
    l_grazing_start: Date
    l_grazing_end?: Date | null
  }[]
  herds: { l_id_herd: string; l_id_category?: string | null }[]
  balance: GrazingNotesBalance
  fieldHref: string
  livestockHref: string
}) {
  const notes = getGrazingNotes(info, grazings, balance, herds)
  if (!notes) return null
  const hrefs: Record<GrazingNoteTarget, string> = {
    grazing: `${fieldHref}/grazing`,
    soil: `${fieldHref}/soil`,
    cultivation: `${fieldHref}/cultivation`,
    field: `${fieldHref}/settings`,
    livestock: livestockHref,
  }
  return (
    <div className="mt-6 space-y-2 border-t pt-3">
      <p className="text-muted-foreground flex items-start gap-2 text-xs">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span key={notes.basis}>{notes.basis}</span>
      </p>
      {notes.skipped > 0 ? (
        // A left-out grazing changes the balance, so it is not hidden in the collapsed list
        <p className="flex max-w-[75ch] items-start gap-2 text-sm text-amber-800">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span key={notes.skipped}>
            {notes.skipped === 1
              ? "1 beweiding telt niet mee in deze balans. Zie de aandachtspunten hieronder."
              : `${notes.skipped} beweidingen tellen niet mee in deze balans. Zie de aandachtspunten hieronder.`}
          </span>
        </p>
      ) : null}
      {notes.attention.length > 0 ? (
        <Collapsible>
          <CollapsibleTrigger className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 group -my-1 flex min-h-6 items-center gap-2 rounded-sm py-1 text-xs outline-none focus-visible:ring-[3px]">
            <TriangleAlert className="size-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>Aandachtspunten beweiding</span>
            <span key={notes.attention.length} className="tabular-nums">
              ({notes.attention.length})
            </span>
            <ChevronDown
              className="size-3.5 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-2 pt-2 pl-5 text-xs">
            <ul className="max-w-[75ch] space-y-2">
              {notes.attention.map((note) => (
                <li
                  key={`${note.l_id_grazing ?? ""}|${note.text}`}
                  className="text-muted-foreground"
                >
                  {note.text}
                </li>
              ))}
            </ul>
            {notes.targets.length > 0 ? (
              <p className="flex flex-wrap gap-x-4 gap-y-1">
                {notes.targets.map((target) => (
                  <NavLink
                    key={target}
                    to={hrefs[target]}
                    className="font-medium underline underline-offset-4"
                  >
                    {TARGET_LABELS[target]}
                  </NavLink>
                ))}
              </p>
            ) : null}
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  )
}
