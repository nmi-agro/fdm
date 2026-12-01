import { getReport } from "@nmi-agro/fdm-core"
import { data, useLoaderData, useNavigate } from "react-router"
import { getReportDownloadName, getReportTitle } from "~/components/blocks/reports/util"
import { PdfViewerDialogContent } from "~/components/custom/pdf-viewer"
import { Dialog } from "~/components/ui/dialog"
import { getSession } from "~/lib/auth.server"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { Route } from "./+types/organization.$slug.reports.$b_id_report"

export async function loader({ params, request }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    // Reading needs the report itself to be shared with an organization of the user
    const report = await getReport(fdm, session.principal_id, params.b_id_report)
    if (!report) {
      throw data("Rapport niet gevonden", { status: 404, statusText: "Rapport niet gevonden" })
    }
    return {
      filename: getReportDownloadName(
        report.b_id_farm ?? "onbekend",
        report.b_name_farm,
        report,
        "pdf",
      ),
      title: `${report.b_name_farm ?? "Onbekend bedrijf"}: ${getReportTitle(report)}`,
      downloadUrl: `/api/report/download/${params.b_id_report}.pdf`,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function ReceivedReportViewer() {
  const navigate = useNavigate()
  const { filename, title, downloadUrl } = useLoaderData<typeof loader>()

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) void navigate("./..")
      }}
    >
      <PdfViewerDialogContent title={title} downloadUrl={downloadUrl} filename={filename} />
    </Dialog>
  )
}
