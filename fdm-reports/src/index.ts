/**
 * Reports for the Farm Data Model (FDM): snapshots of a farm for one year, such as the yearly
 * fertilizer plan (bemestingsplan), stored with their input and output and rendered as PDF and
 * JSON.
 *
 * @packageDocumentation
 */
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
export type { AnyReportType, ReportBlock, ReportParameters, ReportType } from "./registry"
export {
  createReportStatusChecker,
  establishReport,
  getReportJsonSchema,
  getReportType,
  isReportYear,
  removeReportWithFile,
  reportTypes,
} from "./report"
export type { EstablishReportInput, ReportStatus } from "./report"
