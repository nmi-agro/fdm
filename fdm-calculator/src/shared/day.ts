/**
 * Calendar days in a time zone, shared by the livestock-unit calculations and the balances, so that
 * a server and a browser in any time zone count the same days.
 */

const formatters = new Map<string, Intl.DateTimeFormat>()

/** The calendar day (`YYYY-MM-DD`) of a moment in a time zone. */
export function toDayKey(date: Date, timeZone: string): string {
  let formatter = formatters.get(timeZone)
  if (!formatter) {
    // en-CA formats as YYYY-MM-DD
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    formatters.set(timeZone, formatter)
  }
  return formatter.format(date)
}

/** The time zone of the Dutch calendar day that the balances count in. */
export const DUTCH_TIME_ZONE = "Europe/Amsterdam"

/**
 * The calendar day in the Netherlands of a moment, as midnight UTC of that day in ms. Date-only
 * values (midnight UTC) and moments in Dutch time, such as a timeframe from 1 January 00:00 to
 * 31 December 23:59:59.999 in Amsterdam, both land on the intended day.
 *
 * @param date - The moment.
 * @returns Midnight UTC of the Dutch calendar day, in ms.
 */
export function farmDay(date: Date): number {
  return Date.parse(`${toDayKey(date, DUTCH_TIME_ZONE)}T00:00:00.000Z`)
}

/**
 * The last moment of the calendar day in the Netherlands that contains `date`: 1 ms before the next
 * Dutch midnight. The balances count whole Dutch days, so the queries for their input include the
 * whole last day of the timeframe.
 *
 * @param date - The moment.
 * @returns The last moment of its Dutch calendar day.
 */
export function getEndOfDutchDay(date: Date): Date {
  const day = toDayKey(date, DUTCH_TIME_ZONE)
  const nextUtcMidnight = Date.parse(`${day}T00:00:00.000Z`) + 86_400_000
  // The Netherlands is 1 (winter) or 2 (summer) hours ahead of UTC
  for (const offsetHours of [1, 2]) {
    const nextDutchMidnight = nextUtcMidnight - offsetHours * 3_600_000
    if (
      toDayKey(new Date(nextDutchMidnight), DUTCH_TIME_ZONE) !== day &&
      toDayKey(new Date(nextDutchMidnight - 1), DUTCH_TIME_ZONE) === day
    ) {
      return new Date(nextDutchMidnight - 1)
    }
  }
  return new Date(nextUtcMidnight - 1)
}

/**
 * The first moment of the calendar day in the Netherlands that contains `date`: the Dutch midnight
 * that starts it. The balances count whole Dutch days, so a grazing that ends on the first day of a
 * timeframe counts that day, also when it ends before the timeframe's own start.
 *
 * @param date - The moment.
 * @returns The first moment of its Dutch calendar day.
 */
export function getStartOfDutchDay(date: Date): Date {
  const day = toDayKey(date, DUTCH_TIME_ZONE)
  // Noon UTC of the calendar day before is always on the Dutch day before
  const dayBefore = new Date(Date.parse(`${day}T12:00:00.000Z`) - 86_400_000)
  return new Date(getEndOfDutchDay(dayBefore).getTime() + 1)
}
