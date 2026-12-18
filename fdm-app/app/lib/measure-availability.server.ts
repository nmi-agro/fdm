/**
 * Availability of measures in a calendar year. A measure in the catalogue is available from
 * `m_available_start` up to and including `m_available_end`; a measure that was set to inactive
 * has an end date in the past. In a year outside that period a measure is not offered, and a
 * measure that was already recorded is still shown but does not count in the score.
 */
import { isMeasureAvailableInYear, type MeasureCatalogue } from "@nmi-agro/fdm-core"

/** The availability period of a measure, as on a catalogue entry or a recorded measure. */
type MeasureAvailability = Pick<MeasureCatalogue, "m_id" | "m_available_start" | "m_available_end">

/**
 * Returns the year whose availability applies on a page: the calendar year, or the current year
 * when the calendar is not a single year. This is the same year the BLN3 score is calculated for.
 *
 * @param calendar - The calendar segment of the path, e.g. `"2026"`.
 * @returns The year.
 */
export function getMeasureYear(calendar: string): number {
  const year = Number(calendar)
  return Number.isInteger(year) ? year : new Date().getFullYear()
}

/**
 * Returns the IDs of the measures that are not available in a year.
 *
 * @param measures - Catalogue entries or recorded measures.
 * @param year - The calendar year.
 * @returns The catalogue IDs (`m_id`) of the measures that are not available in the year.
 */
export function getUnavailableMeasureIds(
  measures: Iterable<MeasureAvailability>,
  year: number,
): string[] {
  const ids = new Set<string>()
  for (const measure of measures) {
    if (!isMeasureAvailableInYear(measure, year)) ids.add(measure.m_id)
  }
  return [...ids]
}

/**
 * Selects the catalogue entries to list in a year: the measures available in the year, plus the
 * measures that are recorded in the year although they are not available, so the user still sees
 * them.
 *
 * @param catalogue - The whole catalogue.
 * @param year - The calendar year.
 * @param recordedIds - Catalogue IDs of the measures recorded on the farm or field in the year.
 * @returns The entries to list, in the order of the catalogue.
 */
export function getCatalogueForYear<T extends MeasureAvailability>(
  catalogue: T[],
  year: number,
  recordedIds: Iterable<string>,
): T[] {
  const recorded = new Set(recordedIds)
  return catalogue.filter(
    (measure) => recorded.has(measure.m_id) || isMeasureAvailableInYear(measure, year),
  )
}

/**
 * Selects the catalogue entries that can be added in a year: only the measures available in it.
 *
 * @param catalogue - The whole catalogue.
 * @param year - The calendar year.
 * @returns The entries available in the year, in the order of the catalogue.
 */
export function getAvailableCatalogue<T extends MeasureAvailability>(
  catalogue: T[],
  year: number,
): T[] {
  return catalogue.filter((measure) => isMeasureAvailableInYear(measure, year))
}
