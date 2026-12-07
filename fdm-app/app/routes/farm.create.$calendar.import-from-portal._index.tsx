import { useLoaderData } from "react-router"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { LookupResult } from "~/components/blocks/portal-import/lookup-result"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { lookupLegacyFarmOfUser } from "~/lib/portal-import.server"
import { Route } from "./+types/farm.create.$calendar.import-from-portal._index"

export async function loader({ params, request }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)

    const resultPromise = lookupLegacyFarmOfUser(fdm, session.principal_id)

    return {
      calendar: params.calendar,
      result: resultPromise,
    }
  } catch (err) {
    throw handleLoaderError(err)
  }
}

export default function ImportFromPortalLookupPage() {
  const loaderData = useLoaderData<typeof loader>()
  return (
    <>
      <FarmTitle
        title="Importeer uit NMI Portal"
        description={`NMI Portal is niet meer beschikbaar sinds 2027. U kunt hier uw bedrijf vanuit importeren naar ${clientConfig.name}.`}
      />
      <LookupResult
        calendar={loaderData?.calendar ?? "2027"}
        result={loaderData?.result ?? Promise.resolve({ result: "none" })}
      />
    </>
  )
}
