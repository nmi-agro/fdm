import { checkPermission, getDataRequestForFarm, getFarms } from "@nmi-agro/fdm-core"
import { ChevronRight } from "lucide-react"
import { MetaFunction, NavLink, redirect, useLoaderData } from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { RequestOrganization } from "~/components/blocks/data-requests/farm-requests"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { PageContainer } from "~/components/custom/page-container"
import { Button } from "~/components/ui/button"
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
 * only the owner can take part. When no farm can take part, the page explains why it might be,
 * without telling whether the request exists.
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const farms = await getFarms(fdm, session.principal_id)
    const candidates = []
    let ownsAFarm = false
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
      ownsAFarm = true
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

    const farmOptions = farms.map((farm) => ({
      b_id_farm: farm.b_id_farm,
      b_name_farm: farm.b_name_farm,
    }))
    if (candidates.length === 0) {
      // No farm of the user can take part. Whether the request exists is not told: a farm only
      // learns of a request it fits.
      return { kind: "none" as const, ownsAFarm, farmOptions }
    }
    if (candidates.length === 1) {
      // Returned, not thrown: handleLoaderError would treat a thrown redirect as an error
      return redirect(`/farm/${candidates[0].farm.b_id_farm}/requests/${params.b_id_request}`)
    }
    const { request: dataRequest, organization } = candidates[0].entry
    return {
      kind: "choose" as const,
      b_id_request: params.b_id_request,
      b_request_title: dataRequest.b_request_title,
      organization,
      farmOptions,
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
  const loaderData = useLoaderData<typeof loader>()

  if (loaderData.kind === "none") {
    return (
      <PageContainer>
        <Header action={undefined}>
          <HeaderFarm b_id_farm={undefined} farmOptions={loaderData.farmOptions} />
        </Header>
        <FarmTitle
          title="Uitvraag"
          description="Een uitvraag is een verzoek van een organisatie om een rapport van een bedrijf."
        />
        <div className="px-4 pb-6 md:px-8 md:pb-8">
          <div className="max-w-prose space-y-4 text-sm">
            {loaderData.ownsAFarm ? (
              <p>
                Deze uitvraag staat voor geen van uw bedrijven open. Dat kan zijn omdat uw bedrijven
                niet bij de doelgroep horen, of omdat de uitvraag gesloten of verwijderd is. Neem
                bij twijfel contact op met de organisatie die u de link stuurde.
              </p>
            ) : (
              <p>
                Alleen de eigenaar van een bedrijf kan deelnemen aan een uitvraag, en u bent van
                geen bedrijf eigenaar. Stuur de link door naar de eigenaar van het bedrijf.
              </p>
            )}
            <Button variant="outline" nativeButton={false} render={<NavLink to="/farm" />}>
              <span>Naar uw bedrijven</span>
            </Button>
          </div>
        </div>
      </PageContainer>
    )
  }

  const { b_id_request, b_request_title, organization, farms, farmOptions } = loaderData
  return (
    <PageContainer>
      <Header action={undefined}>
        <HeaderFarm b_id_farm={undefined} farmOptions={farmOptions} />
      </Header>
      <FarmTitle
        title={b_request_title}
        wrapTitle
        description="Deze uitvraag past bij meer dan één van uw bedrijven. Kies het bedrijf waarvoor u haar bekijkt."
      />
      <div className="px-4 pb-6 md:px-8 md:pb-8">
        <div className="max-w-2xl space-y-3">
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
                  <span className="min-w-0 flex-1 font-medium wrap-break-word">
                    {farm.b_name_farm ?? "Naamloos bedrijf"}
                  </span>
                  {farm.takesPart && (
                    <span className="text-muted-foreground shrink-0 text-sm">Neemt deel</span>
                  )}
                  <ChevronRight
                    className="text-muted-foreground h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </PageContainer>
  )
}
