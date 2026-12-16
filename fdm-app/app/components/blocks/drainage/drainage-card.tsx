import type { Drainage } from "@nmi-agro/fdm-core"
import {
  CalendarClock,
  CalendarX2,
  MoreHorizontal,
  Pencil,
  Replace,
  RotateCcw,
  Trash2,
} from "lucide-react"
import { useState } from "react"
import { useFetcher } from "react-router"
import { DateField } from "~/components/blocks/mineralization/date-field"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { DeleteDialog, FetcherDialog, STACKING_CARD_ACTION } from "./dialogs"
import { type DrainageFormMode, DrainageFormDialog } from "./drainage-form"
import {
  type DrainageOptions,
  describeDrainagePeriod,
  formatDrainageDate,
  formatDrainageNumber,
  optionLabel,
  toDateValue,
} from "./format"

/**
 * The properties of a drainage as label and value, `null` when unknown. Only the properties that
 * apply to its type: "Geen drainage" has none, and molgangen have no envelope, diameter or mark.
 */
function drainageProperties(
  drainage: Drainage,
  options: DrainageOptions,
): { label: string; value: string | null }[] {
  if (drainage.b_drainage_type === "none") return []
  const isMole = drainage.b_drainage_type === "mole"
  const rows: { label: string; value: string | null; applies?: boolean }[] = [
    {
      label: "Diepte",
      value:
        drainage.b_drainage_depth === null
          ? null
          : `${formatDrainageNumber(drainage.b_drainage_depth)} cm-mv`,
    },
    {
      label: "Drainafstand",
      value:
        drainage.b_drainage_spacing === null
          ? null
          : `${formatDrainageNumber(drainage.b_drainage_spacing)} m`,
    },
    {
      label: "Omhulling",
      value: optionLabel(options.envelopes, drainage.b_drainage_envelope),
      applies: !isMole,
    },
    { label: "Ligging", value: optionLabel(options.layouts, drainage.b_drainage_layout) },
    {
      label: "Diameter",
      value:
        drainage.b_drainage_diameter === null
          ? null
          : `${formatDrainageNumber(drainage.b_drainage_diameter)} mm`,
      applies: !isMole,
    },
    {
      label: "Afschot",
      value:
        drainage.b_drainage_slope === null
          ? null
          : `${formatDrainageNumber(drainage.b_drainage_slope)} mm/m`,
    },
    {
      label: "KOMO-keurmerk",
      value: drainage.b_drainage_komo === null ? null : drainage.b_drainage_komo ? "Ja" : "Nee",
      applies: !isMole,
    },
  ]
  return rows.filter((row) => row.applies !== false).map(({ label, value }) => ({ label, value }))
}

/**
 * The drainage of the field in the selected year: its type, period and known properties, with the
 * actions to correct, replace, end or delete it.
 */
