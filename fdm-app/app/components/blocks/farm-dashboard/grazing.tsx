import { cn } from "cn"
import { CalendarDays } from "lucide-react"
import { NavLink } from "react-router"
import type { GrazingDayCell } from "~/components/blocks/grazing/calendar-grid"
import { GrazingWindow } from "~/components/blocks/grazing/grazing-window"
import { buttonVariants } from "~/components/ui/button"
import {
  getWeidemelkStatus,
  WEIDEMELK_TARGET_DAYS,
  type WeidemelkStatus,
} from "~/lib/farm-attention"

/** Bar colour (grazed; planned at lower opacity) and label per Weidemelk status. */
const WEIDEMELK_STATUS: Record<WeidemelkStatus, { done: string; planned: string; label: string }> =
  {
    reached: { done: "bg-green-600", planned: "bg-green-600/35", label: "Gehaald" },
    "on-track": { done: "bg-green-600", planned: "bg-green-600/35", label: "Op schema" },
    "at-risk": { done: "bg-orange-500", planned: "bg-orange-500/35", label: "Risico" },
    "out-of-reach": {
      done: "bg-red-600",
      planned: "bg-red-600/35",
      label: "Niet meer haalbaar",
    },
  }

type WindowCell = Parameters<typeof GrazingDayCell>[0]["cell"]

/**
 * "Weidegang" on the farm dashboard, for a farm with herds: progress towards Weidemelk with the
 * planned days, the grazing days and hours, and in the grazing season of the current year the
 * past and coming week per field. Otherwise the key figures only.
 */
export function FarmGrazing({
  b_id_farm,
  calendar,
  canWrite,
  grazing,
}: {
  b_id_farm: string
  calendar: string
  canWrite: boolean
  grazing: {
    summary: {
      weidedagen: number
      weidedagenPlanned: number
      averageHours: number
      weidemelkDays: number
      weidemelkPlannedDays: number
    }
    remainingSeasonDays: number
    showWindow: boolean
    todayKey: string
    windowFields: Array<{ b_id: string; b_name: string; cells: WindowCell[] }>
  }
}) {
  const { summary } = grazing
  const yearPath = `/farm/${b_id_farm}/${calendar}`
  const done = Math.min(summary.weidemelkDays, WEIDEMELK_TARGET_DAYS)
  const planned = Math.min(summary.weidemelkPlannedDays, WEIDEMELK_TARGET_DAYS - done)
  const stillNeeded = Math.max(0, WEIDEMELK_TARGET_DAYS - summary.weidemelkDays)
  const percent = (days: number) => `${(days / WEIDEMELK_TARGET_DAYS) * 100}%`
  // Nothing grazed or planned yet: one line instead of a row of zeros. A planned day counts even
  // when it is too short for Weidemelk.
  const isEmpty =
    summary.weidedagen === 0 &&
    summary.weidedagenPlanned === 0 &&
    summary.weidemelkDays === 0 &&
    summary.weidemelkPlannedDays === 0

  return (
    <section aria-labelledby="grazing-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="grazing-title" className="text-lg font-semibold tracking-tight">
          Weidegang
        </h2>
        <div className="flex flex-wrap gap-2">
          {/* Today's grazing is in the current year, so only from the current year's page */}
          {canWrite && grazing.showWindow && (
            <NavLink
              to={`${yearPath}/atlas/grazing`}
              className={buttonVariants({ variant: "default", size: "sm" })}
            >
              Beweiding vandaag
            </NavLink>
          )}
          <NavLink
            to={`${yearPath}/livestock/grazing/insights`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <CalendarDays className="size-3.5" aria-hidden="true" />
            <span>Bekijk weidegang</span>
          </NavLink>
        </div>
      </div>

      {isEmpty ? (
        <p className="text-muted-foreground rounded-xl border px-4 py-3 text-sm">
          {`Nog geen weidegang vastgelegd of gepland in ${calendar}.`}
        </p>
      ) : (
        <GrazingFigures
          summary={summary}
          done={done}
          planned={planned}
          stillNeeded={stillNeeded}
          percent={percent}
          status={getWeidemelkStatus({
            qualifyingDays: summary.weidemelkDays,
            plannedDays: summary.weidemelkPlannedDays,
            remainingSeasonDays: grazing.remainingSeasonDays,
          })}
        />
      )}

      {grazing.showWindow && (
        <GrazingWindow
          centerDay={grazing.todayKey}
          fields={grazing.windowFields}
          calendarHref={`${yearPath}/livestock/grazing`}
        />
      )}
    </section>
  )
}

/** The Weidemelk progress, the grazing days and the hours per grazing day. */
function GrazingFigures({
  summary,
  done,
  planned,
  stillNeeded,
  percent,
  status,
}: {
  status: WeidemelkStatus
  summary: {
    weidedagen: number
    averageHours: number
    weidemelkDays: number
    weidemelkPlannedDays: number
  }
  done: number
  planned: number
  stillNeeded: number
  percent: (days: number) => string
}) {
  return (
    <div className="bg-border grid gap-px overflow-hidden rounded-xl border sm:grid-cols-[2fr_1fr_1fr]">
      <div className="bg-background space-y-2 p-4">
        <p className="text-muted-foreground text-xs font-medium">
          {`Weidemelk (${WEIDEMELK_TARGET_DAYS} dagen × 6 uur)`}
        </p>
        <p>
          <span className="text-2xl font-semibold tabular-nums">{summary.weidemelkDays}</span>
          <span className="text-muted-foreground text-sm">{` / ${WEIDEMELK_TARGET_DAYS} dagen`}</span>
        </p>
        <div
          role="img"
          aria-label={`${summary.weidemelkDays} van ${WEIDEMELK_TARGET_DAYS} dagen gehaald, ${summary.weidemelkPlannedDays} gepland: ${WEIDEMELK_STATUS[status].label.toLowerCase()}`}
          className="bg-muted flex h-2 overflow-hidden rounded-full"
        >
          <div
            className={cn("h-full", WEIDEMELK_STATUS[status].done)}
            style={{ width: percent(done) }}
          />
          <div
            className={cn("h-full", WEIDEMELK_STATUS[status].planned)}
            style={{ width: percent(planned) }}
          />
        </div>
        <p className="text-muted-foreground text-xs">
          <span key={status} className="text-foreground font-medium">
            {WEIDEMELK_STATUS[status].label}
          </span>
          {stillNeeded > 0 && (
            <span>{` · ${summary.weidemelkPlannedDays} dagen gepland, nog ${stillNeeded} nodig`}</span>
          )}
        </p>
      </div>
      <div className="bg-background space-y-1 p-4">
        <p className="text-muted-foreground text-xs font-medium">Weidedagen</p>
        <p className="text-2xl font-semibold tabular-nums">
          {summary.weidedagen.toLocaleString("nl-NL")}
        </p>
      </div>
      <div className="bg-background space-y-1 p-4">
        <p className="text-muted-foreground text-xs font-medium">Gemiddeld per weidedag</p>
        <p>
          <span className="text-2xl font-semibold tabular-nums">
            {summary.averageHours.toLocaleString("nl-NL")}
          </span>
          <span className="text-muted-foreground ml-1 text-sm">uur</span>
        </p>
      </div>
    </div>
  )
}
