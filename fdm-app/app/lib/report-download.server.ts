import type { ReportWithOutput } from "@nmi-agro/fdm-core"
import { getReportDownloadName } from "~/components/blocks/reports/util"

/**
 * The file name of a downloaded report, with the name of its farm, e.g.
 * "Bemestingsplan_Hoeve_2026.pdf". Also for an organization the report is shared with, which
 * may see the farm name but not read the farm.
 *
 * @param report - The report.
 * @param extension - "pdf" or "json".
 */
export function getReportFileName(
  report: Pick<ReportWithOutput, "b_id_farm" | "b_name_farm" | "b_report_type" | "b_report_year">,
  extension: "pdf" | "json",
): string {
  return getReportDownloadName(
    report.b_id_farm ?? "onbekend",
    report.b_name_farm,
    report,
    extension,
  )
}
