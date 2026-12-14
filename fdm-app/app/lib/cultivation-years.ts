import { TZDate } from "@date-fns/tz"
import { isSupportedYear } from "~/lib/calendar"

/** At most this many years, up to and including the calendar year, are offered to fill in. */
export const MAX_YEARS_TO_FILL = 5

/**
 * The years after the last year in which a cultivation of the farm started, up to and including
 * the calendar year: the years for which an imported farm may have no crops yet. At most
 * {@link MAX_YEARS_TO_FILL} years, and only supported calendar years.
 *
 * @param cultivationStarts - Start dates of all cultivations of the farm.
 * @param calendar - The calendar year the user works in.
 * @returns The years in ascending order; none when the farm has no cultivations.
 */
export function getYearsAfterLastCultivation(
  cultivationStarts: Date[],
  calendar: number,
): number[] {
  if (cultivationStarts.length === 0) return []
  const lastStartYear = Math.max(
    ...cultivationStarts.map((start) => new TZDate(start, "Europe/Amsterdam").getFullYear()),
  )
  return getYearsToFill(lastStartYear + 1, calendar)
}

/**
 * The years from `first` up to and including the calendar year, at most
 * {@link MAX_YEARS_TO_FILL} and only supported calendar years.
 *
 * @param first - The first year to fill in, such as the year after the last imported cultivation.
 * @param calendar - The calendar year the user works in.
 * @returns The years in ascending order; none when `first` comes after the calendar year.
 */
export function getYearsToFill(first: number, calendar: number): number[] {
  const years: number[] = []
  for (let year = Math.max(first, calendar - MAX_YEARS_TO_FILL + 1); year <= calendar; year++) {
    if (isSupportedYear(year)) years.push(year)
  }
  return years
}
