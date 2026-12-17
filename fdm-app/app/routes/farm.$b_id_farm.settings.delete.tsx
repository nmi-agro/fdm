import {
  getFarm,
  getSoilAnalysesForFarm,
  getSoilImages,
  isAllowedToDeleteFarm,
  removeFarm,
  removeSoilImage,
} from "@nmi-agro/fdm-core"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  useLoaderData,
  useNavigation,
} from "react-router"
import { redirectWithSuccess } from "remix-toast"
import type { FarmSettingsHandle } from "~/components/blocks/farm-settings/page"
import { FarmDeleteDialog } from "~/components/blocks/farm/delete"
import { deleteObject } from "~/integrations/gcs.server"
import { captureEvent } from "~/lib/analytics.server"
import { getSession } from "~/lib/auth.server"
import { isBcsAnalysis } from "~/lib/bcs"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"

export const handle: FarmSettingsHandle = {
  settingsPage: {
    title: "Bedrijf verwijderen",
    description: "Verwijder het bedrijf met al zijn gegevens.",
  },
}

// Meta
export const meta: MetaFunction = () => {
  return [
    {
      title: `Verwijderen - Instellingen - Bedrijf | ${clientConfig.name}`,
    },
    {
      name: "description",
      content: "Verwijder de gegevens van je bedrijf.",
    },
  ]
}

/**
 * Loads farm details using the farm ID from route parameters.
 *
 * This function validates that the farm ID is provided. It then retrieves the current session to obtain the
 * user's principal ID and uses this information to fetch the corresponding farm details. If the farm ID is missing or if the
 * farm is not found, it throws an error with the appropriate HTTP status code. Errors encountered during processing are handled
 * by a centralized error handler.
 *
 * @throws {Response} When the farm ID is missing, or if the farm is not found.
 *
 * @returns An object containing the farm details.
 */
export async function loader({ request, params }: LoaderFunctionArgs) {
  try {
    // Get the farm id
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", {
        status: 400,
        statusText: "Farm ID is required",
      })
    }

    // Get the session
    const session = await getSession(request)

    // Get details of farm
    const farm = await getFarm(fdm, session.principal_id, b_id_farm)
    if (!farm) {
      throw data("Farm is not found", {
        status: 404,
        statusText: "Farm is not found",
      })
    }

    // Check if user is allowed to delete farm
    let canDeleteFarm = await isAllowedToDeleteFarm(fdm, session.principal_id, b_id_farm)
    // Add temporary workaround (until implemented in fdm-core) so that advisors are not able to delete a farm
    if (canDeleteFarm && farm.roles.find((role) => role.role === "advisor")) {
      canDeleteFarm = false
    }

    // Return farm information from loader
    return {
      farm: farm,
      canDeleteFarm: canDeleteFarm,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function FarmSettingsDeleteBlock() {
  const { farm, canDeleteFarm } = useLoaderData<typeof loader>()

  const navigation = useNavigation()
  const isSubmitting =
    navigation.state !== "idle" && navigation.formMethod?.toLowerCase() === "delete"
  return (
    // The warning and the button that acts on it in one block; the button drops below on a phone
    <div className="border-destructive/30 flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
      <p key={canDeleteFarm ? "can" : "cannot"} className="max-w-prose text-sm text-pretty">
        {canDeleteFarm
          ? `Dit verwijdert het bedrijf "${farm.b_name_farm ?? ""}" met alle percelen, gewassen, bemestingen, bodemanalyses en oogsten. Dit kunt u niet ongedaan maken.`
          : "Alleen de eigenaar kan dit bedrijf verwijderen."}
      </p>
      {canDeleteFarm ? (
        <div className="shrink-0">
          <FarmDeleteDialog farmName={farm.b_name_farm || ""} isSubmitting={isSubmitting} />
        </div>
      ) : null}
    </div>
  )
}

/**
 * Handles the deletion of a farm.
 *
 * This action function retrieves the farm ID from the request parameters,
 * validates its presence, and then calls the `removeFarm` function from `@nmi-agro/fdm-core`
 * to delete the specified farm and all its associated data.
 *
 * Upon successful deletion, the user is redirected to the farm overview page.
 * Errors during the process are caught and handled by `handleLoaderError`.
 *
 * @param {ActionFunctionArgs} { request, params } - The Remix action function arguments.
 * @returns {Promise<Response>} A promise that resolves to a redirect response or throws an error.
 */
export async function action({ request, params }: ActionFunctionArgs) {
  try {
    // Get the farm id
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", {
        status: 400,
        statusText: "Farm ID is required",
      })
    }

    // Get the session
    const session = await getSession(request)

    // Server-side permission check (mirror loader logic)
    const farm = await getFarm(fdm, session.principal_id, b_id_farm)
    let canDeleteFarm = await isAllowedToDeleteFarm(fdm, session.principal_id, b_id_farm)
    // Temporary workaround: advisors may not delete farms
    if (canDeleteFarm && farm.roles.find((role) => role.role === "advisor")) {
      canDeleteFarm = false
    }
    if (!canDeleteFarm) {
      throw data("Forbidden", { status: 403, statusText: "Forbidden" })
    }

    // Clean up GCS objects for all fields in the farm before removing from DB
    const soilAnalysesByField = await getSoilAnalysesForFarm(fdm, session.principal_id, b_id_farm)
    await Promise.all(
      [...soilAnalysesByField.values()].flat().map(async (analysis) => {
        if (isBcsAnalysis(analysis)) {
          const images = await getSoilImages(fdm, session.principal_id, analysis.b_id_sampling)
          await Promise.all(
            images.map((image) =>
              removeSoilImage(fdm, session.principal_id, image.a_id_image, deleteObject),
            ),
          )
        }

        if (analysis.a_file_path) {
          await deleteObject(analysis.a_file_path)
        }
      }),
    )

    // Remove the farm
    await removeFarm(fdm, session.principal_id, b_id_farm)

    captureEvent(session.principal_id, "farm_deleted", { b_id_farm })

    // Redirect to the farm overview page after successful deletion
    return redirectWithSuccess("/farm", "Bedrijf is verwijderd")
  } catch (error) {
    throw handleLoaderError(error)
  }
}
