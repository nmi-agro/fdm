import { redirect } from "react-router"
import { Route } from "./+types/farm.$b_id_farm.bemestingsplan_.$p_id_plan"

/** A fertilizer plan is now a report; the plan ID is the report ID. */
export function loader({ params }: Route.LoaderArgs) {
  return redirect(`/farm/${params.b_id_farm}/reports/${params.p_id_plan}`, 301)
}
