import {
  getField,
  getReport,
  getSoilAnalysis,
  getSoilParametersDescription,
} from "@nmi-agro/fdm-core"
import { data } from "react-router"
import { getSoilAnalysisDownloadName } from "~/components/blocks/soil/download"
import { downloadObject, FileNotFoundError } from "~/integrations/gcs.server"
import { getSession } from "~/lib/auth.server"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { getReportFileName } from "~/lib/report-download.server"
import { Route } from "./+types/api.$object_type.download.$a_id[.]pdf"

/**
 * Proxies the soil analysis or report PDF through the app server instead of
 * redirecting to a signed GCS URL. Keeping the response same-origin means
 * `<a download>` works as a real download and the file can be embedded
 * inline (e.g. in an iframe viewer) without the browser navigating away to
 * storage.googleapis.com.
 *
 * Pass `?disposition=inline` to render the PDF in place (used by the
 * in-app viewer); the default is `attachment` (saves to disk).
 */
export async function loader({ params, request, url }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)

    let filePath: string | null | undefined
    let filename = "download.pdf"
    if (params.object_type === "soil-analysis") {
      const soilAnalysis = await getSoilAnalysis(fdm, session.principal_id, params.a_id)
      filePath = soilAnalysis.a_file_path
      let fieldName = "onbekend"
      try {
        const field = await getField(fdm, session.principal_id, soilAnalysis.b_id)
        fieldName = field.b_name
      } catch (err) {
        console.error(err)
      }
      filename = getSoilAnalysisDownloadName(
        soilAnalysis,
        fieldName,
        getSoilParametersDescription(),
      )
    } else if (params.object_type === "report" || params.object_type === "bemestingsplan") {
      // "bemestingsplan" keeps the download links of fertilizer plans made before reports working
      const report = await getReport(fdm, session.principal_id, params.a_id)
      if (!report) {
        return data("Not Found", { status: 404 })
      }
      filePath = report.b_report_file_path
      filename = await getReportFileName(session.principal_id, report, "pdf")
    }

    if (!filePath) {
      return data("Not Found", { status: 404 })
    }

    const disposition = url.searchParams.get("disposition") === "inline" ? "inline" : "attachment"

    try {
      const { buffer, contentType } = await downloadObject(filePath)

      const headers = new Headers({
        "Content-Type": contentType ?? "application/pdf",
        "Content-Disposition": `${disposition}; filename="${filename}"`,
        "Content-Length": String(buffer.byteLength),
      })

      return new Response(new Uint8Array(buffer), { headers })
    } catch (gcsError) {
      if (gcsError instanceof FileNotFoundError) {
        return data("Not Found", { status: 404 })
      }
      throw gcsError
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}