export function DrainageCard({
  drainage,
  options,
  canWrite,
  defaultDate,
  defaultEndDate,
  showLastFlushing = false,
}: {
  drainage: Drainage
  options: DrainageOptions
  canWrite: boolean
  /**
   * Show the last flushing among the properties: for an earlier drainage, whose flushings the page
   * doesn't list.
   */
  showLastFlushing?: boolean
  /** Default start date of a replacement (`YYYY-MM-DD`). */
  defaultDate: string
  /**
   * Default end date (`YYYY-MM-DD`). An end on 1 January counts as the end of the year before, so
   * in an earlier year this is 31 December, which keeps the drainage in that year.
   */
  defaultEndDate: string
}) {
  const [formMode, setFormMode] = useState<DrainageFormMode | null>(null)
  const [ending, setEnding] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const typeLabel = optionLabel(options.types, drainage.b_drainage_type)
  const all = drainageProperties(drainage, options)
  const lastFlushing = drainage.flushings[0]
  const known = [
    ...all.filter((row): row is { label: string; value: string } => row.value !== null),
    ...(showLastFlushing && lastFlushing
      ? [
          {
            label: "Laatst doorgespoten",
            value: formatDrainageDate(lastFlushing.b_drainage_flushing_date),
          },
        ]
      : []),
  ]
  const unknownCount = all.length - all.filter((row) => row.value !== null).length
  // "Geen drainage" has nothing to end; a change to drains is recorded with Vervangen
  const canEnd = !drainage.b_drainage_end && drainage.b_drainage_type !== "none"
  // An end date can be corrected, or cleared when the drainage turns out to be still in use
  const hasEnd = drainage.b_drainage_end !== null
  const reopenFetcher = useFetcher()

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={3} className="text-lg">
          {typeLabel}
        </CardTitle>
        <CardDescription className="col-start-1">
          {describeDrainagePeriod(drainage)}
        </CardDescription>
        {canWrite && (
          <CardAction className={`flex gap-1 ${STACKING_CARD_ACTION}`}>
            <Button variant="outline" size="sm" onClick={() => setFormMode("edit")}>
              <Pencil aria-hidden />
              <span>Bewerken</span>
            </Button>
            {/* The changes over time sit together, out of the way of a correction */}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="ghost" size="sm" aria-label={`Meer acties voor ${typeLabel}`}>
                    <MoreHorizontal aria-hidden />
                    <span>Meer</span>
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setFormMode("replace")}>
                  <Replace aria-hidden />
                  <span>Vervangen</span>
                </DropdownMenuItem>
                {canEnd && (
                  <DropdownMenuItem onClick={() => setEnding(true)}>
                    <CalendarX2 aria-hidden />
                    <span>Buiten gebruik stellen</span>
                  </DropdownMenuItem>
                )}
                {hasEnd && (
                  <>
                    <DropdownMenuItem onClick={() => setEnding(true)}>
                      <CalendarClock aria-hidden />
                      <span>Einddatum wijzigen</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={reopenFetcher.state !== "idle"}
                      onClick={() =>
                        reopenFetcher.submit(
                          { intent: "reopen", b_id_drainage: drainage.b_id_drainage },
                          { method: "post" },
                        )
                      }
                    >
                      <RotateCcw aria-hidden />
                      <span>Weer in gebruik nemen</span>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
                  <Trash2 aria-hidden />
                  <span>Verwijderen</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </CardAction>
        )}
      </CardHeader>
      {(known.length > 0 || unknownCount > 0) && (
        <CardContent className="space-y-3">
          {known.length > 0 && (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
              {known.map((row) => (
                <div key={row.label}>
                  <dt className="text-muted-foreground text-xs">{row.label}</dt>
                  <dd className="text-sm font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {unknownCount > 0 && (
            <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm">
              <span>
                {unknownCount === 1 ? "1 gegeven onbekend" : `${unknownCount} gegevens onbekend`}
              </span>
              {canWrite && (
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => setFormMode("edit")}
                >
                  <span>Aanvullen</span>
                </Button>
              )}
            </p>
          )}
        </CardContent>
      )}

      <DrainageFormDialog
        open={formMode !== null}
        onOpenChange={(open) => !open && setFormMode(null)}
        mode={formMode ?? "edit"}
        drainage={drainage}
        options={options}
        defaultStart={defaultDate}
      />
      <EndDrainageDialog
        open={ending}
        onOpenChange={setEnding}
        drainage={drainage}
        defaultDate={hasEnd ? toDateValue(drainage.b_drainage_end) : defaultEndDate}
        correcting={hasEnd}
      />
      <DeleteDialog
        open={deleting}
        onOpenChange={setDeleting}
        intent="delete"
        hidden={{ b_id_drainage: drainage.b_id_drainage }}
        title="Drainage verwijderen?"
        description={
          <>
            <span>
              De drainage wordt definitief verwijderd, met de peilen en het doorspuiten. Dit kan
              niet ongedaan worden gemaakt.
            </span>
            <br />
            <br />
            <span className="text-foreground font-medium">
              Is de drainage verwijderd of vervangen?
            </span>{" "}
            <span>
              Kies dan Buiten gebruik stellen of Vervangen, zodat de geschiedenis bewaard blijft.
            </span>
          </>
        }
      />
    </Card>
  )
}

/**
 * The dialog that takes a drainage out of use (the drains were removed, or no longer work), or
 * corrects the end date of a drainage that was already taken out of use.
 */
function EndDrainageDialog({
  open,
  onOpenChange,
  drainage,
  defaultDate,
  correcting,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  drainage: Drainage
  defaultDate: string
  /** The drainage already has an end date, which is corrected. */
  correcting: boolean
}) {
  return (
    <FetcherDialog
      open={open}
      onOpenChange={onOpenChange}
      title={correcting ? "Einddatum wijzigen" : "Drainage buiten gebruik stellen"}
      description={
        correcting
          ? "Pas de einddatum aan. De drainage telt mee tot en met de einddatum."
          : "Zijn de drains verwijderd, of werken ze niet meer? De drainage telt mee tot en met de einddatum."
      }
      intent="end"
      hidden={{ b_id_drainage: drainage.b_id_drainage }}
      submitLabel={correcting ? "Opslaan" : "Buiten gebruik stellen"}
    >
      <EndDateField
        defaultDate={defaultDate}
        min={toDateValue(drainage.b_drainage_start) || undefined}
      />
    </FetcherDialog>
  )
}

function EndDateField({ defaultDate, min }: { defaultDate: string; min?: string }) {
  const [date, setDate] = useState(defaultDate)
  return (
    <>
      <input type="hidden" name="b_drainage_end" value={date} />
      <DateField
        name="b_drainage_end_picker"
        label="Einddatum"
        value={date}
        onChange={setDate}
        min={min}
        required
      />
    </>
  )
}
