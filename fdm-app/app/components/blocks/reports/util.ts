import { formatDate } from "date-fns"
import { nl } from "date-fns/locale"
import { sanitizeForFilename } from "~/lib/download-utils"

/**
 * Dutch names of the report types. Kept in the app, because the registry in fdm-reports is
 * server-only; the IDs match `reportTypes` there.
 */
export const REPORT_TYPE_LABELS: Record<string, string> = {
  fertilizer_plan: "Bemestingsplan",
}

/** The report types a user can generate under "Rapporten", in the order they are offered. */
export const REPORT_TYPE_OPTIONS = Object.entries(REPORT_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}))

/** The Dutch name of a report type, or the ID itself for an unknown type. */
export function getReportTypeLabel(b_report_type: string): string {
  return REPORT_TYPE_LABELS[b_report_type] ?? b_report_type
}

/**
 * File name of a downloaded report, e.g. "Bemestingsplan_Hoeve_2026.pdf".
 *
 * @param b_id_farm - The farm, used when it has no name.
 * @param b_name_farm - The name of the farm.
 * @param report - Type and year of the report.
 * @param extension - "pdf" or "json".
 */
export function getReportDownloadName(
  b_id_farm: string,
  b_name_farm: string | null,
  report: { b_report_type: string; b_report_year: number },
  extension: "pdf" | "json",
) {
  const parts = [
    getReportTypeLabel(report.b_report_type),
    b_name_farm ?? b_id_farm,
    String(report.b_report_year),
  ]
    .map(sanitizeForFilename)
    .filter((part) => part.length > 0)

  return `${parts.length > 0 ? parts.join("_") : "rapport"}.${extension}`
}

/**
 * Human-readable title of a report, e.g. "Bemestingsplan teeltjaar 2026 - gegenereerd op
 * 12 mrt. 2026", used as the PDF viewer dialog title instead of the raw file name.
 */
export function getReportTitle(report: {
  b_report_type: string
  b_report_year: number
  b_report_date: Date | null
}): string {
  const dateLabel = report.b_report_date
    ? formatDate(report.b_report_date, "PP", { locale: nl })
    : "Datum onbekend"
  return `${getReportTypeLabel(report.b_report_type)} teeltjaar ${report.b_report_year} - gegenereerd op ${dateLabel}`
}
