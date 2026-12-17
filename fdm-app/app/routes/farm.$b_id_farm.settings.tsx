import { getFarm, getFarms } from "@nmi-agro/fdm-core"
// FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
// import { BadgeCheck } from "lucide-react"
import {
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  Outlet,
  useLoaderData,
} from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { useFarmSettingsPage } from "~/components/blocks/farm-settings/page"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
// FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
// import { FarmVerificationInfo } from "~/components/blocks/farm/farm-verification-info"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { HeaderFarmSettings } from "~/components/blocks/header/farm-settings"
// FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
// import { Badge } from "~/components/ui/badge"
import { PageContainer } from "~/components/custom/page-container"
import { Toaster } from "~/components/ui/sonner"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
// FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
// import { getFarmVerificationStatus } from "~/lib/farm-verification.server"
import { fdm } from "~/lib/fdm.server"

// Meta

export const handle: HelpHandle = { help: "bedrijfsinstellingen" }

export const meta: MetaFunction = () => {
  return [
    { title: `Instellingen - Bedrijf | ${clientConfig.name}` },
    {
      name: "description",
      content: "Bekijk en bewerk de instellingen van je bedrijf.",
    },
  ]
}

/**
 * Loads the farm and the farm options of the header for the farm settings.
 *
 * Retrieves the farm identifier from the route parameters, validates it, and uses the user's session from the request to
 * fetch the corresponding farm details. It also retrieves all farms associated with the user, mapping them into simplified
 * farm options.
 *
 * @param params - Route parameters; must include a valid `b_id_farm`.
 * @returns An object containing the farm details, the farm identifier and an array of farm options.
 *
 * @throws {Response} If `b_id_farm` is missing from the parameters.
 * @throws {Response} If no farm matches the provided `b_id_farm`.
 * @throws {Response} If no farms associated with the user are found.
 */
export async function loader({ request, params }: LoaderFunctionArgs) {
  try {
    // Get the farm id
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("invalid: b_id_farm", {
        status: 400,
        statusText: "invalid: b_id_farm",
      })
    }

    // Get the session
    const session = await getSession(request)

    // Get details of farm
    const farm = await getFarm(fdm, session.principal_id, b_id_farm)
    if (!farm) {
      throw data("not found: b_id_farm", {
        status: 404,
        statusText: "not found: b_id_farm",
      })
    }

    // Get a list of possible farms of the user
    const farms = await getFarms(fdm, session.principal_id)
    if (!farms || farms.length === 0) {
      throw data("not found: farms", {
        status: 404,
        statusText: "not found: farms",
      })
    }

    const farmOptions = farms.map((farm) => {
      return {
        b_id_farm: farm.b_id_farm,
        b_name_farm: farm.b_name_farm,
      }
    })
    // FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
    // const farmVerification = await getFarmVerificationStatus(fdm, session.principal_id, b_id_farm)

    // Return user information from loader
    return {
      farm: farm,
      b_id_farm: b_id_farm,
      farmOptions: farmOptions,
      // FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
      // farmVerification,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * Renders the layout of the farm settings: the overview and one page per setting.
 *
 * The breadcrumb ("Instellingen" and the open page) and the overview lead between the pages, so
 * there is no menu of its own. The title block shows the open page, from its route `handle`.
 */
export default function FarmContentBlock() {
  const loaderData = useLoaderData<typeof loader>()
  const page = useFarmSettingsPage()

  return (
    <PageContainer>
      <Header action={undefined}>
        <HeaderFarm b_id_farm={loaderData.b_id_farm} farmOptions={loaderData.farmOptions} />
        <HeaderFarmSettings b_id_farm={loaderData.b_id_farm} />
      </Header>
      {/* One reading width for the title and the page, so the rule under the title ends where the content ends */}
      <div className="max-w-4xl">
        <FarmTitle
          // A new page gets a new title block, so a translated title is replaced, not patched
          key={page.title}
          title={page.title}
          // FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
          // description={
          //   "Beheer de instellingen van je bedrijf. Dit bedrijf raakt geverifieerd zodra je met eHerkenning minimaal één perceel ophaalt bij RVO en het KvK-nummer overeenkomt."
          // }
          // rightNode={
          //   loaderData.farmVerification.isVerified ? (
          //     <Badge
          //       variant="outline"
          //       className="flex items-center gap-1 border-green-600 text-green-700"
          //     >
          //       <BadgeCheck className="h-4 w-4" />
          //       {loaderData.farmVerification.latest
          //         ? `Laatst geverifieerd door ${loaderData.farmVerification.latest.display_name}`
          //         : "Geverifieerd"}
          //       <FarmVerificationInfo className="ml-0.5" />
          //     </Badge>
          //   ) : undefined
          // }
          description={page.description}
        />
        <div className="px-4 pb-10 md:px-8">
          <Outlet />
        </div>
        <Toaster />
      </div>
    </PageContainer>
  )
}
