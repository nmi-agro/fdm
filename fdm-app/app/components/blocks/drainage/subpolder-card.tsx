import type { SubpolderStatus } from "@nmi-agro/fdm-core"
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
import { Field, FieldLabel } from "~/components/ui/field"
import { Label } from "~/components/ui/label"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import { ConfirmDelete, FetcherDialog, ROW_ICON_BUTTON, STACKING_CARD_ACTION } from "./dialogs"
import { formatDrainageDate, toDateValue } from "./format"
import { type OtherField, OtherFieldsPicker } from "./other-fields"

/**
 * The statuses that hold in a year, oldest first: the last status before the year (which holds on
 * 1 January) and the statuses in the year.
 */
export function getSubpolderStatusesOfYear(
  statuses: SubpolderStatus[],
  year: number,
): SubpolderStatus[] {
  const start = new Date(year, 0, 1)
  const end = new Date(year + 1, 0, 1)
  const sorted = [...statuses].sort(
    (a, b) => new Date(a.b_subpolder_date).getTime() - new Date(b.b_subpolder_date).getTime(),
  )
  const before = sorted.filter((status) => new Date(status.b_subpolder_date) < start).at(-1)
  return [
    ...(before ? [before] : []),
    ...sorted.filter((status) => {
      const date = new Date(status.b_subpolder_date)
      return date >= start && date < end
    }),
  ]
}

/**
 * Whether the field lies in an area with onderbemaling in the selected year, with all recorded
 * statuses and the actions to record, correct and delete them.
 */
export function SubpolderCard({
  statuses,
  year,
  canWrite,
  defaultDate,
  otherFields,
}: {
  /** All statuses of the field. */
  statuses: SubpolderStatus[]
  year: number
  canWrite: boolean
  /** Default date for a new status (`YYYY-MM-DD`). */
  defaultDate: string
  /** The other fields of the farm, which a new status can also be recorded for. */
  otherFields: OtherField[]
}) {
  const [editing, setEditing] = useState<SubpolderStatus | "new" | null>(null)
  const ofYear = getSubpolderStatusesOfYear(statuses, year)
  const newestFirst = [...statuses].sort(
    (a, b) => new Date(b.b_subpolder_date).getTime() - new Date(a.b_subpolder_date).getTime(),
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={3}>
          Onderbemaling
        </CardTitle>
        <CardDescription className="col-start-1">
          Bij onderbemaling houdt een gemaal het slootpeil rond het perceel lager dan het peil in de
          omgeving.
        </CardDescription>
        {canWrite && (
          <CardAction className={STACKING_CARD_ACTION}>
            <Button size="sm" variant="outline" onClick={() => setEditing("new")}>
              <Plus aria-hidden />
              <span>Onderbemaling vastleggen</span>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-muted-foreground text-xs">In {year}</p>
          {ofYear.length === 0 ? (
            <p className="text-muted-foreground text-lg">Onbekend</p>
          ) : (
            <ul className="space-y-0.5">
              {ofYear.map((status) => (
                <li key={status.b_id_subpolder}>
                  <span className="text-lg font-semibold">{status.b_subpolder ? "Ja" : "Nee"}</span>{" "}
                  <span className="text-muted-foreground text-sm">
                    sinds {formatDrainageDate(status.b_subpolder_date)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {newestFirst.length > 0 && (
          <div className="space-y-1 border-t pt-3">
            <p className="text-muted-foreground text-xs" id="subpolder-all-years">
              Alle jaren
            </p>
            <ul className="divide-y" aria-labelledby="subpolder-all-years">
              {newestFirst.map((status) => (
                <li
                  key={status.b_id_subpolder}
                  className="flex min-h-10 items-center justify-between gap-2 py-1 text-sm"
                >
                  <span>
                    {`Vanaf ${formatDrainageDate(status.b_subpolder_date)}: ${status.b_subpolder ? "Ja" : "Nee"}`}
                  </span>
                  {canWrite && (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className={ROW_ICON_BUTTON}
                        title="Bewerken"
                        aria-label={`Status van ${formatDrainageDate(status.b_subpolder_date)} bewerken`}
                        onClick={() => setEditing(status)}
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                      </Button>
                      <ConfirmDelete
                        intent="subpolder-delete"
                        hidden={{ b_id_subpolder: status.b_id_subpolder }}
                        label={`Status van ${formatDrainageDate(status.b_subpolder_date)} verwijderen`}
                        title="Status verwijderen?"
                        description="De status wordt definitief verwijderd. Tot de volgende status geldt dan de vorige."
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>

      <FetcherDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === "new" ? "Onderbemaling vastleggen" : "Onderbemaling bewerken"}
        intent={editing === "new" ? "subpolder-add" : "subpolder-update"}
        hidden={editing && editing !== "new" ? { b_id_subpolder: editing.b_id_subpolder } : {}}
        validate={(form) => (form.get("b_subpolder") ? null : "Kies Ja of Nee.")}
      >
        <SubpolderFields
          status={editing && editing !== "new" ? editing : null}
          defaultDate={defaultDate}
        />
        {editing === "new" && <OtherFieldsPicker fields={otherFields} />}
      </FetcherDialog>
    </Card>
  )
}

function SubpolderFields({
  status,
  defaultDate,
}: {
  status: SubpolderStatus | null
  defaultDate: string
}) {
  const [value, setValue] = useState(status ? String(status.b_subpolder) : "")
  const [date, setDate] = useState(status ? toDateValue(status.b_subpolder_date) : defaultDate)
  return (
    <>
      <Field>
        <FieldLabel id="b_subpolder-label">
          Ligt dit perceel in een onderbemalingsgebied?
        </FieldLabel>
        <input type="hidden" name="b_subpolder" value={value} />
        <RadioGroup
          aria-labelledby="b_subpolder-label"
          value={value}
          onValueChange={(next) => setValue(String(next))}
          className="flex gap-6"
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem value="true" id="subpolder-yes" />
            <Label htmlFor="subpolder-yes" className="cursor-pointer font-normal">
              Ja
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="false" id="subpolder-no" />
            <Label htmlFor="subpolder-no" className="cursor-pointer font-normal">
              Nee
            </Label>
          </div>
        </RadioGroup>
      </Field>
      <input type="hidden" name="b_subpolder_date" value={date} />
      <DateField
        name="b_subpolder_date_picker"
        label="Vanaf"
        value={date}
        onChange={setDate}
        required
      />
    </>
  )
}
