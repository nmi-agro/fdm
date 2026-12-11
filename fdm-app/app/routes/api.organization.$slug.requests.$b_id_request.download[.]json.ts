import { getDataRequest } from "@nmi-agro/fdm-core"
import { data } from "react-router"
import { getSession } from "~/lib/auth.server"
import {
  getOrganizationForRequests,
  getSubmittedReportsForDownload,
} from "~/lib/data-request.server"
import { sanitizeForFilename } from "~/lib/download-utils"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import type { Route } from "./+types/api.organization.$slug.requests.$b_id_request.download[.]json"

/**
 * Downloads the reports currently submitted to a data request as one JSON file, for the members
 * of its organization: per report the farm, the year, when it was generated and submitted, and
 * its content (the JSON rendition, as stored when it was generated).
 */
export async function loader({ params, request }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationForRequests(
      request,
      params.slug,
      session.principal_id,
    )
    const dataRequest = await getDataRequest(fdm, session.principal_id, params.b_id_request)
    if (dataRequest.b_id_organization !== organization.id) {
      throw data("Uitvraag niet gevonden", { status: 404, statusText: "Uitvraag niet gevonden" })
    }
    const reports = await getSubmittedReportsForDownload(session.principal_id, params.b_id_request)
    const body = {
      b_id_request: dataRequest.b_id_request,
      b_request_title: dataRequest.b_request_title,
      b_report_type: dataRequest.b_report_type,
      downloaded_at: new Date(),
      reports,
    }
    const filename = `${sanitizeForFilename(dataRequest.b_request_title) || "uitvraag"}.json`
    return new Response(JSON.stringify(body, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    throw handleLoaderError(error)
  }
}
