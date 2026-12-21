import { type PointerEvent, useState } from "react"
import type { MineralizationBlockData } from "~/lib/farm-dashboard-blocks.server"
import { CROPROTATION_LABELS } from "~/lib/measure-labels"

/**
 * Line colours by rank of area: three hues that stay apart for colour-blind readers, and grey for
 * the remaining crops together.
 */
const SERIES_COLORS = ["#257de0", "#f47230", "#00b894"]
const OTHER_COLOR = "#8a8f98"

const WIDTH = 300
const HEIGHT = 80
/** Room above and below the lines, so the 2px strokes are not cut off. */
const PAD = 4

const dayMonth = new Intl.DateTimeFormat("nl-NL", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
})
const formatDay = (date: string) => dayMonth.format(new Date(`${date}T00:00:00Z`))
const formatKg = (value: number | null) =>
  value === null ? "–" : Math.round(value).toLocaleString("nl-NL")

type Crop = MineralizationBlockData["crops"][number]

function cropLabel(crop: Crop) {
  return crop.key === "other" ? "Overige gewassen" : (CROPROTATION_LABELS[crop.key] ?? crop.key)
}

function cropColor(crops: Crop[], index: number) {
  return crops[index].key === "other" ? OTHER_COLOR : (SERIES_COLORS[index] ?? OTHER_COLOR)
}

/**
 * The available nitrogen over the year per crop group, with today marked, and a table per crop:
 * available N on the date shown, uptake and leaching. Pointing at the chart, or the arrow keys on its
 * hidden date slider, move the date of the first column; otherwise it is today, or the last day of
 * the calculation.
 */
export function MineralizationCurve({
  dates,
  crops,
  today,
}: Pick<MineralizationBlockData, "dates" | "crops" | "today">) {
  const [active, setActive] = useState<number | null>(null)
  if (dates.length < 2 || crops.length === 0) return null

  const values = crops.flatMap((crop) =>
    crop.available.filter((value): value is number => value !== null),
  )
  const max = Math.max(...values, 0)
  const min = Math.min(...values, 0)
  const range = max - min || 1
  // By date, as today lies between two weekly dates
  const time = dates.map((date) => Date.parse(`${date}T00:00:00Z`))
  const span = time[time.length - 1] - time[0] || 1
  const x = (index: number) => ((time[index] - time[0]) / span) * WIDTH
  const y = (value: number) => PAD + ((max - value) / range) * (HEIGHT - 2 * PAD)
  const pathOf = (crop: Crop) => {
    let path = ""
    let pen = false
    crop.available.forEach((value, index) => {
      if (value === null) {
        pen = false
        return
      }
      path += `${pen ? "L" : "M"}${x(index)},${y(value)} `
      pen = true
    })
    return path
  }

  // Today is one of the dates while the calculation reaches it; otherwise the last date before it
  const todayIndex = today
    ? dates.reduce((found, date, index) => (date <= today ? index : found), -1)
    : -1
  // A chosen date only while it still exists: a reload can bring fewer dates
  const shown =
    active !== null && active < dates.length
      ? active
      : todayIndex >= 0
        ? todayIndex
        : dates.length - 1
  const shownLabel = dates[shown] === today ? "Vandaag" : formatDay(dates[shown])

  // The date nearest to the pointer
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const at = time[0] + ((event.clientX - box.left) / box.width) * span
    setActive(
      time.reduce(
        (nearest, t, index) => (Math.abs(t - at) < Math.abs(time[nearest] - at) ? index : nearest),
        0,
      ),
    )
  }

  return (
    <div className="space-y-3">
      {/* The ring shows on the chart while the hidden date slider has keyboard focus */}
      <div className="has-[input:focus-visible]:ring-ring/50 space-y-1 rounded-sm has-[input:focus-visible]:ring-2">
        <label className="sr-only">
          <span>Datum</span>
          <input
            type="range"
            min={0}
            max={dates.length - 1}
            step={1}
            value={shown}
            aria-valuetext={shownLabel}
            onChange={(event) => setActive(Number(event.target.value))}
            onBlur={() => setActive(null)}
          />
        </label>
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="h-20 w-full touch-pan-y overflow-visible"
          // The values are in the table below; the chart is a visual aid
          aria-hidden="true"
          onPointerMove={onPointerMove}
          onPointerLeave={() => setActive(null)}
        >
          {min < 0 && max > 0 ? (
            <line
              x1={0}
              x2={WIDTH}
              y1={y(0)}
              y2={y(0)}
              stroke="var(--color-muted-foreground)"
              strokeOpacity={0.4}
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          <line
            x1={x(shown)}
            x2={x(shown)}
            y1={0}
            y2={HEIGHT}
            stroke={active === null ? "var(--color-muted-foreground)" : "var(--color-foreground)"}
            strokeOpacity={active === null ? 0.5 : 0.35}
            vectorEffect="non-scaling-stroke"
          />
          {/* The largest crop last, so it lies on top */}
          {crops
            .map((crop, index) => ({ crop, index }))
            .reverse()
            .map(({ crop, index }) => (
              <path
                key={crop.key}
                d={pathOf(crop)}
                fill="none"
                stroke={cropColor(crops, index)}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
        </svg>
        <p className="text-muted-foreground flex justify-between text-xs" aria-hidden="true">
          <span>{formatDay(dates[0])}</span>
          <span>{formatDay(dates[dates.length - 1])}</span>
        </p>
      </div>
      <table className="w-full text-sm">
        <caption className="sr-only">Stikstof per gewas, in kg N/ha</caption>
        <thead>
          <tr className="text-muted-foreground text-xs">
            <th scope="col" className="pb-1 text-left font-normal">
              <span className="sr-only">Gewas</span>
            </th>
            <th scope="col" className="pb-1 text-right font-normal">
              <span key={shownLabel}>{shownLabel}</span>
            </th>
            <th scope="col" className="pb-1 text-right font-normal">
              Opname
            </th>
            <th scope="col" className="pb-1 text-right font-normal">
              Uitspoeling
            </th>
          </tr>
        </thead>
        <tbody>
          {crops.map((crop, index) => (
            <tr key={crop.key}>
              <th scope="row" className="py-0.5 pr-2 text-left font-normal">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: cropColor(crops, index) }}
                  />
                  <span className="truncate">{cropLabel(crop)}</span>
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {crop.fields}
                  </span>
                </span>
              </th>
              <td className="py-0.5 text-right font-medium tabular-nums">
                {formatKg(crop.available[shown] ?? null)}
              </td>
              <td className="py-0.5 text-right tabular-nums">{formatKg(crop.uptake)}</td>
              <td className="py-0.5 text-right tabular-nums">{formatKg(crop.leaching)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
