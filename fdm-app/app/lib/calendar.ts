import type { Timeframe } from "@nmi-agro/fdm-core"
import { TZDate } from "@date-fns/tz"
import { data, type Params } from "react-router"

/** Time zone in which calendar years are interpreted, matching how fdm-core interprets dates. */
const calendarTimeZone = "Europe/Amsterdam"

const yearStart = 2020
const yearEnd = new Date().getFullYear() + 1

export const startMonth = new Date(yearStart, 0)
export const endMonth = new Date(yearEnd, 11)

export function getCalendar(params: Params): string {
  const calendar = params.calendar as string

  return calendar
}

export function isSupportedYear(year: number) {
  return Number.isInteger(year) && year >= yearStart && year <= yearEnd
}

/**
 * Returns the path of the farm dashboard in the given year. The dashboard has no year in its
 * path, so a year other than the current one goes in the `calendar` search parameter; without
 * it, the page would first open in the current year and then switch.
 *
 * @param b_id_farm - ID of the farm.
 * @param calendar - The selected calendar, e.g. `2025`; "all" or nothing means the current year.
 * @returns The path, e.g. `/farm/abc?calendar=2025`.
 */
export function getFarmDashboardPath(b_id_farm: string, calendar?: string): string {
  const path = `/farm/${b_id_farm}`
  if (!calendar || !isSupportedYear(Number(calendar))) return path
  if (calendar === new Date().getFullYear().toString()) return path
  return `${path}?calendar=${calendar}`
}

/**
 * Returns the timeframe spanning the calendar years `startYear` up to and including `endYear`,
 * from 1 January 00:00 to 31 December 23:59:59.999 in Europe/Amsterdam.
 */
function getCalendarYearsTimeframe(startYear: number, endYear: number): Timeframe {
  return {
    start: new Date(new TZDate(startYear, 0, 1, calendarTimeZone).getTime()),
    end: new Date(new TZDate(endYear + 1, 0, 1, calendarTimeZone).getTime() - 1),
  }
}

/**
 * Adjusts an end date on 1 January (Europe/Amsterdam) to the end of 31 December of the previous
 * year, the same way fdm-core returns `b_end` and `m_end`. Any other date is returned unchanged.
 *
 * Mirrors `adjustEndDateAtYearStart` of fdm-core, so it can be used in client components.
 */
export function adjustEndDateAtYearStart(end: Date): Date {
  const zoned = new TZDate(end.getTime(), calendarTimeZone)
  if (zoned.getMonth() !== 0 || zoned.getDate() !== 1) {
    return end
  }
  return new Date(new TZDate(zoned.getFullYear(), 0, 1, calendarTimeZone).getTime() - 1)
}

/**
 * Returns the timeframe of the calendar year in the route params (Europe/Amsterdam), or of all
 * supported years when the calendar is not a year (e.g. `all`).
 *
 * @throws A `data` response with status 404 when the calendar is a year outside the supported
 *   range, such as one typed into the URL by hand, so the page shows "page unavailable" instead
 *   of an unexpected error.
 */
export function getTimeframe(params: Params): Timeframe {
  const calendar = getCalendar(params)

  let timeframe = getCalendarYearsTimeframe(yearStart, yearEnd)

  // Check if calendar is year and create a timeframe
  if (calendar) {
    // Try to coerce to year
    const year = Number(calendar)
    if (!Number.isNaN(year)) {
      // Check if year is supported
      if (!isSupportedYear(year)) {
        throw data(`Unsupported year: ${calendar}`, { status: 404 })
      }
      // Set start and end date
      timeframe = getCalendarYearsTimeframe(year, year)
    }
  }

  return timeframe
}

/**
 * Builds a `Timeframe` spanning multiple whole calendar years (inclusive), clamped to the app's
 * supported range (`yearStart`..`yearEnd`, the same bounds `getCalendarSelection` offers), in
 * Europe/Amsterdam. Used
 * by views that need more than one year of data at once (e.g. the farm timeline, which lets users
 * scroll across years rather than viewing one at a time).
 */
export function getTimeframeForYears(startYear: number, endYear: number): Timeframe {
  const clampedStart = Math.min(Math.max(startYear, yearStart), yearEnd)
  const clampedEnd = Math.min(Math.max(endYear, yearStart), yearEnd)

  return getCalendarYearsTimeframe(clampedStart, clampedEnd)
}

/**
 * Returns a context-aware default date based on the active cultivation calendar year.
 *
 * - If the calendar year matches the current real-world year, returns today's date.
 * - Otherwise, returns a fixed date (defaultMonth/defaultDay) within the calendar year.
 *
 * @param calendar - Active calendar year as a string (e.g. "2023"), or undefined.
 * @param defaultMonth - 1-indexed month for the fallback date (e.g. 3 for March).
 * @param defaultDay - Day of the month for the fallback date (e.g. 1 for the 1st).
 */
export function getContextualDate(
  calendar: string | undefined,
  defaultMonth: number,
  defaultDay: number,
): Date {
  const currentYear = new Date().getFullYear()
  const parsedYear = calendar ? Number(calendar) : currentYear
  const calendarYear = Number.isInteger(parsedYear) ? parsedYear : currentYear

  if (calendarYear === currentYear) {
    return new Date()
  }

  return new Date(calendarYear, defaultMonth - 1, defaultDay)
}

/**
 * Returns the month a date picker shows when its field has no date yet: the current month,
 * moved into the given calendar year.
 *
 * Opening on the current month keeps the picker close to the dates people usually enter, also
 * for an earlier year, instead of on January where they have to page forward month by month.
 *
 * @param calendarYear - The active calendar year.
 * @param today - The current moment. Defaults to now.
 * @returns The first day of that month, at local midnight.
 */
export function getDefaultPickerMonth(calendarYear: number, today: Date = new Date()): Date {
  return new Date(calendarYear, today.getMonth(), 1)
}

export function getCalendarSelection(): string[] {
  // Create array of years from 2020 to next year
  const years = []
  for (let i = yearStart; i <= yearEnd; i++) {
    years.push(i.toString())
  }

  // Reverse the array
  years.reverse()

  return years
}
