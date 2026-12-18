import { AdvisedFarmer, AdvisorRequest } from "@nmi-agro/fdm-portal-import"
import { useLoaderData } from "react-router"
import z from "zod"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { AdvisedFarmerList } from "~/components/blocks/portal-import/advised-farmer"
import { getSession } from "~/lib/auth.server"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { extractFormValuesFromRequest } from "~/lib/form"
import { Route } from "./+types/user.settings.portal-advice._index"

export async function loader({ request }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const advisedFarmers: AdvisedFarmer[] = getAdvisedFarmersOfUser(session.principal_id)

    return {
      advisedFarmers: advisedFarmers,
    }
  } catch (err) {
    throw handleLoaderError(err)
  }
}

const LookupReference = z
  .string("lookup_reference moet een string zijn")
  .min(1, "lookup_reference kan niet blank zijn")
const ActionSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("invite_single"),
    lookup_reference: LookupReference,
  }),
])
export async function action({ request }: Route.ActionArgs) {
  try {
    const session = await getSession(request)
    const formValues = await extractFormValuesFromRequest(request, ActionSchema)

    if (formValues.intent === "invite_single") {
      return inviteFarmerByLookupReference(
        session.principal_id,
        formValues.lookup_reference,
      ) as AdvisorRequest
    }
  } catch (err) {
    throw handleActionError(err)
  }
}

export default function PortalAdvicePage() {
  const { advisedFarmers } = useLoaderData<typeof loader>()
  // within UserShell
  return (
    <>
      <FarmTitle title="Profiel" description="Boers die advies gekregen van u in NMI Portal" />
      <AdvisedFarmerList farmers={advisedFarmers} />
    </>
  )
}
