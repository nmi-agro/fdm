/**
 * Calendar-day helpers for the livestock-unit calculations. Days are `YYYY-MM-DD` keys, so the
 * calculations give the same result on a server and in a browser in any time zone.
 */

const MS_PER_DAY = 86_400_000

// The calendar day of a moment in a time zone is shared with the balances
export { toDayKey } from "../shared/day"

function parseDayKey(day: string): [number, number, number] {
  const [y, m, d] = day.split("-").map(Number)
  return [y, m, d]
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

/** The number of days from `from` to `to` (negative when `to` comes first). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parseDayKey(from)
  const [ty, tm, td] = parseDayKey(to)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / MS_PER_DAY)
}

/** The day `days` days after `day`. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = parseDayKey(day)
  return fromUtc(Date.UTC(y, m - 1, d) + days * MS_PER_DAY)
}

/**
 * The day `months` calendar months after `day`. When that month is shorter, the last day of the
 * month (31 January plus one month is 28 or 29 February).
 */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = parseDayKey(day)
  const target = Date.UTC(y, m - 1 + months, 1)
  const targetDate = new Date(target)
  const lastDay = new Date(
    Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth() + 1, 0),
  ).getUTCDate()
  return fromUtc(target + (Math.min(d, lastDay) - 1) * MS_PER_DAY)
}
