/**
 * Browser-safe entry point of `@nmi-agro/fdm-calculator`.
 *
 * This entry only exports pure functions that do not depend on the database, the file system or
 * other server-only modules, so it can be imported in client-side code:
 *
 * ```ts
 * import { aggregateNutrientAdviceToFarmLevel } from "@nmi-agro/fdm-calculator/browser"
 * ```
 *
 * Besides the norms, nitrogen balance, dose and nutrient advice functions, it contains the pure
 * indicator helpers (scores, area-weighted aggregation and measure options) and the status
 * assessment of the phosphate balance, and the livestock-unit (GVE) factors and averages.
 *
 * Everything exported here is also exported from the main entry point.
 *
 * @module browser
 */
export * from "./bln3/postprocessing"
export { matchSoilAnalysisToField } from "./soilreader/match"
export type {
  SoilAnalysisFieldMatch,
  SoilAnalysisMatchField,
  SoilAnalysisMatchReason,
} from "./soilreader/match"
export {
  calculateNitrogenBalanceField,
  calculateNitrogenBalancesFieldToFarm,
} from "./balance/nitrogen/field"
export type {
  FieldInput,
  NitrogenBalanceFieldInput,
  NitrogenBalanceFieldNumeric,
  NitrogenBalanceFieldResultNumeric,
  NitrogenBalanceNumeric,
} from "./balance/nitrogen/types"
export {
  assessPhosphateStatus,
  PHOSPHATE_STATUS_RULES,
  PHOSPHATE_VERDICT_ORDER,
} from "./balance/phosphate/status"
export { P_TO_P2O5 } from "./balance/phosphate/projection"
export type { SoilStatus } from "./shared/soil-source"
export { getSoilStatus, NMI_ESTIMATE_SOURCE } from "./shared/soil-source"
export type {
  PhosphateBalanceField,
  PhosphateStatus,
  PhosphateVerdict,
  ValueWithRange,
  YearsClass,
} from "./balance/phosphate/types"
export { calculateDose } from "./doses/calculate-dose"
export { classifyYieldClass, selectCutAdviceForYield } from "./nutrient-advice/cuts"
export type { CutAdviceForYield, GrasslandCut } from "./nutrient-advice/cuts"
export type { Dose } from "./doses/d"
export type {
  AggregatedNormFillingsToFarmLevel,
  AggregatedNormsToFarmLevel,
  InputAggregateNormFillingsToFarmLevel,
} from "./norms/farm"
export { aggregateNormFillingsToFarmLevel } from "./norms/farm"
export type {
  FertilizerApplicationFillingInputByYear,
  FertilizerApplicationFillings,
} from "./norms/filling"
export { calculateFertilizerApplicationFillingsWithRegion } from "./norms/filling"
export type { NormsYear } from "./norms/years"
export { isNormsYear, NORMS_YEARS } from "./norms/years"
export type { RegionKey } from "./norms/nl/2025/value/types"
export type { GebruiksnormResult, NormFilling } from "./norms/nl/types"
export type {
  AggregatedNutrientAdvice,
  InputAggregateNutrientAdviceToFarmLevel,
  NutrientAdviceAggregationMode,
  NutrientDoseAndAdvice,
} from "./nutrient-advice/aggregate"
export { aggregateNutrientAdviceToFarmLevel } from "./nutrient-advice/aggregate"
export type { NutrientAdvice } from "./nutrient-advice/types"
export type { BcsAnalysisLike, BcsVisualKey } from "./bcs/visual"
export { BCS_VISUAL_KEYS, isBcsAnalysis } from "./bcs/visual"
export {
  calculateGrazingAllocationArea,
  calculatePlatformArea,
  estimateGrassIntake,
} from "./grazing/allocation"
export type {
  GrassIntakeInput,
  GrassIntakeResult,
  GrazingAllocationInput,
  GrazingAllocationResult,
  PlatformAreaInput,
} from "./grazing/allocation"
export {
  GRASS_GROWTH_REFERENCE_KG_DM_HA_DAY,
  GRASS_INTAKE_FIRST_HOURS,
  GRASS_INTAKE_KG_DM_PER_FIRST_HOUR,
  GRASS_INTAKE_KG_DM_PER_HOUR,
  GRASS_INTAKE_MAX_KG_DM_PER_DAY,
  grazingHoursForGrassIntake,
  grassIntakeForGrazingHours,
  GRAZING_SYSTEMS,
  GROWTH_DURING_GRAZING_KG_DM_HA_DAY,
  INSCHAREN_DRY_MATTER_TARGET_KG_HA,
  NNW_DAY_AND_NIGHT_HOURS,
  NNW_PLOT_AREA_HA_PER_COW,
  NNW_TOTAL_ROUGHAGE_INTAKE_KG_DM,
} from "./grazing/constants"
export type { GrazingSystemKey } from "./grazing/constants"
export {
  calculateGrazingActivity,
  grassIntakePerDay,
  getGrazingDefaults,
  getGrazingRatesPerHour,
  GRAZING_DEFAULTS_BY_YEAR,
  GRAZING_FIGURES_BY_YEAR,
  hasGrazingDefaults,
  resolveGrazingDefaults,
} from "./balance/shared/grazing/index"
export type {
  GrazingActivity,
  GrazingActivityInput,
  GrazingActivityResult,
  GrazingBalanceInfo,
  GrazingBalanceTermNumeric,
} from "./balance/shared/grazing/index"
export * from "./livestock-units/index"
