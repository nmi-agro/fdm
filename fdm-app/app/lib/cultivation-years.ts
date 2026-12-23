import type { Cultivation } from "@nmi-agro/fdm-core"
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
 * The years from `first` up to and including the calendar year, at most `max` and only supported
 * calendar years.
 *
 * @param first - The first year to fill in, such as the year after the last imported cultivation.
 * @param calendar - The calendar year the user works in.
 * @param max - Optional. The most years, counted back from the calendar year; by default
 *   {@link MAX_YEARS_TO_FILL}. `Infinity` keeps every supported year from `first`.
 * @returns The years in ascending order; none when `first` comes after the calendar year.
 */
export function getYearsToFill(
  first: number,
  calendar: number,
  max: number = MAX_YEARS_TO_FILL,
): number[] {
  const years: number[] = []
  for (let year = Math.max(first, calendar - max + 1); year <= calendar; year++) {
    if (isSupportedYear(year)) years.push(year)
  }
  return years
}

/** The calendar year (in the Netherlands) of a date. */
export function yearInNetherlands(date: Date | string) {
  return new TZDate(new Date(date), "Europe/Amsterdam").getFullYear()
}

/**
 * The first calendar year in which a cultivation can be the main cultivation: the year it starts
 * in, or the next year when it starts after 15 July. The main cultivation of a year is the one
 * present longest from 15 May to 15 July (see `getMainCultivation`), so a crop sown in the autumn,
 * such as winter wheat, is the main cultivation of the year after it was sown.
 *
 * @param b_lu_start - The start date of the cultivation.
 * @returns The year, in the Netherlands.
 */
export function getMainCultivationYear(b_lu_start: Date | string) {
  const start = new TZDate(new Date(b_lu_start), "Europe/Amsterdam")
  const month = start.getMonth()
  const afterWindow = month > 6 || (month === 6 && start.getDate() > 15)
  return start.getFullYear() + (afterWindow ? 1 : 0)
}

/**
 * The cultivation of a field that a suggestion of `b_lu_catalogue` for `year` continues, if any:
 * a cultivation of the same crop without a default end date (`b_lu_harvestable` not `once`, such
 * as grassland) that ended in the year before or in the year itself, after which no other
 * cultivation of the field started. Of several, the one that ended last.
 *
 * @param cultivations - The cultivations of the field in the year and the year before.
 * @param b_lu_catalogue - The catalogue code of the suggestion.
 * @param year - The calendar year of the suggestion.
 * @returns The cultivation to continue, or `undefined` when the suggestion is a new cultivation.
 */
export function findCultivationToContinue<
  C extends Pick<
    Cultivation,
    "b_lu" | "b_lu_catalogue" | "b_lu_harvestable" | "b_lu_start" | "b_lu_end"
  >,
>(cultivations: C[], b_lu_catalogue: string, year: string): C | undefined {
  const previous = cultivations
    .filter(
      (cultivation) =>
        cultivation.b_lu_catalogue === b_lu_catalogue &&
        cultivation.b_lu_harvestable !== "once" &&
        cultivation.b_lu_end !== null &&
        yearInNetherlands(cultivation.b_lu_end) >= Number(year) - 1,
    )
    .sort((a, b) => (b.b_lu_end?.getTime() ?? 0) - (a.b_lu_end?.getTime() ?? 0))[0]
  if (!previous?.b_lu_end) return undefined

  const end = previous.b_lu_end.getTime()
  const followed = cultivations.some(
    (cultivation) =>
      cultivation.b_lu !== previous.b_lu && (cultivation.b_lu_start?.getTime() ?? 0) > end,
  )
  return followed ? undefined : previous
}
