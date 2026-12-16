import type { Drainage, DrainageFlushing } from "@nmi-agro/fdm-core"
import { Pencil, Plus } from "lucide-react"
import { useState } from "react"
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
import { ConfirmDelete, FetcherDialog, ROW_ICON_BUTTON, STACKING_CARD_ACTION } from "./dialogs"
import { formatDrainageDate, toDateValue } from "./format"

/**
 * The flushings of the drains, newest first, with the actions to record, correct and delete them.
 */
export function DrainageFlushings({
  drainage,
  canWrite,
  defaultDate,
}: {
  drainage: Drainage
  canWrite: boolean
  /** Default date for a new flushing (`YYYY-MM-DD`). */
  defaultDate: string
}) {
  const [editing, setEditing] = useState<DrainageFlushing | "new" | null>(null)

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={3}>
          Doorspuiten
        </CardTitle>
        <CardDescription className="col-start-1">
          Doorspuiten verwijdert slib en ijzeroker uit de drains.
        </CardDescription>
        {canWrite && (
          <CardAction className={STACKING_CARD_ACTION}>
            <Button size="sm" variant="outline" onClick={() => setEditing("new")}>
              <Plus aria-hidden />
              <span>Doorspuiten vastleggen</span>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {drainage.flushings.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nog niet vastgelegd.</p>
        ) : (
          <>
            {/* The flushings of the drains over all years, not only the selected one */}
            <p className="text-muted-foreground text-xs" id="flushings-all-years">
              Alle jaren
            </p>
            <ul className="divide-y" aria-labelledby="flushings-all-years">
              {drainage.flushings.map((flushing) => (
                <li
                  key={flushing.b_id_drainage_flushing}
                  className="flex min-h-10 items-center justify-between gap-2 py-1 text-sm"
                >
                  <span>{formatDrainageDate(flushing.b_drainage_flushing_date)}</span>
                  {canWrite && (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className={ROW_ICON_BUTTON}
                        title="Bewerken"
                        aria-label={`Doorspuiten van ${formatDrainageDate(flushing.b_drainage_flushing_date)} bewerken`}
                        onClick={() => setEditing(flushing)}
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                      </Button>
                      <ConfirmDelete
                        intent="flushing-delete"
                        hidden={{ b_id_drainage_flushing: flushing.b_id_drainage_flushing }}
                        label={`Doorspuiten van ${formatDrainageDate(flushing.b_drainage_flushing_date)} verwijderen`}
                        title="Doorspuiten verwijderen?"
                        description="Deze datum wordt definitief verwijderd."
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>

      <FetcherDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === "new" ? "Doorspuiten vastleggen" : "Doorspuiten bewerken"}
        intent={editing === "new" ? "flushing-add" : "flushing-update"}
        hidden={
          editing && editing !== "new"
            ? { b_id_drainage_flushing: editing.b_id_drainage_flushing }
            : { b_id_drainage: drainage.b_id_drainage }
        }
      >
        <FlushingDateField
          min={toDateValue(drainage.b_drainage_start) || undefined}
          max={toDateValue(drainage.b_drainage_end) || undefined}
          defaultDate={
            editing && editing !== "new"
              ? toDateValue(editing.b_drainage_flushing_date)
              : defaultDate
          }
        />
      </FetcherDialog>
    </Card>
  )
}

function FlushingDateField({
  defaultDate,
  min,
  max,
}: {
  defaultDate: string
  /** The period of the drainage (`YYYY-MM-DD`), in which the flushing must lie. */
  min?: string
  max?: string
}) {
  const [date, setDate] = useState(defaultDate)
  return (
    <>
      <input type="hidden" name="b_drainage_flushing_date" value={date} />
      <DateField
        name="b_drainage_flushing_date_picker"
        label="Datum"
        value={date}
        onChange={setDate}
        min={min}
        max={max}
        required
      />
    </>
  )
}
