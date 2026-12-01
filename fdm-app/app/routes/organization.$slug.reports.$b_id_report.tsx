import { getReport, listReceivedReports } from "@nmi-agro/fdm-core"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { data, useLoaderData, useNavigate } from "react-router"
import { getReportTypeLabel } from "~/components/blocks/reports/util"
import { PdfViewerDialogContent } from "~/components/custom/pdf-viewer"
import { Dialog } from "~/components/ui/dialog"
import { getSession } from "~/lib/auth.server"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { getOrganizationForGroups } from "~/lib/organization-groups.server"
import { getReportFileName } from "~/lib/report-download.server"
import { Route } from "./+types/organization.$slug.reports.$b_id_report"

export async function loader({ params, request }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationForGroups(request, params.slug)
    // A report only opens under the organization it is shared with now
    const received = await listReceivedReports(fdm, session.principal_id, organization.id)
    if (!received.some((entry) => entry.b_id_report === params.b_id_report)) {
      throw data("Rapport niet gevonden", { status: 404, statusText: "Rapport niet gevonden" })
    }
    const report = await getReport(fdm, session.principal_id, params.b_id_report)
    if (!report) {
      throw data("Rapport niet gevonden", { status: 404, statusText: "Rapport niet gevonden" })
    }
    const snapshot = report.b_report_date
      ? format(report.b_report_date, "PP", { locale: nl })
      : "onbekende datum"
    return {
      filename: getReportFileName(report, "pdf"),
      title: `${report.b_name_farm ?? "Onbekend bedrijf"}: ${getReportTypeLabel(report.b_report_type)} teeltjaar ${report.b_report_year} - momentopname van ${snapshot}`,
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
