import { type Drainage, hasLevelControl } from "@nmi-agro/fdm-core"
import Decimal from "decimal.js"

/** The timeframe of the balance, with both bounds (fdm-core's `Timeframe` has nullable bounds). */
type Timeframe = { start: Date; end: Date }

/**
 * The fast drainage system of a field for the phosphate leaching (PLEASE, Schoumans et al. 2013):
 * the drains or trenches that discharge the shallow groundwater, next to the ditches at GLG.
 */
export type DrainageBase = {
  /**
   * Level of the fast drainage system (cm below surface): the drain depth, or for controlled
   * drainage the time-weighted outlet level. `null` when no level is known: PLEASE then assumes
   * trenches at GHG.
   */
  b_drain_depth: Decimal | null
  /** Type of the drainage used, or `null` when no drainage is recorded in the timeframe. */
  b_drain_type: Drainage["b_drain_type"] | null
}

/**
 * Level of the fast drainage system of a field in a timeframe, for the phosphate leaching.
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

/** Whether a drainage exists during part of the timeframe (`b_drain_end` is inclusive). */
function isInTimeframe(drainage: Drainage, { start, end }: Timeframe): boolean {
  return (
    (!drainage.b_drain_start || drainage.b_drain_start <= end) &&
    (!drainage.b_drain_end || drainage.b_drain_end >= start)
  )
}

/**
 * Mean outlet level (cm below surface) of controlled drainage over the part of the timeframe in
 * which the drainage exists and a level setting applies, weighted by time. A setting applies from
 * its date until the next setting (levels are oldest first). `null` when no setting applies.
 */
function getTimeWeightedLevel(drainage: Drainage, { start, end }: Timeframe): Decimal | null {
  const from = Math.max(start.getTime(), drainage.b_drain_start?.getTime() ?? start.getTime())
  const to = Math.min(end.getTime(), drainage.b_drain_end?.getTime() ?? end.getTime())
  let sum = new Decimal(0)
  let duration = new Decimal(0)
  drainage.levels.forEach((level, i) => {
    const next = drainage.levels[i + 1]?.b_drain_level_date.getTime() ?? to
    const a = Math.max(from, level.b_drain_level_date.getTime())
    const b = Math.min(to, next)
    if (b > a) {
      sum = sum.add(new Decimal(level.b_drain_level).times(b - a))
      duration = duration.add(b - a)
    }
  })
  return duration.gt(0) ? sum.dividedBy(duration) : null
}
