/**
 * Reports for the Farm Data Model (FDM): snapshots of a farm for one year, such as the yearly
 * fertilizer plan (bemestingsplan), stored with their input and output and rendered as PDF and
 * JSON, and data requests ("uitvragen") in which organizations ask farms for a report.
 *
 * @packageDocumentation
 */
export { checkEligibility } from "./data-requests/eligibility"
export {
  getDataRequestForFarm,
  joinDataRequest,
  leaveDataRequest,
  listDataRequestParticipants,
  listDataRequestsForFarm,
  submitReport,
} from "./data-requests/participation"
export type {
  DataRequestForFarm,
  DataRequestOrganization,
  DataRequestParticipant,
} from "./data-requests/participation"
export {
  createDataRequest,
  getDataRequest,
  listDataRequests,
  updateDataRequest,
} from "./data-requests/requests"
export type {
  DataRequest,
  DataRequestDefinition,
  DataRequestEligibility,
  DataRequestParticipation,
} from "./data-requests/types"
export {
  collectFertilizerPlanInput,
  computeFertilizerPlanData,
  getCalendarYearTimeframe,
  getFertilizerPlanInputHash,
} from "./fertilizer-plan/data"
export type { ComputeFertilizerPlanOptions, FertilizerPlanInput } from "./fertilizer-plan/data"
export {
  fertilizerPlanReportType,
  pruneFertilizerPlanInput,
  renderFertilizerPlanPdf,
} from "./fertilizer-plan/index"
export { FertilizerPlanPdf } from "./fertilizer-plan/pdf/FertilizerPlanPdf"
export {
  FERTILIZER_PLAN_SCHEMA_VERSION,
  fertilizerPlanBlocks,
  fertilizerPlanReportSchema,
} from "./fertilizer-plan/schema"
export type {
  FertilizerPlanData,
  FertilizerPlanReport,
  ReportBranding,
} from "./fertilizer-plan/types"
export type { AnyReportType, ReportBlock, ReportType } from "./registry"
export {
  createReportStatusChecker,
  establishReport,
  getReportJsonSchema,
  getReportType,
  removeReportWithFile,
  reportTypes,
} from "./report"
export type { EstablishReportInput, ReportStatus } from "./report"
