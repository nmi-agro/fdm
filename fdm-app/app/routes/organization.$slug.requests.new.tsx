import { createDataRequest } from "@nmi-agro/fdm-core"
import { useLoaderData } from "react-router"
import { redirectWithSuccess } from "remix-toast"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { DataRequestForm } from "~/components/blocks/data-requests/request-form"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { getSession } from "~/lib/auth.server"
import { getCalendarSelection } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import {
  getCultivationOptions,
  getOrganizationToRequest,
  getRequestableReportTypes,
  getSpeciesOptions,
  parseDataRequestForm,
} from "~/lib/data-request.server"
import { handleActionError, handleLoaderError, isToastResponse } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import type { Route } from "./+types/organization.$slug.requests.new"

export const handle: HelpHandle = { help: "uitvragen-organisatie" }

export const meta: Route.MetaFunction = () => {
  return [
    { title: `Nieuwe uitvraag - Organisatie | ${clientConfig.name}` },
    { name: "description", content: "Vraag bedrijven om een rapport." },
  ]
}

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationToRequest(request, params.slug, session.principal_id)
    const [reportTypeOptions, cultivationOptions] = await Promise.all([
      getRequestableReportTypes(session.principal_id, organization.id),
      getCultivationOptions(),
    ])
    return {
      organization,
      reportTypeOptions,
      cultivationOptions,
      speciesOptions: getSpeciesOptions(),
      // Computed on the server, so the page renders the same on the client
      defaultYear: String(new Date().getFullYear()),
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export async function action({ request, params }: Route.ActionArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationToRequest(request, params.slug, session.principal_id)
    const definition = await parseDataRequestForm(await request.formData())
    const b_id_request = await createDataRequest(
      fdm,
      session.principal_id,
      organization.id,
      definition,
    )
    return redirectWithSuccess(
      `/organization/${organization.slug}/requests/${b_id_request}`,
      "De uitvraag is geplaatst. Deel de uitnodigingslink met de bedrijven.",
    )
  } catch (error) {
    if (isToastResponse(error)) return error
    return handleActionError(error)
  }
}

export default function NewDataRequest() {
  const { organization, reportTypeOptions, cultivationOptions, speciesOptions, defaultYear } =
    useLoaderData<typeof loader>()

  return (
    <div>
      <FarmTitle
        title="Nieuwe uitvraag"
        description="Vraag bedrijven om een rapport. Bedrijven die bij de doelgroep horen, zien de uitvraag bij hun rapporten en kunnen deelnemen."
      />
      <div className="px-4 pb-6 md:px-8 md:pb-8">
        <div className="max-w-3xl xl:max-w-6xl">
          <DataRequestForm
            organizationName={organization.name}
            reportTypeOptions={reportTypeOptions}
            yearOptions={getCalendarSelection()}
            defaultYear={defaultYear}
            cultivationOptions={cultivationOptions}
            speciesOptions={speciesOptions}
            cancelTo={`/organization/${organization.slug}/requests`}
          />
        </div>
      </div>
    </div>
  )
}
