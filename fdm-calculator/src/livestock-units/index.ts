/**
 * Livestock units (GVE): the factor of an animal on a day and the average over a period.
 *
 * The calculation is split into a method-agnostic core ({@link getLivestockUnitFactor},
 * {@link calculateAverageLivestockUnits}) and methods with their own tables, animal categories
 * and sources. The Dutch method `nl-rvo` is the default and the only method so far.
 *
 * @packageDocumentation
 */
export { calculateAverageLivestockUnits, getLivestockUnitPeriod } from "./average"
export { getLivestockUnitFactor } from "./factor"
export {
  DEFAULT_LIVESTOCK_UNIT_METHOD,
  getLivestockUnitMethod,
  LIVESTOCK_UNIT_METHODS,
} from "./methods"
export {
  NL_RVO_CATEGORIES,
  NL_RVO_CLASSES,
  NL_RVO_SOURCES,
  type NlRvoCategory,
  type NlRvoClass,
  type NlRvoClassId,
  type NlRvoSourceId,
  nlRvoMethod,
} from "./nl-rvo"
export type {
  AverageLivestockUnits,
  LivestockUnitAssignment,
  LivestockUnitFactor,
  LivestockUnitMethod,
  LivestockUnitMethodDefinition,
  LivestockUnitPeriod,
  LivestockUnitSource,
} from "./types"
