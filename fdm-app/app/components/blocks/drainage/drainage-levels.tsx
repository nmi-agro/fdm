import type { Drainage, DrainageLevel } from "@nmi-agro/fdm-core"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { Pencil, Plus } from "lucide-react"
import { useState } from "react"
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"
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
import { type ChartConfig, ChartContainer } from "~/components/ui/chart"
import { Field, FieldDescription, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { ConfirmDelete, FetcherDialog, ROW_ICON_BUTTON, STACKING_CARD_ACTION } from "./dialogs"
import { formatDrainageDate, formatDrainageNumber, toDateValue } from "./format"

const chartConfig = {
  level: { label: "Peil", color: "var(--chart-2)" },
} satisfies ChartConfig

/** Start and end of a calendar year, in local time. */
function yearBounds(year: number): { start: Date; end: Date } {
  return { start: new Date(year, 0, 1), end: new Date(year, 11, 31, 23, 59, 59, 999) }
}

/**
 * The level settings that matter for a year: the settings in the year, and the last earlier
 * setting, which gives the level on 1 January.
 */
export function getLevelsOfYear(
  levels: DrainageLevel[],
  year: number,
): { atStart: DrainageLevel | null; inYear: DrainageLevel[] } {
  const { start, end } = yearBounds(year)
  const sorted = [...levels].sort(
    (a, b) =>
      new Date(a.b_drainage_level_date).getTime() - new Date(b.b_drainage_level_date).getTime(),
  )
  const before = sorted.filter((level) => new Date(level.b_drainage_level_date) < start)
  return {
    atStart: before.at(-1) ?? null,
    inYear: sorted.filter((level) => {
      const date = new Date(level.b_drainage_level_date)
      return date >= start && date <= end
    }),
  }
}

/**
 * The level of controlled drainage through a year: a step chart with the drain depth as a
 * reference line, and the settings of the year in a table to add, correct and delete them.
 */
export function DrainageLevels({
  drainage,
  year,
  canWrite,
  defaultDate,
}: {
  drainage: Drainage
  year: number
  canWrite: boolean
  /** Default date for a new setting (`YYYY-MM-DD`). */
  defaultDate: string
}) {
  const [editing, setEditing] = useState<DrainageLevel | "new" | null>(null)
  const { atStart, inYear } = getLevelsOfYear(drainage.levels, year)
  // The setting in force now, so the dialog can say what a new setting changes
  const latest = inYear.at(-1) ?? atStart

  return (
    <Card>
      <CardHeader>
        <CardTitle role="heading" aria-level={3}>
          Peil
        </CardTitle>
        <CardDescription className="col-start-1">
          Het ingestelde peil van de drainage in cm onder maaiveld. Een peil geldt tot het volgende.
        </CardDescription>
        {canWrite && (
          <CardAction className={STACKING_CARD_ACTION}>
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus aria-hidden />
              <span>Peil instellen</span>
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {atStart === null && inYear.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Er is voor {year} nog geen peil ingesteld. Stel het peil in dat op de regelput staat;
            het geldt tot het volgende peil.
          </p>
        ) : (
          <>
            <LevelChart drainage={drainage} year={year} atStart={atStart} inYear={inYear} />
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Datum</TableHead>
                  <TableHead className="text-right">Peil (cm-mv)</TableHead>
                  {canWrite && <TableHead className="w-20" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {atStart && (
                  <TableRow className="text-muted-foreground">
                    <TableCell>
                      <span>1 januari {year}</span>{" "}
                      <span className="text-xs">
                        (ingesteld op {formatDrainageDate(atStart.b_drainage_level_date)})
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatDrainageNumber(atStart.b_drainage_level)}
                    </TableCell>
                    {canWrite && <TableCell />}
                  </TableRow>
                )}
                {inYear.map((level) => (
                  <TableRow key={level.b_id_drainage_level}>
                    <TableCell>{formatDrainageDate(level.b_drainage_level_date)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatDrainageNumber(level.b_drainage_level)}
                    </TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className={ROW_ICON_BUTTON}
                            title="Bewerken"
                            aria-label={`Peil van ${formatDrainageDate(level.b_drainage_level_date)} bewerken`}
                            onClick={() => setEditing(level)}
                          >
                            <Pencil className="h-4 w-4" aria-hidden />
                          </Button>
                          <ConfirmDelete
                            intent="level-delete"
                            hidden={{ b_id_drainage_level: level.b_id_drainage_level }}
                            label={`Peil van ${formatDrainageDate(level.b_drainage_level_date)} verwijderen`}
                            title="Peil verwijderen?"
                            description="Het peil wordt definitief verwijderd. Tot het volgende peil geldt dan het vorige."
                          />
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </CardContent>

      <FetcherDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === "new" ? "Peil instellen" : "Peil bewerken"}
        description={
          editing === "new" && latest
            ? `Huidig peil: ${formatDrainageNumber(latest.b_drainage_level)} cm-mv, sinds ${formatDrainageDate(latest.b_drainage_level_date)}.`
            : undefined
        }
        intent={editing === "new" ? "level-add" : "level-update"}
        hidden={
          editing && editing !== "new"
            ? { b_id_drainage_level: editing.b_id_drainage_level }
            : { b_id_drainage: drainage.b_id_drainage }
        }
      >
        <LevelFields
          level={editing && editing !== "new" ? editing : null}
          defaultDate={defaultDate}
          depth={drainage.b_drainage_depth}
          min={toDateValue(drainage.b_drainage_start) || undefined}
          max={toDateValue(drainage.b_drainage_end) || undefined}
        />
      </FetcherDialog>
    </Card>
  )
}

function LevelFields({
  level,
  defaultDate,
  depth,
  min,
  max,
}: {
  level: DrainageLevel | null
  defaultDate: string
  depth: number | null
  /** The period of the drainage (`YYYY-MM-DD`), in which the setting must lie. */
  min?: string
  max?: string
}) {
  const [date, setDate] = useState(level ? toDateValue(level.b_drainage_level_date) : defaultDate)
  return (
    <>
      <input type="hidden" name="b_drainage_level_date" value={date} />
      <DateField
        name="b_drainage_level_date_picker"
        label="Vanaf"
        value={date}
        onChange={setDate}
        min={min}
        max={max}
        required
      />
      <Field>
        <FieldLabel htmlFor="b_drainage_level">
          Peil <span className="text-muted-foreground font-normal">(cm-mv)</span>
        </FieldLabel>
        <Input
          id="b_drainage_level"
          name="b_drainage_level"
          type="number"
          inputMode="decimal"
          min="0"
          max={depth ?? undefined}
          step="any"
          required
          aria-describedby="b_drainage_level-description"
          defaultValue={level ? String(level.b_drainage_level) : ""}
        />
        <FieldDescription id="b_drainage_level-description">
          {depth === null
            ? "0 is maaiveld. Hoe groter het getal, hoe lager het peil."
            : `0 is maaiveld; de drains liggen op ${formatDrainageNumber(depth)} cm-mv.`}
        </FieldDescription>
      </Field>
    </>
  )
}

function LevelChart({
  drainage,
  year,
  atStart,
  inYear,
}: {
  drainage: Drainage
  year: number
  atStart: DrainageLevel | null
  inYear: DrainageLevel[]
}) {
  const { start, end } = yearBounds(year)
  const drainageEnd =
    drainage.b_drainage_end && new Date(drainage.b_drainage_end) < end
      ? new Date(drainage.b_drainage_end)
      : end
  const points = [
    ...(atStart ? [{ time: start.getTime(), level: atStart.b_drainage_level }] : []),
    ...inYear.map((level) => ({
      time: new Date(level.b_drainage_level_date).getTime(),
      level: level.b_drainage_level,
    })),
  ]
  const first = points[0]
  const last = points.at(-1)
  if (last) points.push({ time: drainageEnd.getTime(), level: last.level })
  // From the start of the year, or of a drainage laid during the year, to the first known level
  const drainageStart =
    drainage.b_drainage_start && new Date(drainage.b_drainage_start) > start
      ? new Date(drainage.b_drainage_start)
      : start
  const unknownUntil = first && first.time > drainageStart.getTime() ? first.time : null

  const depth = drainage.b_drainage_depth
  const maxValue = Math.max(depth ?? 0, ...points.map((point) => point.level))
  // Room below the deepest value, so the drain depth label fits under its line
  const axisMax = Math.max(20, Math.ceil((maxValue + 10) / 20) * 20)
  const monthTicks = Array.from({ length: 12 }, (_, month) => new Date(year, month, 1).getTime())
  const summary = points
    .slice(0, -1)
    .map((point) => `${format(point.time, "d MMMM", { locale: nl })}: ${point.level} cm-mv`)
    .join(", ")

  return (
    <figure>
      <ChartContainer config={chartConfig} className="aspect-auto h-48 w-full">
        <LineChart data={points} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            domain={[start.getTime(), end.getTime()]}
            ticks={monthTicks}
            tickFormatter={(value: number) => format(value, "MMM", { locale: nl })}
            tickLine={false}
            axisLine={false}
            fontSize={11}
          />
          <YAxis
            reversed
            domain={[0, axisMax]}
            tickLine={false}
            axisLine={false}
            width={32}
            fontSize={11}
          />
          {unknownUntil !== null && (
            <ReferenceArea
              x1={drainageStart.getTime()}
              x2={unknownUntil}
              fill="var(--color-muted)"
              fillOpacity={0.8}
              label={{
                value: "Peil onbekend",
                position: "insideTop",
                fontSize: 11,
                fill: "var(--color-muted-foreground)",
              }}
            />
          )}
          <ReferenceLine
            y={0}
            stroke="var(--color-muted-foreground)"
            label={{
              value: "Maaiveld (0 cm-mv)",
              position: "insideTopLeft",
              fontSize: 11,
              fill: "var(--color-muted-foreground)",
            }}
          />
          {depth !== null && (
            <ReferenceLine
              y={depth}
              stroke="var(--color-muted-foreground)"
              strokeDasharray="4 4"
              label={{
                value: "Draindiepte",
                // Below the line: a level is never deeper than the drains
                position: "insideTopRight",
                fontSize: 11,
                fill: "var(--color-muted-foreground)",
              }}
            />
          )}
          <Line
            dataKey="level"
            type="stepAfter"
            stroke="var(--color-level)"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ChartContainer>
      <figcaption className="sr-only">
        Peil in {year}:{" "}
        {unknownUntil !== null
          ? `onbekend tot ${format(unknownUntil, "d MMMM", { locale: nl })}, `
          : ""}
        {summary}
      </figcaption>
    </figure>
  )
}
