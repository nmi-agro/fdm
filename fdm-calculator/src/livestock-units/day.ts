/**
 * Calendar-day helpers for the livestock-unit calculations. Days are `YYYY-MM-DD` keys, so the
 * calculations give the same result on a server and in a browser in any time zone.
 */

import { tz } from "@date-fns/tz"
import {
  addDays as addDaysToDate,
  addMonths as addMonthsToDate,
  differenceInCalendarDays,
  format,
  parseISO,
} from "date-fns"

/** Day keys are calendar days without a time zone; date-fns reads and writes them in UTC. */
const UTC = { in: tz("UTC") }

/** The calendar day (`YYYY-MM-DD`) of a moment in a time zone. */
export function toDayKey(date: Date, timeZone: string): string {
  return format(date, "yyyy-MM-dd", { in: tz(timeZone) })
}

/** The number of days from `from` to `to` (negative when `to` comes first). */
export function daysBetween(from: string, to: string): number {
  return differenceInCalendarDays(parseISO(to, UTC), parseISO(from, UTC), UTC)
}

/** The day `days` days after `day`. */
export function addDays(day: string, days: number): string {
  return format(addDaysToDate(parseISO(day, UTC), days, UTC), "yyyy-MM-dd", UTC)
}

/**
 * The day `months` calendar months after `day`. When that month is shorter, the last day of the
 * month (31 January plus one month is 28 or 29 February).
 */
export function addMonths(day: string, months: number): string {
  return format(addMonthsToDate(parseISO(day, UTC), months, UTC), "yyyy-MM-dd", UTC)
}
