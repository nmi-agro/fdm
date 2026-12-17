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
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
// FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
// import { FarmVerificationInfo } from "~/components/blocks/farm/farm-verification-info"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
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
import { useCalendarStore } from "~/store/calendar"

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
 * Loads farm details, farm options, and sidebar navigation items for a given farm.
 *
 * Retrieves the farm identifier from the route parameters, validates it, and uses the user's session from the request to
 * fetch the corresponding farm details. It also retrieves all farms associated with the user, mapping them into simplified
 * farm options. Additionally, it constructs sidebar page items for navigating to farm properties, access settings, and deletion.
 *
 * @param params - Route parameters; must include a valid `b_id_farm`.
 * @returns An object containing the farm details, the farm identifier, an array of farm options, and an array of sidebar page items.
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

    // Create the items for sidebar page
    const sidebarPageItems = [
      {
        to: `/farm/${b_id_farm}/settings`,
        title: "Overzicht",
        end: true,
      },
      {
        to: `/farm/${b_id_farm}/settings/properties`,
        title: "Gegevens",
      },
      {
        to: `/farm/${b_id_farm}/settings/derogation`,
        title: "Derogatie",
      },
      {
        to: `/farm/${b_id_farm}/settings/organic-certification`,
        title: "Bio-certificaat",
      },
      {
        to: `/farm/${b_id_farm}/settings/grazing-intention`,
        title: "Beweiding",
      },
      {
        to: `/farm/${b_id_farm}/settings/access`,
        title: "Toegang",
      },
      {
        to: `/farm/${b_id_farm}/settings/delete`,
        title: "Verwijderen",
      },
    ]

    // Return user information from loader
    return {
      farm: farm,
      b_id_farm: b_id_farm,
      farmOptions: farmOptions,
      // FARM_VERIFICATION_HIDDEN: re-enable when farmers can verify their own farm
      // farmVerification,
      sidebarPageItems: sidebarPageItems,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * Renders the layout for managing farm settings.
 *
 * This component displays a sidebar that includes the farm header, navigation options, and a link to farm fields.
 * It also renders a main section containing the farm title, description, nested routes via an Outlet, and a notification toaster.
 */
export default function FarmContentBlock() {
  const loaderData = useLoaderData<typeof loader>()

  const calendar = useCalendarStore((state) => state.calendar)

  return (
    <PageContainer>
      <Header
        action={{
          to: `/farm/${loaderData.b_id_farm}/${calendar}/field`,
          label: "Naar percelen",
          disabled: false,
        }}
      >
        <HeaderFarm b_id_farm={loaderData.b_id_farm} farmOptions={loaderData.farmOptions} />
      </Header>
      <div>
        <FarmTitle
          title={"Instellingen"}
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
          description={"Beheer de instellingen van je bedrijf."}
        />
        <FarmContent sidebarItems={loaderData.sidebarPageItems}>
          <Outlet />
        </FarmContent>
        <Toaster />
      </div>
    </PageContainer>
  )
}
