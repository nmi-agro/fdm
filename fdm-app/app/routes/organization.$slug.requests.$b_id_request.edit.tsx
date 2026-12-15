import { getDataRequest, updateDataRequest } from "@nmi-agro/fdm-core"
import { data, useLoaderData } from "react-router"
import { dataWithWarning, redirectWithSuccess, redirectWithWarning } from "remix-toast"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { ApprovalAlert, getRequestStage } from "~/components/blocks/data-requests/approval-status"
import { ApprovedRequestForm } from "~/components/blocks/data-requests/approved-request-form"
import { DataRequestForm } from "~/components/blocks/data-requests/request-form"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { REPORT_TYPE_OPTIONS } from "~/components/blocks/reports/util"
import { getSession } from "~/lib/auth.server"
import { getCalendarSelection } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import {
  getCultivationOptions,
  getOrganizationToRequest,
  getRequestLabels,
  getSpeciesOptions,
  parseApprovedDataRequestForm,
  parseDataRequestForm,
  requestApproval,
} from "~/lib/data-request.server"
import { handleActionError, handleLoaderError, isToastResponse } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import type { Route } from "./+types/organization.$slug.requests.$b_id_request.edit"

export const handle: HelpHandle = { help: "uitvragen-organisatie" }

export const meta: Route.MetaFunction = () => {
  return [
    { title: `Uitvraag wijzigen - Organisatie | ${clientConfig.name}` },
    { name: "description", content: "Wijzig wat een uitvraag vraagt en voor wie." },
  ]
}

/** The request of the organization, or 404; an ended request cannot change any more (403). */
async function getRequestToEdit(
  principal_id: string,
  b_id_request: string,
  b_id_organization: string,
) {
  const request = await getDataRequest(fdm, principal_id, b_id_request)
  if (request.b_id_organization !== b_id_organization) {
    throw data("Uitvraag niet gevonden", { status: 404, statusText: "Uitvraag niet gevonden" })
  }
  if (request.b_request_status === "ended") {
    const message = "Een beëindigde uitvraag kunt u niet meer wijzigen."
    throw data(message, { status: 403, statusText: message })
  }
  return request
}

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationToRequest(request, params.slug, session.principal_id)
    const [dataRequest, cultivationOptions] = await Promise.all([
      getRequestToEdit(session.principal_id, params.b_id_request, organization.id),
      getCultivationOptions(),
    ])
    return {
      organization,
      request: dataRequest,
      labels: await getRequestLabels([dataRequest]),
      reportTypeOptions: REPORT_TYPE_OPTIONS,
      cultivationOptions,
      speciesOptions: getSpeciesOptions(),
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export async function action({ request, params }: Route.ActionArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationToRequest(request, params.slug, session.principal_id)
    const current = await getRequestToEdit(
      session.principal_id,
      params.b_id_request,
      organization.id,
    )
    const formData = await request.formData()
    const to = `/organization/${organization.slug}/requests/${params.b_id_request}`

    // What farms agreed to stays as it is: only the title and link-only change after approval
    if (current.b_request_status === "approved") {
      // The full form, opened while the request still waited, would lose everything but the title
      // and link-only without saying so
      if (formData.get("form_mode") !== "approved") {
        return dataWithWarning(
          null,
          "De uitvraag is intussen goedgekeurd: alleen de titel en de uitnodigingslink kunnen nog veranderen. Laad de pagina opnieuw.",
          { status: 409 },
        )
      }
      await updateDataRequest(
        fdm,
        session.principal_id,
        params.b_id_request,
        await parseApprovedDataRequestForm(formData),
      )
      return redirectWithSuccess(to, "De uitvraag is gewijzigd.")
    }

    const before = await updateDataRequest(
      fdm,
      session.principal_id,
      params.b_id_request,
      await parseDataRequestForm(formData),
    )
    // The platform operator reviews the request as it is now: a rejected request waits for approval
    // again, and a pending one gets a ticket with the changed terms
    const asked = await requestApproval(
      session.principal_id,
      session.user.displayUsername ?? session.user.name ?? "Een gebruiker",
      organization,
      params.b_id_request,
      before === "rejected" ? "resubmitted" : "changed",
    )
    if (!asked) {
      return redirectWithWarning(
        to,
        "De uitvraag is gewijzigd, maar het verzoek om goedkeuring is niet verstuurd. Neem contact op via Ondersteuning.",
      )
    }
    return redirectWithSuccess(
      to,
      before === "rejected"
        ? "De uitvraag is gewijzigd en wacht opnieuw op goedkeuring. U hoort via Ondersteuning wanneer bedrijven haar kunnen zien."
        : "De uitvraag is gewijzigd en wacht op goedkeuring.",
    )
  } catch (error) {
    if (isToastResponse(error)) return error
    return handleActionError(error)
  }
}

export default function EditDataRequest() {
  const { organization, request, labels, reportTypeOptions, cultivationOptions, speciesOptions } =
    useLoaderData<typeof loader>()
  const stage = getRequestStage(request)
  const cancelTo = `/organization/${organization.slug}/requests/${request.b_id_request}`

  return (
    <div>
      <FarmTitle
        title="Uitvraag wijzigen"
        description={
          {
            approved:
              "De uitvraag is goedgekeurd. Wat ze vraagt blijft daarom gelijk; u wijzigt alleen de titel en of ze alleen via de uitnodigingslink te vinden is.",
            rejected: "Na het opslaan wacht de uitvraag opnieuw op goedkeuring.",
            pending:
              "De uitvraag wacht op goedkeuring; bedrijven zien haar nog niet. U kunt nog alles wijzigen.",
          }[request.b_request_status as "approved" | "rejected" | "pending"]
        }
      />
      <div className="px-4 pb-6 md:px-8 md:pb-8">
        <div className="max-w-3xl space-y-6 xl:max-w-6xl">
          {/* The reason of a rejection; a pending request is described in the title */}
          {stage === "rejected" && (
            <ApprovalAlert
              stage={stage}
              reason={request.b_request_rejecting_reason}
              canEdit={organization.isAdmin}
            />
          )}
          {request.b_request_status === "approved" ? (
            <div className="max-w-3xl">
              <ApprovedRequestForm request={request} labels={labels} cancelTo={cancelTo} />
            </div>
          ) : (
            <DataRequestForm
              request={request}
              organizationName={organization.name}
              reportTypeOptions={reportTypeOptions}
              yearOptions={getCalendarSelection()}
              defaultYear={String(request.b_request_years[0])}
              cultivationOptions={cultivationOptions}
              speciesOptions={speciesOptions}
              cancelTo={cancelTo}
            />
          )}
        </div>
      </div>
    </div>
  )
}
