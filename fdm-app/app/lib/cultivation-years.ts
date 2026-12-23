import type { Cultivation } from "@nmi-agro/fdm-core"
import { TZDate } from "@date-fns/tz"
import { isSupportedYear } from "~/lib/calendar"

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

/** The period between the crops before and after a missing main cultivation; `null` is open. */
export interface FreePeriod {
  previousEnd: Date | null
  nextStart: Date | null
}

/**
 * The period in which a field without a main cultivation in a year has room for one: between the
 * last cultivation that ended before 15 May and the first one that started after 15 July.
 *
 * @param cultivations - All cultivations of the field; none of them grows between 15 May and 15 July
 *   of the year.
 * @param year - The calendar year without a main cultivation.
 */
export function getFreePeriod(
  cultivations: Pick<Cultivation, "b_lu_start" | "b_lu_end">[],
  year: number,
): FreePeriod {
  const middle = Date.UTC(year, 5, 15)
  const ends = cultivations.flatMap(({ b_lu_end }) =>
    b_lu_end && b_lu_end.getTime() < middle ? [b_lu_end.getTime()] : [],
  )
  const starts = cultivations.flatMap(({ b_lu_start }) =>
    b_lu_start && b_lu_start.getTime() > middle ? [b_lu_start.getTime()] : [],
  )
  return {
    previousEnd: ends.length > 0 ? new Date(Math.max(...ends)) : null,
    nextStart: starts.length > 0 ? new Date(Math.min(...starts)) : null,
  }
}

const DAY = 24 * 60 * 60 * 1000

/**
 * Moves the dates of a cultivation so it doesn't overlap the crops around it: it starts the day
 * after the previous one ended at the earliest, and ends the day before the next one starts at the
 * latest, also when it has no end date of its own.
 *
 * @param dates - The default dates of the cultivation.
 * @param freePeriod - The room on the field (see {@link getFreePeriod}).
 */
export function fitInFreePeriod(
  dates: { b_lu_start: Date; b_lu_end?: Date },
  { previousEnd, nextStart }: FreePeriod,
): { b_lu_start: Date; b_lu_end?: Date } {
  const { b_lu_start, b_lu_end } = dates
  return {
    b_lu_start:
      previousEnd && b_lu_start <= previousEnd ? new Date(previousEnd.getTime() + DAY) : b_lu_start,
    b_lu_end:
      nextStart && (!b_lu_end || b_lu_end >= nextStart)
        ? new Date(nextStart.getTime() - DAY)
        : b_lu_end,
  }
}

/**
 * The supported calendar years from `first` up to and including the calendar year.
 *
 * @param first - The first year, such as the first year of an imported farm.
 * @param calendar - The calendar year the user works in.
 * @returns The years in ascending order; none when `first` comes after the calendar year.
 */
export function getYearsToFill(first: number, calendar: number): number[] {
  const years: number[] = []
  for (let year = first; year <= calendar; year++) {
    if (isSupportedYear(year)) years.push(year)
  }
  return years
}
