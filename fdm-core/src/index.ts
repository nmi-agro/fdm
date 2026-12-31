/**
 * A library to interact with the Farm Data Model using PostgreSQL as backend
 *
 * @remarks
 * The `fdm` defines the {@link createFdmServer} and {@link FdmServerType} to store, retrieve and update the Farm Data Model
 *
 * Created by Nutriënten Management Instituut (www.nmi-agro.nl)
 * Source code available at https://github.com/nmi-agro/fdm
 * In case you find a bug, please report at https://github.com/nmi-agro/fdm/issues
 *
 * @public
 * @packageDocumentation
 */

/** {@inheritDoc createFdmServer} */
import type { MultiPolygon, Polygon } from "geojson"
import * as fdmSchema from "./db/schema"

export type { FdmAuth } from "./authentication"
// export { createFdmLocal } from './fdm-local'
export { createDisplayUsername, createFdmAuth, updateUserProfile } from "./authentication"
export {
  checkPermission,
  getAuditContext,
  withAuditContext,
  writeAuditEntry,
} from "./authorization"
export type { AuditContext, PrincipalId } from "./authorization.types"
export { getAnimalCategoriesForFarm, getAnimalCategoriesFromCatalogues } from "./animal"
export {
  type AnimalCoatColor,
  type AnimalCoatColorOption,
  getAnimalCoatColorOptions,
} from "./animal-coat-color"
export {
  type CachedCalculation,
  type CachedCalculationManyOptions,
  type CachedCalculationRow,
  generateCalculationHash,
  getCachedCalculation,
  getCachedCalculations,
  setCachedCalculation,
  setCachedCalculations,
  setCalculationError,
  withCalculationCache,
} from "./calculator"
export {
  disableCultivationCatalogue,
  disableAnimalCategoryCatalogue,
  disableFeedCatalogue,
  disableFertilizerCatalogue,
  disableMeasureCatalogue,
  enableAnimalCategoryCatalogue,
  enableCultivationCatalogue,
  enableFeedCatalogue,
  enableFertilizerCatalogue,
  enableMeasureCatalogue,
  getEnabledAnimalCategoryCatalogues,
  getEnabledCultivationCatalogues,
  getEnabledCultivationCataloguesForFarms,
  getEnabledFeedCatalogues,
  getEnabledFertilizerCatalogues,
  getEnabledFertilizerCataloguesForFarms,
  getEnabledMeasureCatalogues,
  isAnimalCategoryCatalogueEnabled,
  isCultivationCatalogueEnabled,
  isFeedCatalogueEnabled,
  isFertilizerCatalogueEnabled,
  isMeasureCatalogueEnabled,
  syncCatalogues,
  syncAnimalCategoryCatalogueArray,
  syncFeedCatalogueArray,
  syncMeasuresCatalogueArray,
} from "./catalogues"
export {
  addCultivation,
  addCultivationToCatalogue,
  getCultivation,
  getCultivationPlan,
  getCultivations,
  getCultivationsForFarm,
  getCultivationsForFarms,
  getCultivationsFromCatalogue,
  getCultivationsFromCatalogues,
  getDefaultDatesOfCultivation,
  getDefaultDatesOfCultivations,
  isCultivationUnavailableInPeriod,
  removeCultivation,
  updateCultivation,
} from "./cultivation"
export type { Cultivation, CultivationCatalogue, CultivationPlan } from "./cultivation.types"
export { feedTypeOptions } from "@nmi-agro/fdm-data"
export {
  acquiringMethodOptions,
  animalCoatColorOptions,
  animalSexOptions,
  animalSpeciesOptions,
  annotationTypeOptions,
  arrivingMethodOptions,
  bcsIndicatorOptions,
  feedOriginOptions,
  gwlClassesOptions,
  leavingMethodOptions,
  soilTypesOptions,
  visualImageTypeOptions,
} from "./db/schema"
export {
  createDataRequest,
  declineDataRequest,
  endDataRequest,
  getDataRequest,
  getDataRequestForFarm,
  getDataRequestNotification,
  joinDataRequest,
  leaveDataRequest,
  listDataRequestParticipants,
  listDataRequests,
  listDataRequestsForFarm,
  removeDataRequest,
  submitReport,
  updateDataRequest,
} from "./data-request"
export { checkEligibility, getMatchingFieldIds } from "./data-request-eligibility"
export { isDataRequestOpen } from "./data-request-state"
export type {
  DataRequest,
  DataRequestDefinition,
  DataRequestEligibility,
  DataRequestForFarm,
  DataRequestNotification,
  DataRequestOrganization,
  DataRequestParticipant,
  DataRequestParticipation,
  DataRequestStatus,
  DataRequestUpdate,
} from "./data-request.types"
export { rateLimit } from "./db/schema-authn"
export type {
  farmVerificationTypeInsert,
  farmVerificationTypeSelect,
  invitationTypeInsert,
  invitationTypeSelect,
} from "./db/schema-authz"
export {
  addDerogation,
  isDerogationGrantedForYear,
  listDerogations,
  removeDerogation,
} from "./derogation"
export {
  addFarmToGroup,
  createFarmGroup,
  getFarmGroup,
  getFarmIdsOfFarmGroupInYear,
  getFarmIdsOfOrganization,
  isFarmGroupMembershipInYear,
  listFarmGroups,
  listFarmGroupsOfOrganizations,
  removeFarmFromGroup,
  removeFarmGroup,
  removeFarmGroupMembership,
  renameFarmGroup,
  updateFarmGroupMembership,
} from "./farm-group"
export type { FarmGroup, FarmGroupMembership } from "./farm-group.types"
export {
  addFarm,
  cancelInvitationForFarm,
  getFarm,
  getFarms,
  grantRoleToFarm,
  isAllowedToDeleteFarm,
  isAllowedToShareFarm,
  listPendingInvitationsForFarm,
  listPendingInvitationsForUser,
  listPrincipalsForFarm,
  removeFarm,
  revokeOrganizationFromFarm,
  revokePrincipalFromFarm,
  updateFarm,
  updateRoleOfInvitationForFarm,
  updateRoleOfPrincipalAtFarm,
} from "./farm"
export type { FdmType } from "./fdm.types"
export { createFdmServer } from "./fdm-server"
export type { FdmServerType } from "./fdm-server.types"
export {
  addFertilizer,
  addFertilizerApplication,
  addFertilizerApplicationInKgHa,
  addFertilizerToCatalogue,
  getFertilizer,
  getFertilizerApplication,
  getFertilizerApplications,
  getFertilizerApplicationsForFarm,
  getFertilizerApplicationsForFarms,
  getFertilizerParametersDescription,
  getFertilizers,
  getFertilizersFromCatalogue,
  getFertilizersFromCatalogues,
  getFertilizersFromPublicCatalogues,
  getFertilizerTypesByRvoCode,
  PUBLIC_FERTILIZER_CATALOGUES,
  type PublicFertilizerCatalogueId,
  removeFertilizer,
  removeFertilizerApplication,
  updateFertilizerApplication,
  updateFertilizerFromCatalogue,
} from "./fertilizer"
export { addReport, getReport, getReports, removeReport } from "./report"
export type { Report, ReportToAdd, ReportWithOutput } from "./report.types"
export {
  getSharingNotification,
  listReceivedReports,
  listReportSharings,
  withdrawReport,
} from "./report-sharing"
export type { ReceivedReport, ReportSharing, SharingNotification } from "./report-sharing.types"
export type {
  BaseFertilizerApplication,
  Fertilizer,
  FertilizerApplication,
  FertilizerCatalogue,
  FertilizerParameterDescription,
  FertilizerParameterDescriptionItem,
  FertilizerParameters,
  FertilizerType,
} from "./fertilizer.types"
export {
  adjustEndDateAtYearStart,
  FDM_TIME_ZONE,
  startOfDayInFdmTimeZone,
  toFdmDateString,
} from "./date"
export type { AppAmountUnit } from "./fertilizer-application-unit-conversion"
export {
  AppAmountOutOfRangeError,
  fromKgPerHa,
  getAppAmountDisplayRange,
  isAppAmountInRange,
  P_APP_AMOUNT_MAX,
  toKgPerHa,
} from "./fertilizer-application-unit-conversion"
export {
  addField,
  determineIfFieldIsBuffer,
  getField,
  getFields,
  getFieldsForFarms,
  listAvailableAcquiringMethods,
  removeField,
  updateField,
} from "./field"
export type { Field } from "./field.types"
export type FieldGeometry = Polygon | MultiPolygon
export {
  getGrazingIntention,
  getGrazingIntentions,
  removeGrazingIntention,
  setGrazingIntention,
} from "./grazing_intention"
export {
  addHarvest,
  getDefaultsForHarvestParameters,
  getEffectiveHarvestable,
  getHarvest,
  getHarvestableTypeOfCultivation,
  getHarvests,
  getHarvestsForFarm,
  getHarvestsForFarms,
  getParametersForHarvestCat,
  removeHarvest,
  updateHarvest,
} from "./harvest"
export { convertHarvestParameters } from "./harvest-conversion"
export type { StandardHarvestParameters } from "./harvest-conversion.types"
export type {
  Harvest,
  Harvestable,
  HarvestableAnalysis,
  HarvestParameters,
  HarvestParametersDefault,
} from "./harvest.types"
export {
  acceptInvitation,
  autoAcceptInvitationsForNewUser,
  createInvitation,
  declineInvitation,
  listPendingInvitationsForPrincipal,
  MAX_INVITATIONS_PENDING_PER_TARGET,
  MAX_INVITATIONS_PER_INVITER_PER_HOUR,
} from "./invitation"
export {
  addMeasure,
  getMeasure,
  getMeasures,
  getMeasureFromCatalogue,
  getMeasuresForFarm,
  getMeasuresFromCatalogue,
  isMeasureAvailableInYear,
  isMeasureAvailableOn,
  MeasureNotAvailableError,
  removeMeasure,
  updateMeasure,
} from "./measure"
export type { Measure, MeasureCatalogue, MeasureCatalogueDetails } from "./measure.types"
export {
  addDrainage,
  addDrainageFlushing,
  addDrainageLevel,
  addSubpolderStatus,
  DrainageNotFoundError,
  DrainageRuleError,
  getDrainage,
  getDrainageFlushing,
  getDrainageLevel,
  getDrainages,
  getDrainagesForFarm,
  getSubpolderStatus,
  getSubpolderStatuses,
  hasLevelControl,
  isDrained,
  isSubpolder,
  removeDrainage,
  removeDrainageFlushing,
  removeDrainageLevel,
  removeSubpolderStatus,
  replaceDrainage,
  updateDrainage,
  updateDrainageFlushing,
  updateDrainageLevel,
  updateSubpolderStatus,
} from "./drainage"
export type {
  Drainage,
  DrainageFlushing,
  DrainageLevel,
  DrainageProperties,
  SubpolderStatus,
} from "./drainage.types"
export { runMigration } from "./migrate"
export {
  addOrganicCertification,
  getOrganicCertification,
  isOrganicCertificationValid,
  isValidSkalNumber,
  isValidTracesNumber,
  listOrganicCertifications,
  removeOrganicCertification,
} from "./organic"
export { listFarmsWithUnacceptedRole, listOrganizationRolesOfUser } from "./organization"
export type { OrganicCertification } from "./organic.types"
export {
  getPrincipal,
  getPrincipals,
  identifyPrincipal,
  lookupPrincipal,
  type LookupPrincipalOptions,
} from "./principal"
export {
  addSoilAnalysis,
  getCurrentSoilData,
  getCurrentSoilDataForFarm,
  getCurrentSoilDataForFarms,
  getCurrentSoilDataPerZone,
  getSoilAnalyses,
  getSoilAnalysesForFarm,
  getSoilAnalysesForFarms,
  getSoilAnalysis,
  getSoilParametersDescription,
  removeSoilAnalysis,
  updateSoilAnalysis,
} from "./soil"
export type {
  CurrentSoilData,
  CurrentSoilDataItem,
  CurrentSoilDataSource,
  SoilAnalysis,
  SoilParameterDescription,
  SoilParameters,
  SoilSamplingGeometries,
  SoilZone,
} from "./soil.types"
export {
  CATEGORICAL_SOIL_PARAMETERS,
  SOIL_ZONE_COVERED_FRACTION,
  SOIL_ZONE_MAX_DATE_SPAN_YEARS,
  SOIL_ZONE_MIN_COVERAGE,
  SOIL_ZONE_SAME_IOU,
} from "./soil-aggregation"
export {
  addFarmVerification,
  getActiveFarmVerifications,
  getFarmVerifications,
  getLatestFarmVerification,
  isFarmVerifiedForPrincipal,
  revokeFarmVerification,
  revokeFarmVerificationStatus,
} from "./verification"
export type {
  AddFarmVerificationInput,
  FarmVerification,
  FarmVerificationMethod,
  FarmVerificationResult,
} from "./verification.types"
export {
  addSoilImage,
  addSoilImageAnnotation,
  getSoilImage,
  getSoilImageAnnotation,
  getSoilImages,
  removeSoilImage,
  removeSoilImageAnnotation,
  updateSoilImageAnnotation,
} from "./soil-image"
export type {
  AddSoilImageAnnotationInput,
  AddSoilImageInput,
  SoilImage,
  SoilImageAnnotation,
  UpdateSoilImageAnnotationInput,
} from "./soil-image.types"
export type { Timeframe } from "./timeframe"
export {
  addHerd,
  getHerd,
  getHerdsForFarm,
  getHerdsForFarmInPeriod,
  getHerdsForFarmsInPeriod,
  removeHerd,
  updateHerd,
} from "./herd"
export type { Herd } from "./herd.types"
export {
  addAnimal,
  addAnimalsToHerd,
  assignAnimalToHerd,
  createHerdWithAnimals,
  getAnimalAssignmentHistory,
  getAnimalAssignmentsForFarm,
  getAnimalAssignmentsForFarms,
  getAnimal,
  getAnimalsForFarm,
  getAnimalsForFarmInPeriod,
  getAnimalsForHerd,
  getCensusForFarm,
  leaveHerd,
  reassignHerdAnimals,
  removeAnimal,
  removeAnimalAssigning,
  removeAnimals,
  removeAnimalsFromHerd,
  updateAnimal,
  updateAnimalAssigning,
} from "./animal"
export type {
  Animal,
  AnimalAssignmentHistory,
  AnimalAssignmentOfFarm,
  AnimalCategoryCatalogue,
  HerdCensus,
} from "./animal.types"
export { checkAnimalCategoryMove, getAnimalSexForCategory } from "./animal-category"
export type { AnimalCategoryMove, AnimalSex } from "./animal-category"
export {
  addBarn,
  addHousing,
  getBarn,
  getBarnsForFarm,
  getHousingForFarm,
  getHousingForHerd,
  removeBarn,
  removeHousing,
  updateBarn,
  updateHousing,
} from "./barn"
export type { Barn, Housing } from "./barn.types"
export {
  addMilkDelivery,
  addMilkingAnimal,
  addMilkingHerd,
  addMilkTank,
  getMilkingEventsForAnimal,
  getMilkingSummaryForAnimal,
  getMilkDelivery,
  getMilkDeliveriesForFarm,
  getMilkingAnimal,
  getMilkingHerd,
  getMilkProductionForHerd,
  getMilkTank,
  getMilkTanksForFarm,
  removeMilkDelivery,
  removeMilkingAnimal,
  removeMilkingHerd,
  removeMilkTank,
  updateMilkDelivery,
  updateMilkingAnimal,
  updateMilkingHerd,
  updateMilkTank,
} from "./milk"
export type {
  MilkDelivery,
  Milking,
  MilkingEventForAnimal,
  MilkingEventFromAnimal,
  MilkingEventFromHerd,
  MilkingSummaryForAnimal,
  MilkingHerd,
  MilkingAnimal,
  MilkTank,
} from "./milk.types"
export {
  addFeedBatch,
  addFeedToCatalogue,
  addFeedingAnimal,
  addFeedingHerd,
  getFeedingEventsForAnimal,
  getFeedingSummaryForAnimal,
  getFeedBatch,
  getFeedBatchesForFarm,
  getFeedsFromCatalogue,
  getFeedsFromCatalogues,
  getFeedingAnimalForFarm,
  getFeedingHerdForFarm,
  removeFeedBatch,
  removeFeedingAnimal,
  removeFeedingHerd,
  updateFeedBatch,
  updateFeedingAnimal,
  updateFeedingHerd,
} from "./feed"
export type {
  FeedCatalogue,
  FeedBatch,
  Feeding,
  FeedingEventForAnimal,
  FeedingEventFromAnimal,
  FeedingEventFromHerd,
  FeedingSummaryForAnimal,
  FeedingHerd,
  FeedingAnimal,
} from "./feed.types"
export {
  addExcreting,
  addManureDisposing,
  addManurePit,
  getExcreting,
  getExcretingsForFarm,
  getManureDisposalsForFarm,
  getManureDisposing,
  getManurePit,
  getManurePitsForFarm,
  removeExcreting,
  removeManureDisposing,
  removeManurePit,
  updateExcreting,
  updateManureDisposing,
  updateManurePit,
} from "./manure"
export type { Excreting, ManureDelivery, ManurePit } from "./manure.types"
export {
  addGrazing,
  addGrazings,
  getGrazing,
  getGrazingCalendarForFarm,
  getGrazingForFarm,
  getGrazingForFarms,
  getGrazingForField,
  getGrazingForHerd,
  getGrazingZonesForField,
  getGrazedAreaForFarm,
  removeGrazing,
  updateGrazing,
} from "./grazing"
export type {
  GrazedFieldArea,
  Grazing,
  GrazingCalendarEntry,
  GrazingZone,
  GrazingZoneInput,
} from "./grazing.types"
export {
  CropProtectionCultivationError,
  getCropProtectionAreaRulesForField,
  getCropProtectionCatalogueSyncDate,
  getCropProtectionProductsFromCatalogue,
  getCropProtectionUses,
} from "./cropprotection"
export type { CropProtectionCultivationProblem } from "./cropprotection"
export {
  addCropProtectionApplications,
  getCropProtectionApplication,
  getCropProtectionApplications,
  getCropProtectionApplicationsForFarm,
  getCropProtectionZonesForField,
  removeCropProtectionApplication,
  updateCropProtectionApplication,
} from "./cropprotection-application"
export type {
  CropProtectionApplication,
  CropProtectionApplicationChanges,
  CropProtectionApplicationInput,
  CropProtectionAreaRule,
  CropProtectionProduct,
  CropProtectionSubstance,
  CropProtectionTarget,
  CropProtectionUse,
  CropProtectionUseRestriction,
  CropProtectionUseWithTargets,
  CropProtectionZone,
  CropProtectionZoneInput,
} from "./cropprotection.types"
export { fdmSchema }
