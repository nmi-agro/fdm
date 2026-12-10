import { data, redirect } from "react-router"
import { redirectWithWarning } from "remix-toast"
import { getPlanNextPath } from "~/components/blocks/plan-next/steps"
import { getSession } from "~/lib/auth.server"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { resolveSeasonPlanTarget } from "~/lib/season-plan-progress.server"
import type { Route } from "./+types/farm.$b_id_farm.plan-next"

/**
 * Entry point of the season planning wizard, for links that do not know the year: opens the
 * wizard in the year the farm can plan, or goes back to the farm when there is nothing to plan
 * from yet.
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400, statusText: "Farm ID is required" })
    }
    const session = await getSession(request)
    const target = await resolveSeasonPlanTarget(fdm, session.principal_id, b_id_farm)
    if (!target) {
      return redirectWithWarning(
        `/farm/${b_id_farm}`,
        "Er zijn nog geen percelen met gewassen om een seizoen op te baseren. Voeg eerst percelen en gewassen toe.",
      )
    }
    return redirect(getPlanNextPath(b_id_farm, target.targetYear))
  } catch (error) {
    throw handleLoaderError(error)
  }
}
