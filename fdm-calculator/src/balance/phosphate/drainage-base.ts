import {
  type Drainage,
  adjustEndDateAtYearStart,
  hasLevelControl,
  startOfDayInFdmTimeZone,
  toFdmDateString,
} from "@nmi-agro/fdm-core"
import Decimal from "decimal.js"

/** The timeframe of the balance, with both bounds (fdm-core's `Timeframe` has nullable bounds). */
type Timeframe = { start: Date; end: Date }

/**
 * The drains of a field for the phosphate leaching (PLEASE, Schoumans et al. 2013): the deep
 * drainage base, in place of the ditches at GLG. Trenches at GHG drain the wet periods.
 */
export type DrainageBase = {
  /**
   * Level of the drains (cm below surface): the drain depth, or for controlled drainage the
   * time-weighted outlet level. `null` when no level is known: PLEASE then takes the ditches at
   * GLG as the deep drainage base.
   */
  b_drain_depth: Decimal | null
  /** Type of the drainage used, or `null` when no drainage is recorded in the timeframe. */
  b_drain_type: Drainage["b_drain_type"] | null
}

/**
 * Level of the drains of a field in a timeframe, for the phosphate leaching.
 *
 * - Of the drainages present in the timeframe, the one installed most recently counts.
 * - `none`, or no drainage recorded: no level.
 * - Controlled drainage (`hasLevelControl`) with level settings: the outlet levels, weighted by the
 *   time each applies within the timeframe and the period of the drainage.
 * - Otherwise: the drain depth, when recorded.
 *
 * Drain spacing, envelope and layout are not used: PLEASE has no term for them.
 *
 * @param drainages - Drainages of the field; those outside the timeframe are ignored.
 * @param timeframe - The timeframe of the balance.
 * @returns The level (cm below surface) and the type of the drainage used.
 */
export function getDrainageBase(
  drainages: Drainage[] | undefined,
  timeframe: Timeframe,
): DrainageBase {
  const drainage = (drainages ?? [])
    .filter((d) => isInTimeframe(d, timeframe))
    .sort((a, b) => (b.b_drain_start?.getTime() ?? 0) - (a.b_drain_start?.getTime() ?? 0))[0]
  if (!drainage) return { b_drain_depth: null, b_drain_type: null }
  if (drainage.b_drain_type === "none") return { b_drain_depth: null, b_drain_type: "none" }
  if (hasLevelControl(drainage.b_drain_type) && drainage.levels.length > 0) {
    const level = getTimeWeightedLevel(drainage, timeframe)
    if (level !== null) return { b_drain_depth: level, b_drain_type: drainage.b_drain_type }
  }
  return {
    b_drain_depth: drainage.b_drain_depth != null ? new Decimal(drainage.b_drain_depth) : null,
    b_drain_type: drainage.b_drain_type,
  }
}

/** Start (ms) of the calendar day of a date in Europe/Amsterdam, `offset` days later. */
function startOfDay(date: Date, offset = 0): number {
  const [year, month, day] = toFdmDateString(date).split("-").map(Number)
  return startOfDayInFdmTimeZone(year, month, day + offset).getTime()
}

/**
 * The period of a drainage in milliseconds, from the start of its first day to the start of the
 * day after its last day. Both are calendar days in Europe/Amsterdam and `b_drain_end` is
 * inclusive, as fdm-core records them; an end on 1 January means the drainage ended with the
 * previous year (`adjustEndDateAtYearStart`).
 */
function drainagePeriod(drainage: Drainage): { from: number; to: number } {
  return {
    from: drainage.b_drain_start ? startOfDay(drainage.b_drain_start) : Number.NEGATIVE_INFINITY,
    to: drainage.b_drain_end
      ? startOfDay(adjustEndDateAtYearStart(drainage.b_drain_end), 1)
      : Number.POSITIVE_INFINITY,
  }
}

/** Whether a drainage exists during part of the timeframe. */
function isInTimeframe(drainage: Drainage, { start, end }: Timeframe): boolean {
  const { from, to } = drainagePeriod(drainage)
  return from <= end.getTime() && to > start.getTime()
}

/**
 * Mean outlet level (cm below surface) of controlled drainage over the part of the timeframe in
 * which the drainage exists and a level setting applies, weighted by time. A setting applies from
 * the start of its day until the next setting (levels are oldest first), and the last day of the
 * drainage counts in full. `null` when no setting applies.
 */
function getTimeWeightedLevel(drainage: Drainage, { start, end }: Timeframe): Decimal | null {
  const period = drainagePeriod(drainage)
  const from = Math.max(start.getTime(), period.from)
  const to = Math.min(end.getTime(), period.to)
  let sum = new Decimal(0)
  let duration = new Decimal(0)
  drainage.levels.forEach((level, i) => {
    const following = drainage.levels[i + 1]
    const next = following ? startOfDay(following.b_drain_level_date) : to
    const a = Math.max(from, startOfDay(level.b_drain_level_date))
    const b = Math.min(to, next)
    if (b > a) {
      sum = sum.add(new Decimal(level.b_drain_level).times(b - a))
      duration = duration.add(b - a)
    }
  })
  return duration.gt(0) ? sum.dividedBy(duration) : null
}
