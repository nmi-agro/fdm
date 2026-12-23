/**
 * Reports for the Farm Data Model (FDM): snapshots of a farm for one year, such as the yearly
 * fertilizer plan (bemestingsplan) and the BedrijfsBodemWaterPlan (BBWP), stored with their input
 * and output and rendered as PDF and JSON.
 *
 * @packageDocumentation
 */
export { collectBbwpInput, computeBbwpData, getBbwpInputHash } from "./bbwp/data"
export type { BbwpInput } from "./bbwp/data"
export { bbwpReportType, renderBbwpPdf } from "./bbwp/index"
export {
  BBWP_AGGREGATION_ID,
  BBWP_INDICATOR_IDS,
  BBWP_INDICATOR_LABELS,
  isBbwpIndicatorId,
} from "./bbwp/labels"
export type { BbwpIndicatorId } from "./bbwp/labels"
export { BbwpPdf } from "./bbwp/pdf/BbwpPdf"
export { BBWP_SCHEMA_VERSION, bbwpBlocks, bbwpReportSchema } from "./bbwp/schema"
export type { BbwpData, BbwpReport } from "./bbwp/types"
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
export type { FertilizerPlanData, FertilizerPlanReport } from "./fertilizer-plan/types"
export type { ReportBranding } from "./pdf/branding"
export { getBrandingForReportType } from "./pdf/branding"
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
