import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { CalendarDays } from "lucide-react"
import { NavLink } from "react-router"
import { GrazingDayCell } from "~/components/blocks/grazing/calendar-grid"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { shiftDay } from "~/lib/grazing-map"
import { GRAZING_SEASON_LABEL, isInGrazingSeason } from "~/lib/grazing-status"

/** Days before and after the shown day in the grazing window. */
export const GRAZING_WINDOW_DAYS_BACK = 6
export const GRAZING_WINDOW_DAYS_AHEAD = 7

/**
 * The grazing of the last 7 days and the coming 7 days: per field with a use in that window a
 * strip of days in the colours of the calendar, and the planned grazing of the coming week.
 */
export function GrazingWindow({
  centerDay,
  fields,
  calendarHref,
}: {
  centerDay: string | undefined
  fields: Array<{
    b_id: string
    b_name: string
    cells: Array<Parameters<typeof GrazingDayCell>[0]["cell"]>
  }>
  calendarHref: string
}) {
  const DAYS_BACK = GRAZING_WINDOW_DAYS_BACK
  const days = centerDay
    ? Array.from({ length: GRAZING_WINDOW_DAYS_BACK + GRAZING_WINDOW_DAYS_AHEAD + 1 }, (_, i) =>
        shiftDay(centerDay, i - DAYS_BACK),
      )
    : []
  const rows = fields
    .map((field) => {
      const cellByDay = new Map(field.cells.map((cell) => [cell.dateStart, cell]))
      return { field, cells: days.map((day) => cellByDay.get(day)) }
    })
    .filter((row) => row.cells.some((cell) => cell && cell.type !== "empty"))
  // The calendar only has the days of the grazing season
  const outsideSeason = days.length > 0 && days.every((day) => !isInGrazingSeason(day))

  // Planned grazing in the coming week, once per grazing
  const upcoming = new Map<
    string,
    { herd: string; field: string; start: string; end: string | null }
  >()
  for (const row of rows) {
    row.cells.forEach((cell, i) => {
      if (!cell || i <= DAYS_BACK) return
      for (const g of cell.grazingEntries ?? []) {
        // A grazing that already runs is not planned, also on its days after today
        if (!g.isPlanned) continue
        upcoming.set(g.l_id_grazing, {
          herd: g.l_herd_name,
          field: row.field.b_name,
          start: g.l_grazing_start,
          end: g.l_grazing_end,
        })
      }
    })
  }
  const formatShort = (day: string) =>
    format(new Date(`${day}T12:00:00`), "EEE d MMM", { locale: nl })

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <CardTitle className="text-lg">Beweiding</CardTitle>
          <CardDescription className="text-xs">
            De afgelopen week en de komende week, in de kleuren van de beweidingskalender.
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5 text-xs"
          nativeButton={false}
          render={<NavLink to={calendarHref} />}
        >
          <CalendarDays className="h-3.5 w-3.5" />
          Beweidingskalender
        </Button>
      </CardHeader>
      {/* On a wide screen the planned grazing sits next to the day strips */}
      <CardContent className="space-y-4 xl:grid xl:grid-cols-[auto_minmax(0,1fr)] xl:items-start xl:gap-8 xl:space-y-0">
        {rows.length === 0 ? (
          <p className="text-muted-foreground max-w-prose text-sm">
            {outsideSeason
              ? `Deze twee weken vallen buiten het weideseizoen van de beweidingskalender (${GRAZING_SEASON_LABEL}). Beweiding op deze dagen telt wel mee en staat op de tab Beweiding van het perceel.`
              : "Geen beweiding of maaisnede in deze twee weken."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            {/* Sized to its columns, so the field names stay next to the day strip */}
            <table className="border-collapse text-xs">
              <thead>
                <tr className="text-muted-foreground">
                  <th className="w-48 p-1.5 text-left font-medium">Perceel</th>
                  {days.map((day, i) => (
                    <th
                      key={day}
                      className={cn(
                        "w-7 p-0.5 text-center font-normal",
                        i === DAYS_BACK && "bg-primary/20 text-foreground font-semibold",
                      )}
                    >
                      <span className="block">
                        {format(new Date(`${day}T12:00:00`), "EEEEEE", { locale: nl })}
                      </span>
                      <span className="block tabular-nums">{Number(day.slice(8))}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ field, cells }) => (
                  <tr key={field.b_id} className="border-t">
                    <td className="p-1.5 font-medium">
                      <div className="w-44 truncate" title={field.b_name}>
                        {field.b_name}
                      </div>
                    </td>
                    {cells.map((cell, i) => (
                      <td key={days[i]} className={cn("p-0.5", i === DAYS_BACK && "bg-primary/10")}>
                        {cell ? <GrazingDayCell cell={cell} /> : <div className="h-7" />}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Its own column next to the day strip on a wide screen */}
        <div className="space-y-1.5 xl:border-l xl:pl-8">
          <h3 className="text-sm font-medium">Gepland deze week</h3>
          {upcoming.size === 0 ? (
            <p className="text-muted-foreground text-xs">Geen geplande beweiding.</p>
          ) : (
            <ul className="space-y-1 text-xs">
              {[...upcoming.values()]
                .sort((a, b) => a.start.localeCompare(b.start))
                .map((g) => (
                  <li key={`${g.herd}-${g.field}-${g.start}`} className="flex flex-wrap gap-x-2">
                    <span className="tabular-nums">
                      {g.end && g.end !== g.start
                        ? `${formatShort(g.start)} – ${formatShort(g.end)}`
                        : formatShort(g.start)}
                    </span>
                    <span className="font-medium">{g.herd}</span>
                    <span className="text-muted-foreground">op {g.field}</span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
