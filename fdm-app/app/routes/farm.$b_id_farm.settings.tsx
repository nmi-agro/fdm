import { checkPermission, getFarm, getFarms } from "@nmi-agro/fdm-core"
import { cn } from "cn"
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
import { FarmSettingsAside } from "~/components/blocks/farm-settings/aside"
import { FarmSettingsNav } from "~/components/blocks/farm-settings/nav"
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

/** The description under the title "Instellingen", on the overview and on every settings page. */
const SETTINGS_DESCRIPTION = "De gegevens en kenmerken van het bedrijf, en wie er toegang heeft."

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
export async function loader({ request, params, url }: LoaderFunctionArgs) {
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

    // The farm, the farms of the header, and whether the menu offers "Bedrijf verwijderen"
    const [farm, farms, canWrite] = await Promise.all([
      getFarm(fdm, session.principal_id, b_id_farm),
      getFarms(fdm, session.principal_id),
      checkPermission(fdm, "farm", "write", b_id_farm, session.principal_id, url.pathname, false),
    ])
    if (!farm) {
      throw data("not found: b_id_farm", {
        status: 404,
        statusText: "not found: b_id_farm",
      })
    }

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
      canWrite: !!canWrite,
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
 * Every page has the title "Instellingen" and the settings menu, grouped like the overview. A
 * settings page shows its own heading above its content, from its route `handle`, and a page with
 * background to it (`settingsPage.aside`) gets a side column.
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
      {/* One width for the title and the settings, so the rule under the title ends where the content ends */}
      {/* A container: the menu goes beside the page when the settings get room for both, whether
          the app sidebar is open or not */}
      <div className="@container max-w-7xl">
        <FarmTitle
          title="Instellingen"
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
          description={SETTINGS_DESCRIPTION}
        />
        {/* The menu beside the open page from 56rem of room (a content column of about 36rem),
            above it below that. A page with background to it (Toegang) gets a column of its own
            on the right from 72rem; below that the background follows the page. */}
        <div
          className={cn(
            "grid gap-6 px-4 pb-10 md:px-8 @4xl:grid-cols-[13rem_minmax(0,1fr)] @4xl:gap-10",
            page.aside && "@6xl:grid-cols-[13rem_minmax(0,1fr)_20rem]",
          )}
        >
          <FarmSettingsNav b_id_farm={loaderData.b_id_farm} canWrite={loaderData.canWrite} />
          <div className="min-w-0">
            {page.isOverview ? null : (
              // A new page gets a new heading, so a translated heading is replaced, not patched
              <div key={page.title} className="mb-6 space-y-1">
                <h3 className="text-lg font-semibold">{page.title}</h3>
                <p className="text-muted-foreground text-sm text-pretty">{page.description}</p>
              </div>
            )}
            <Outlet />
          </div>
          <FarmSettingsAside className="@4xl:col-start-2 @6xl:sticky @6xl:top-6 @6xl:col-start-3 @6xl:row-start-1 @6xl:self-start" />
        </div>
        <Toaster />
      </div>
    </PageContainer>
  )
}
