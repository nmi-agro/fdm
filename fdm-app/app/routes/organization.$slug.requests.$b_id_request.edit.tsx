import { getDataRequest, updateDataRequest } from "@nmi-agro/fdm-core"
import { data, useLoaderData } from "react-router"
import { redirectWithSuccess } from "remix-toast"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { DataRequestForm } from "~/components/blocks/data-requests/request-form"
import { consentTermsChanged } from "~/components/blocks/data-requests/util"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { getSession } from "~/lib/auth.server"
import { getCalendarSelection } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import {
  getCultivationOptions,
  getDataRequestFarmsToNotify,
  getOrganizationToRequest,
  getRequestableReportTypes,
  getSpeciesOptions,
  notifyDataRequestFarms,
  parseDataRequestForm,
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

/** The request of the organization, or 404. */
async function getRequestToEdit(
  principal_id: string,
  b_id_request: string,
  b_id_organization: string,
) {
  const request = await getDataRequest(fdm, principal_id, b_id_request)
  if (request.b_id_organization !== b_id_organization) {
    throw data("Uitvraag niet gevonden", { status: 404, statusText: "Uitvraag niet gevonden" })
  }
  return request
}

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationToRequest(request, params.slug, session.principal_id)
    const [dataRequest, reportTypeOptions, cultivationOptions] = await Promise.all([
      getRequestToEdit(session.principal_id, params.b_id_request, organization.id),
      getRequestableReportTypes(session.principal_id, organization.id),
      getCultivationOptions(),
    ])
    return {
      organization,
      request: dataRequest,
      reportTypeOptions,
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
    const before = await getRequestToEdit(
      session.principal_id,
      params.b_id_request,
      organization.id,
    )
    const definition = await parseDataRequestForm(await request.formData())
    await updateDataRequest(fdm, session.principal_id, params.b_id_request, definition)
    // Farms that take part hear of a change to what taking part means, not of a new title
    const notify = consentTermsChanged(before, {
      b_request_purpose: definition.b_request_purpose,
      b_report_type: definition.b_report_type,
      b_request_years: definition.b_request_years,
      b_request_deadline: definition.b_request_deadline ?? null,
      b_request_access_end: definition.b_request_access_end ?? null,
    })
    if (notify) {
      await notifyDataRequestFarms(
        await getDataRequestFarmsToNotify(session.principal_id, params.b_id_request),
        "changed",
      )
    }
    return redirectWithSuccess(
      `/organization/${organization.slug}/requests/${params.b_id_request}`,
      notify
        ? "De uitvraag is gewijzigd. Deelnemende bedrijven krijgen een e-mail en werken met de nieuwe versie zodra ze die accepteren."
        : "De uitvraag is gewijzigd. Deelnemende bedrijven werken met de nieuwe versie zodra ze die accepteren.",
    )
  } catch (error) {
    if (isToastResponse(error)) return error
    return handleActionError(error)
  }
}

export default function EditDataRequest() {
  const { organization, request, reportTypeOptions, cultivationOptions, speciesOptions } =
    useLoaderData<typeof loader>()

  return (
    <div>
      <FarmTitle
        title="Uitvraag wijzigen"
        description="Een wijziging wordt een nieuwe versie. Bedrijven die deelnemen, zien de wijziging en werken ermee zodra ze haar accepteren; tot dan geldt de versie die ze accepteerden. Wijzigt u het doel, het rapport, de jaren of de datums, dan krijgen de eigenaren van deze bedrijven een e-mail. Ingediende rapporten blijven gedeeld."
      />
      <div className="px-4 pb-6 md:px-8 md:pb-8">
        <div className="max-w-3xl xl:max-w-6xl">
          <DataRequestForm
            request={request}
            organizationName={organization.name}
            reportTypeOptions={reportTypeOptions}
            yearOptions={getCalendarSelection()}
            defaultYear={String(request.b_request_years[0])}
            cultivationOptions={cultivationOptions}
            speciesOptions={speciesOptions}
            cancelTo={`/organization/${organization.slug}/requests/${request.b_id_request}`}
          />
        </div>
      </div>
    </div>
  )
}
