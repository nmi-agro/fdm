import pkg from "./package"
export const fdmCalculator = pkg
export {
  calculateNitrogenBalance,
  calculateNitrogenBalanceField,
  calculateNitrogenBalanceForFarms,
  calculateNitrogenBalancesFieldToFarm,
  getNitrogenBalanceField,
} from "./balance/nitrogen/index"
export {
  collectInputForNitrogenBalance,
  collectInputForNitrogenBalanceForFarms,
} from "./balance/nitrogen/input"
export type {
  FieldInput,
  NitrogenBalanceFieldInput,
  NitrogenBalanceFieldNumeric,
  NitrogenBalanceFieldResultNumeric,
  NitrogenBalanceInput,
  NitrogenBalanceNumeric,
  NitrogenEmissionAmmoniaFertilizersNumeric,
  NitrogenEmissionAmmoniaNumeric,
  NitrogenEmissionAmmoniaResiduesNumeric,
  NitrogenEmissionNitrousOxideFarmNumeric,
  NitrogenEmissionNitrousOxideNumeric,
  NitrogenEmissionNumeric,
  NitrogenGrazingInfo,
  NitrogenGrazingTermNumeric,
  NitrogenRemovalHarvestsNumeric,
  NitrogenRemovalNumeric,
  NitrogenRemovalResiduesNumeric,
  NitrogenSupplyFertilizersNumeric,
  NitrogenSupplyFixationNumeric,
  NitrogenSupplyMineralizationNumeric,
  NitrogenSupplyNumeric,
} from "./balance/nitrogen/types"
export {
  calculateOrganicMatterBalance,
  calculateOrganicMatterBalanceField,
  calculateOrganicMatterBalanceForFarms,
  calculateOrganicMatterBalancesFieldToFarm,
  getOrganicMatterBalanceField,
} from "./balance/organic-matter/index"
export {
  collectInputForOrganicMatterBalance,
  collectInputForOrganicMatterBalanceForFarms,
} from "./balance/organic-matter/input"
export type {
  OrganicMatterBalanceFieldNumeric,
  OrganicMatterBalanceFieldResultNumeric,
  OrganicMatterBalanceInput,
  OrganicMatterBalanceNumeric,
  OrganicMatterDegradationNumeric,
  OrganicMatterSupplyCultivationsNumeric,
  OrganicMatterSupplyFertilizersNumeric,
  OrganicMatterSupplyNumeric,
  OrganicMatterSupplyResiduesNumeric,
} from "./balance/organic-matter/types"
export {
  calculatePhosphateBalance,
  calculatePhosphateBalanceField,
  calculatePhosphateBalanceForFarms,
  calculatePhosphateBalancesFieldToFarm,
  getPhosphateBalanceField,
  getPhosphateFieldExclusion,
} from "./balance/phosphate/index"
export {
  collectInputForPhosphateBalance,
  collectInputForPhosphateBalanceForFarms,
} from "./balance/phosphate/input"
export type { PhosphateInputOptions } from "./balance/phosphate/input"
export {
  assessPhosphateStatus,
  PHOSPHATE_STATUS_RULES,
  PHOSPHATE_VERDICT_ORDER,
} from "./balance/phosphate/status"
export type {
  PhosphateBalance,
  PhosphateBalanceField,
  PhosphateBalanceFieldInput,
  PhosphateBalanceFieldResult,
  PhosphateBalanceHistoryYear,
  PhosphateBalanceInput,
  PhosphateFieldInput,
  PhosphateFrame,
  PhosphateLeaching,
  PhosphateLongTermBalance,
  PhosphateProjection,
  PhosphateSaturation,
  PhosphateSaturationSource,
  PhosphateSaturationThreshold,
  PhosphateStatus,
  PhosphateSupplyDeposition,
  PhosphateSupplyMineralization,
  PhosphateVerdict,
  ValueWithRange,
  YearsClass,
} from "./balance/phosphate/types"
export type { CropPlanFractions, CultivationForCropPlan } from "./bcs/crop-plan"
export { deriveCropPlanFractions } from "./bcs/crop-plan"
export type {
  BcsIndicatorKey,
  BcsLabContext,
  BcsRawSoilData,
  BcsResult,
  BcsScores,
  OmCropCategory,
  OmSoiltypeN,
} from "./bcs/index"
export {
  BCS_INDICATORS,
  calculateBcs,
  deriveBcsLabContext,
  deriveOmBcs,
  derivePhBcs,
  getBcsScoreColor,
  getBcsScoreLabel,
} from "./bcs/index"
export type { BcsAnalysisLike, BcsVisualKey } from "./bcs/visual"
export { BCS_VISUAL_KEYS, isBcsAnalysis } from "./bcs/visual"
export type { CalcPhDeltaParams, SoiltypeAgr } from "./bcs/ph-delta"
export { calcPhDelta } from "./bcs/ph-delta"
export type { FarmIndicators, FieldIndicators, FieldMeasureOptions } from "./bln3"
export {
  getFarmIndicators,
  getFieldIndicators,
  getFieldMeasureOptions,
  getYearTimeframe,
  collectInputForBln3MeasureApplicability,
  collectInputForBln3MeasureApplicabilityForFarm,
  collectInputForBln3Score,
  collectInputForBln3ScoreForFarm,
  getBln3MeasureAdvice,
  getBln3MeasureApplicability,
  getBln3Score,
  getBln3Scores,
  requestBln3MeasureAdvice,
  requestBln3MeasureApplicability,
  requestBln3Score,
} from "./bln3"
export type {
  Bln3AggregationResult,
  Bln3IndicatorAdvice,
  Bln3IndicatorMeasureAdvice,
  Bln3IndicatorResult,
  Bln3MeasureAdviceInputs,
  Bln3MeasureAdviceResult,
  Bln3MeasureApplicabilityCollectedInputs,
  Bln3MeasureApplicabilityInputs,
  Bln3MeasureApplicabilityItem,
  Bln3MeasureApplicabilityResult,
  Bln3MeasureApplicabilityStatus,
  Bln3Score,
  Bln3ScoreCollectedInputs,
  Bln3ScoreInputs,
} from "./bln3/types"
export { IndicatorsUnavailableError } from "./bln3/errors"
export * from "./bln3/postprocessing"
export {
  getNitrogenBalanceForFarms,
  getOrganicMatterBalanceForFarms,
  getPhosphateBalanceForFarms,
} from "./balance/farms"
export { combineFarmMeasureSummaries, getFarmMeasureSummary } from "./bln3/farm-measures"
export type {
  CombinedMeasureSummary,
  CombinedMeasureSummaryItem,
  FarmMainCultivationArea,
  FarmMeasureSummary,
  FarmMeasureSummaryItem,
} from "./bln3/farm-measures"
export type { FarmBalanceResult, MultiFarmBalance } from "./balance/farms"
export { calculateDose } from "./doses/calculate-dose"
export type { Dose } from "./doses/d"
export { getDoseForField } from "./doses/get-dose-field"
export { NormNotApplicableError } from "./error"
export type {
  DynaV2ApplicationMethod,
  DynaV2ComputeInput,
  DynaV2DailyPoint,
  DynaV2NitrogenBalance,
  DynaV2Request,
  DynaV2Result,
  HarvestParameterValues,
  MineralizationApplication,
  MineralizationCultivation,
  MineralizationEvent,
  MineralizationFertilizer,
  MineralizationFieldData,
  MineralizationHarvest,
  MineralizationInsights,
  MineralizationKpis,
  MineralizationPreparation,
  MineralizationScenario,
  MineralizationSignal,
  MineralizationSoilItem,
  MineralizationUsedInput,
  ScenarioDiff,
  ScenarioFertilizer,
  ScenarioFertilizerApplication,
  ScenarioHarvest,
  SeasonPhase,
  WeatherForecast,
  WeatherForecastDay,
  WeatherForecastInput,
} from "./mineralization"
export {
  getMainCultivation,
  NmiApiError,
  applyScenarioToRequest,
  deriveMineralizationInsights,
  determineSeasonPhase,
  diffScenario,
  DYNA_V2_MIN_DAYS_BETWEEN_HARVESTS,
  DYNA_V2_SOIL_PARAMETERS,
  getDynaV2,
  getMineralizationScenarioSchema,
  getWeatherForecast,
  HARVEST_PARAMETER_KEYS,
  isSameHarvestParameters,
  MINERALIZATION_THRESHOLDS,
  mapApplicationMethod,
  prepareMineralizationInput,
  requestDynaV2,
  requestWeatherForecast,
  restrictToMainCultivation,
  roundCoordinate,
} from "./mineralization"
export {
  createFunctionsForFertilizerApplicationFilling,
  createFunctionsForNorms,
  createUncachedFunctionsForFertilizerApplicationFilling,
} from "./norms"
export type {
  AggregatedNormFillingsToFarmLevel,
  AggregatedNormsToFarmLevel,
  InputAggregateNormFillingsToFarmLevel,
  InputAggregateNormsToFarmLevel,
} from "./norms/farm"
export { aggregateNormFillingsToFarmLevel, aggregateNormsToFarmLevel } from "./norms/farm"
export type { NormGroup, NormGroupResult } from "./norms/fields"
export { calculateNormFillingsForFields, calculateNormsForFields } from "./norms/fields"
export type {
  FertilizerApplicationFillingInputByYear,
  FertilizerApplicationFillings,
} from "./norms/filling"
export { calculateFertilizerApplicationFillingsWithRegion } from "./norms/filling"
export type { NormsYear } from "./norms/years"
export {
  isNormsYear,
  isProvisionalNormsYear,
  NORMS_YEARS,
  PROVISIONAL_NORMS_YEARS,
} from "./norms/years"
export {
  isFieldInGWGBGebied,
  isFieldInNatura2000Gebied,
} from "./norms/nl/2025/value/dierlijke-mest-gebruiksnorm"
export { getRegion, isFieldInNVGebied } from "./norms/nl/2025/value/stikstofgebruiksnorm"
export { isVanggewas } from "./norms/nl/2025/value/vanggewas-winterteelt"
export {
  getFieldStatus,
  getFollowCrops,
  getMainCultivationHistory,
  getSeasonPlanCatchCrops,
  getSeasonPlanData,
  getSeasonPlanProposal,
  groupMeasures,
  isArable,
  isCatchCrop,
  isHarvestExpected,
  isUnfertilized,
  SEASON_PLAN_HISTORY_YEARS,
} from "./season-plan"
export type {
  SeasonPlanCatchCropField,
  SeasonPlanCropRotation,
  SeasonPlanCultivation,
  SeasonPlanData,
  SeasonPlanFertilizerApplication,
  SeasonPlanFertilizerTemplate,
  SeasonPlanField,
  SeasonPlanFieldProposal,
  SeasonPlanFieldStatus,
  SeasonPlanFieldType,
  SeasonPlanHarvest,
  SeasonPlanHistoryEntry,
  SeasonPlanMeasure,
  SeasonPlanMeasureGroups,
  SeasonPlanProposal,
  SeasonPlanProposedApplication,
  SeasonPlanSequenceWarning,
} from "./season-plan"
export type { NL2025NormsInput, RegionKey } from "./norms/nl/2025/value/types"
export type { GebruiksnormResult, NormFilling } from "./norms/nl/types"
export { getNutrientAdvice, requestNutrientAdvice } from "./nutrient-advice"
export {
  FARM_NUTRIENT_ADVICE_NUTRIENTS,
  findMainCultivation,
  getFarmNutrientAdviceRows,
  NUTRIENT_ADVICE_CONCURRENCY,
  startFarmNutrientAdviceRows,
} from "./nutrient-advice/farm"
export type {
  FarmNutrientAdviceErrorCode,
  FarmNutrientAdviceField,
  FarmNutrientAdviceInput,
  FarmNutrientAdviceRow,
  FarmNutrientAdviceValue,
  FarmNutrientSymbol,
} from "./nutrient-advice/farm"
export {
  getCultivationSuggestion,
  getCultivationSuggestionResult,
  getCultivationSuggestionResultsForFarm,
} from "./other/cultivation-suggestion"
export type {
  CultivationSuggestion,
  CultivationSuggestionResult,
} from "./other/cultivation-suggestion"
export type {
  AggregatedNutrientAdvice,
  InputAggregateNutrientAdviceToFarmLevel,
  NutrientAdviceAggregationMode,
  NutrientDoseAndAdvice,
} from "./nutrient-advice/aggregate"
export { aggregateNutrientAdviceToFarmLevel } from "./nutrient-advice/aggregate"
export { classifyYieldClass, selectCutAdviceForYield } from "./nutrient-advice/cuts"
export type { CutAdviceForYield, GrasslandCut } from "./nutrient-advice/cuts"
export type {
  NutrientAdvice,
  NutrientAdviceCut,
  NutrientAdviceInputs,
  NutrientAdviceResponse,
} from "./nutrient-advice/types"
export { collectInputForSoilParameterEstimates } from "./estimates/input"
export { getSoilParameterEstimates, requestSoilParameterEstimates } from "./estimates/index"
export {
  addSoilParameterEstimatesToField,
  getGeometryCentroid,
  getSoilParameterEstimatesForGeometry,
} from "./estimates/field"
export type { SoilParameterEstimatesInput, SoilParameterEstimatesResponse } from "./estimates/types"
export { bln3Client, soilEstimatesClient, soilReaderClient } from "./nmi/client"
export {
  extractSoilAnalysesFromPdfs,
  parseSamplingGeometry,
  parseSoilReaderField,
  SoilReaderError,
} from "./soilreader"
export type { ExtractedSoilAnalysis } from "./soilreader"
export { matchSoilAnalysisToField } from "./soilreader/match"
export type {
  SoilAnalysisFieldMatch,
  SoilAnalysisMatchField,
  SoilAnalysisMatchReason,
} from "./soilreader/match"
export type { NlvParams, NlvSupplyBySomParams } from "./other/nlv-supply"
export { calculateNlv, calculateNlvSupplyIncreaseBySomPotential } from "./other/nlv-supply"
export { enrichCurrentSoilDataWithNlv } from "./other/current-soil-data"
export type { WaterSupplyBySomParams } from "./other/water-supply-by-som"
export { calculateWaterSupplyBySom } from "./other/water-supply-by-som"
export type { CompleteHoofdteeltCultivation, CultivationForHoofdteelt } from "./shared/hoofdteelt"
export { findHoofdteelt, GROENE_BRAAK } from "./shared/hoofdteelt"
export {
  GRASS_GROWTH_REFERENCE_KG_DM_HA_DAY,
  GRASS_INTAKE_FIRST_HOURS,
  GRASS_INTAKE_KG_DM_PER_FIRST_HOUR,
  GRASS_INTAKE_KG_DM_PER_HOUR,
  GRASS_INTAKE_MAX_KG_DM_PER_DAY,
  grazingHoursForGrassIntake,
  grassIntakeForGrazingHours,
  GROWTH_DURING_GRAZING_KG_DM_HA_DAY,
  INSCHAREN_DRY_MATTER_TARGET_KG_HA,
  NNW_DAY_AND_NIGHT_HOURS,
  NNW_PLOT_AREA_HA_PER_COW,
  NNW_TOTAL_ROUGHAGE_INTAKE_KG_DM,
  STOCKING_DENSITY_BENCHMARKS,
  SWARD_HEIGHT_CM,
  UITSCHAREN_SUPPLEMENTATION_SIGNAL_CM,
  WEIDEMELK_CATEGORY_CODE,
  WEIDEMELK_MIN_HOURS_PER_DAY,
  WEIDEMELK_TARGET_DAYS,
  GRAZING_SYSTEMS,
  calculateGrazingAllocationArea,
  calculateGrazingMetrics,
  calculatePlatformArea,
  calculateRestBeforeUses,
  estimateGrassIntake,
  zonesOverlap,
} from "./grazing/index"
export type {
  FieldInput as GrazingFieldInput,
  FieldUse as GrazingFieldUse,
  FieldUseRest as GrazingFieldUseRest,
  GrassGrowthSeason,
  GrassIntakeInput,
  GrassIntakeResult,
  GrazingAllocationInput,
  GrazingAllocationResult,
  GrazingInput as GrazingRecordInput,
  GrazingMetricsInput,
  GrazingMetricsResult,
  GrazingSystemKey,
  PlatformAreaInput,
  HarvestInput as GrazingHarvestInput,
  HerdInput as GrazingHerdInput,
  MonthlyDistributionEntry as GrazingMonthlyDistributionEntry,
  RestPeriodDetail as GrazingRestPeriodDetail,
} from "./grazing/index"
export {
  calculateGrazingActivity,
  grassIntakePerDay,
  getGrazingDefaults,
  getGrazingRatesPerHour,
  GRAZING_DEFAULTS_BY_YEAR,
  GRAZING_FIGURES_BY_YEAR,
  hasGrazingDefaults,
  resolveGrazingDefaults,
  PASTURE_MANURE_COEFFICIENTS,
} from "./balance/shared/grazing/index"
export type {
  GrazingActivity,
  GrazingActivityInput,
  GrazingActivityResult,
  GrazingBalanceField,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
  GrazingBalanceInfo,
  GrazingBalanceTerm,
  GrazingBalanceTermNumeric,
  GrazingCategoryFactors,
  GrazingDefaults,
  GrazingYearFigures,
  GrazingGrassCheck,
  GrazingRatesPerHour,
  GrazingSkipReason,
  PastureManureCoefficients,
} from "./balance/shared/grazing/index"
export { collectGrazingInputForBalances } from "./balance/grazing-input"
export type { FarmGrazingInput, GrazingInputOptions } from "./balance/shared/grazing/input"
export * from "./livestock-units/index"
export type { FieldExclusionReason } from "./shared/field-exclusion"
export { getFieldExclusionReason, LANDSCAPE_ELEMENT_BRP_CODES } from "./shared/field-exclusion"
