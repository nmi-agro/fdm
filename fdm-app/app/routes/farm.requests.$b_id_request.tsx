import { checkPermission, getDataRequestForFarm, getFarms } from "@nmi-agro/fdm-core"
import { ChevronRight } from "lucide-react"
import { data, MetaFunction, NavLink, redirect, useLoaderData } from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { RequestOrganization } from "~/components/blocks/data-requests/farm-requests"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { PageContainer } from "~/components/custom/page-container"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { containsErrorMessage, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import type { Route } from "./+types/farm.requests.$b_id_request"

export const handle: HelpHandle = { help: "uitvragen" }

export const meta: MetaFunction = () => {
  return [
    { title: `Uitvraag | ${clientConfig.name}` },
    { name: "description", content: "Kies het bedrijf waarvoor u de uitvraag bekijkt." },
  ]
}

/**
 * The invitation link of a data request. Opens the request for the farm of the user that fits it,
 * or lets the user choose when several farms fit. Only farms the user owns are offered, because
 * only the owner can take part. When no farm fits, the request is "not found".
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const farms = await getFarms(fdm, session.principal_id)
    const candidates = []
    for (const farm of farms) {
      const isOwner = await checkPermission(
        fdm,
        "farm",
        "share",
        farm.b_id_farm,
        session.principal_id,
        "routes/farm.requests.$b_id_request",
        false,
      )
      if (!isOwner) continue
      try {
        const entry = await getDataRequestForFarm(
          fdm,
          session.principal_id,
          params.b_id_request,
          farm.b_id_farm,
        )
        candidates.push({ farm, entry })
      } catch (error) {
        // The request is not for this farm; other errors are real errors
        if (!containsErrorMessage(error, "Data request not found")) throw error
      }
    }

    if (candidates.length === 0) {
      throw data("Uitvraag niet gevonden", { status: 404, statusText: "Uitvraag niet gevonden" })
    }
    if (candidates.length === 1) {
      // Returned, not thrown: handleLoaderError would treat a thrown redirect as an error
      return redirect(`/farm/${candidates[0].farm.b_id_farm}/requests/${params.b_id_request}`)
    }
    const { request: dataRequest, organization } = candidates[0].entry
    return {
      b_id_request: params.b_id_request,
      b_request_title: dataRequest.b_request_title,
      organization,
      farmOptions: farms.map((farm) => ({
        b_id_farm: farm.b_id_farm,
        b_name_farm: farm.b_name_farm,
      })),
      farms: candidates.map(({ farm, entry }) => ({
        b_id_farm: farm.b_id_farm,
        b_name_farm: farm.b_name_farm,
        takesPart: entry.participation?.active ?? false,
      })),
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function DataRequestFarmPicker() {
  const { b_id_request, b_request_title, organization, farms, farmOptions } =
    useLoaderData<typeof loader>()

  return (
    <PageContainer>
      <Header action={undefined}>
        <HeaderFarm b_id_farm={undefined} farmOptions={farmOptions} />
      </Header>
      <FarmTitle
        title={b_request_title}
        description="Deze uitvraag past bij meer dan één van uw bedrijven. Kies het bedrijf waarvoor u haar bekijkt."
      />
      <FarmContent>
        <div className="max-w-2xl space-y-3 pb-6">
          <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
            <span>Van</span>
            <RequestOrganization organization={organization} />
          </p>
          <ul className="divide-y rounded-md border">
            {farms.map((farm) => (
              <li key={farm.b_id_farm}>
                <NavLink
                  to={`/farm/${farm.b_id_farm}/requests/${b_id_request}`}
                  className="hover:bg-muted/50 flex items-center gap-4 px-4 py-3"
                >
                  <span className="flex-1 font-medium">
                    {farm.b_name_farm ?? "Naamloos bedrijf"}
                  </span>
                  {farm.takesPart && (
                    <span className="text-muted-foreground text-sm">Neemt deel</span>
                  )}
                  <ChevronRight className="text-muted-foreground h-4 w-4" aria-hidden="true" />
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </FarmContent>
    </PageContainer>
  )
}
