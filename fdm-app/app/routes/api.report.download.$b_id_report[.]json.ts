import { getReport } from "@nmi-agro/fdm-core"
import { data } from "react-router"
import { getSession } from "~/lib/auth.server"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { getReportFileName } from "~/lib/report-download.server"
import { Route } from "./+types/api.report.download.$b_id_report[.]json"

/**
 * Downloads the content of a report as JSON: the JSON rendition of the report, as stored when it
 * was generated. Reports generated before reports had a JSON rendition give 404.
 */
export async function loader({ params, request }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const report = await getReport(fdm, session.principal_id, params.b_id_report)
    if (!report || report.b_report_output === null || report.b_report_output === undefined) {
      return data("Not Found", { status: 404 })
    }

    const filename = await getReportFileName(session.principal_id, report, "json")
    return new Response(JSON.stringify(report.b_report_output, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    throw handleLoaderError(error)
  }
}
