import { getFarm, type ReportWithOutput } from "@nmi-agro/fdm-core"
import { getReportDownloadName } from "~/components/blocks/reports/util"
import { fdm } from "~/lib/fdm.server"

/**
 * The file name of a downloaded report, with the name of its farm when the principal can read
 * the farm, e.g. "Bemestingsplan_Hoeve_2026.pdf".
 *
 * @param principal_id - The principal downloading the report.
 * @param report - The report.
 * @param extension - "pdf" or "json".
 */
export async function getReportFileName(
  principal_id: string,
  report: Pick<ReportWithOutput, "b_id_farm" | "b_report_type" | "b_report_year">,
  extension: "pdf" | "json",
): Promise<string> {
  let farmName: string | null = null
  if (report.b_id_farm) {
    try {
      farmName = (await getFarm(fdm, principal_id, report.b_id_farm)).b_name_farm
    } catch (err) {
      // The file name falls back to the farm ID; the download itself still works
      console.error(err)
    }
  }
  return getReportDownloadName(report.b_id_farm ?? "onbekend", farmName, report, extension)
}
