import { checkPermission } from "@nmi-agro/fdm-core"
import { data, type LoaderFunctionArgs } from "react-router"
import { getSession } from "~/lib/auth.server"
import { getCalendar, getCalendarSelection, getTimeframe } from "~/lib/calendar"
import { handleLoaderError } from "~/lib/error"
import { getDashboardBlock, isDashboardBlock } from "~/lib/farm-dashboard-blocks.server"
import { fdm } from "~/lib/fdm.server"

/**
 * Resource route with one calculated block of the farm dashboard (usage norms, nutrient advice,
 * balances, soil, mineralization or reports).
 *
 * The dashboard loads every block with a fetcher after it renders, so its own loader only reads
 * the database and the farm link can be prefetched without starting calculations. A failed
 * calculation returns a block with an error status; only a missing farm or missing access throws.
 */
export async function loader({ params, request }: LoaderFunctionArgs) {
  try {
    const { b_id_farm, block } = params
    if (!b_id_farm) {
      throw data("missing: b_id_farm", { status: 400, statusText: "missing: b_id_farm" })
    }
    if (!block || !isDashboardBlock(block)) {
      throw data("invalid: block", { status: 404, statusText: "invalid: block" })
    }
    // The blocks are about one year: "all" or a year the app does not offer is no valid input
    const calendar = getCalendar(params)
    if (!getCalendarSelection().includes(calendar)) {
      throw data("invalid: calendar", { status: 400, statusText: "invalid: calendar" })
    }
    const session = await getSession(request)
    // The blocks turn a failed calculation into an error status, so access is checked first and
    // a user without access gets a 403 instead of an error block
    await checkPermission(
      fdm,
      "farm",
      "read",
      b_id_farm,
      session.principal_id,
      "routes/farm.$b_id_farm.$calendar.dashboard.$block",
    )
    return await getDashboardBlock(block, {
      principal_id: session.principal_id,
      b_id_farm,
      calendar,
      timeframe: getTimeframe(params),
    })
  } catch (error) {
    throw handleLoaderError(error)
  }
}
