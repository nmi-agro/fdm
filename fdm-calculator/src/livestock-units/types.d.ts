/**
 * Type definitions for the livestock-unit (GVE) calculations.
 *
 * @packageDocumentation
 */

/**
 * A method to convert animals to livestock units. Each method has its own table, animal
 * categories and sources:
 *
 * - `nl-rvo`: the Dutch method of RVO, for the RVO animal categories (see {@link nlRvoMethod}).
 *
 * Other countries or purposes (for example Eurostat statistics) can be added as a new method.
 */
export type LivestockUnitMethod = "nl-rvo"

/** A source a method takes its factors from. */
export interface LivestockUnitSource {
  /** Short identifier, used in {@link LivestockUnitFactor.source}. */
  id: string
  /** Title of the source. */
  title: string
  /** Where the source can be read. */
  url: string
  /** The date the source was read, for a page without a date or version (`YYYY-MM-DD`). */
  read?: string
}

/** The livestock units of one animal on one day, with where the value comes from. */
export interface LivestockUnitFactor {
  /** Livestock units (GVE) per animal. */
  factor: number
  /**
   * Identifier of the source of the factor (one of the method's {@link LivestockUnitSource} ids),
   * or `null` when the method has no factor for the category, in which case `factor` is 0.
   */
  source: string | null
  /** Identifier of the class of the method's table the animal falls in, or `null`. */
  class: string | null
  /**
   * `true` when the factor is the category's value for an animal of unknown age, because the
   * birth date or the day is missing; `false` when it follows from the age on the day or the
   * category has one value for all ages.
   */
  fallback: boolean
}

/**
 * A method to convert animals to livestock units. The factor of an animal only changes on the
 * days the method lists in {@link getFactorChangeDays}; in between, it is constant. This lets
 * {@link calculateAverageLivestockUnits} sum whole periods instead of every day.
 */
export interface LivestockUnitMethodDefinition {
  id: LivestockUnitMethod
  /** IANA time zone whose calendar days the method counts in, for example `Europe/Amsterdam`. */
  timeZone: string
  /** The sources of the method, in order of precedence. */
  sources: readonly LivestockUnitSource[]
  /**
   * The factor of an animal of a category on a day.
   *
   * @param l_id_category - Animal category identifier (e.g. `rvo_101`).
   * @param birthDay - Calendar day of birth (`YYYY-MM-DD`), or `null` when unknown.
   * @param day - Calendar day (`YYYY-MM-DD`), or `null` for the category's value for an animal
   *   of unknown age.
   */
  getFactor(l_id_category: string, birthDay: string | null, day: string | null): LivestockUnitFactor
  /**
   * The calendar days (`YYYY-MM-DD`) on which the factor of an animal of the category may change,
   * for example the days it turns 6 months and 2 years old. Empty when the factor is constant.
   */
  getFactorChangeDays(l_id_category: string, birthDay: string | null): string[]
}

/**
 * A period in which an animal was in a herd, as fdm-core's `getAnimalAssignmentsForFarm`
 * returns it.
 */
export interface LivestockUnitAssignment {
  /** Identifier of the herd. */
  l_id_herd: string
  /** Animal category of the herd (e.g. `rvo_100`). */
  l_id_category: string
  /** Birth date of the animal, or `null` when unknown (animals counted without an ear tag). */
  l_birth_date: Date | null
  /** Start of the assignment: the animal counts from this calendar day. */
  l_assigning_start: Date
  /**
   * End of the assignment, or `null` while the animal is still in the herd. The animal does not
   * count on this calendar day, so a move between herds does not count the animal twice.
   */
  l_assigning_end: Date | null
}

/** A counting period of calendar days, both included (`YYYY-MM-DD`). */
export interface LivestockUnitPeriod {
  start: string
  end: string
}

/** The average livestock units over a period. */
export interface AverageLivestockUnits {
  /** Average livestock units (GVE) of all herds together. */
  total: number
  /** Average livestock units (GVE) per herd, by `l_id_herd`. */
  byHerd: Record<string, number>
  /** Number of calendar days in the period. */
  days: number
}
