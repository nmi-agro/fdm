import { getFarm, getReport } from "@nmi-agro/fdm-core"
import { data, useLoaderData, useNavigate } from "react-router"
import { getReportDownloadName, getReportTitle } from "~/components/blocks/reports/util"
import { PdfViewerDialogContent } from "~/components/custom/pdf-viewer"
import { Dialog } from "~/components/ui/dialog"
import { getSession } from "~/lib/auth.server"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { Route } from "./+types/farm.$b_id_farm.reports.$b_id_report"

export async function loader({ params, request }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const [farm, report] = await Promise.all([
      getFarm(fdm, session.principal_id, params.b_id_farm),
      getReport(fdm, session.principal_id, params.b_id_report),
    ])
    // A report only opens under the farm it belongs to
    if (!report || report.b_id_farm !== farm.b_id_farm) {
      throw data("Rapport niet gevonden", { status: 404, statusText: "Rapport niet gevonden" })
    }
    return {
      filename: getReportDownloadName(farm.b_id_farm, farm.b_name_farm, report, "pdf"),
      title: getReportTitle(report),
      downloadUrl: `/api/report/download/${params.b_id_report}.pdf`,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function ReportViewer() {
  const navigate = useNavigate()

  const { filename, title, downloadUrl } = useLoaderData<typeof loader>()

  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) void navigate("./..")
      }}
    >
      <PdfViewerDialogContent title={title} downloadUrl={downloadUrl} filename={filename} />
    </Dialog>
  )
}
