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
