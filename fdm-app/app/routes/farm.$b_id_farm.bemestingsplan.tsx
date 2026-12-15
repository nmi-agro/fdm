import { redirect } from "react-router"
import { Route } from "./+types/farm.$b_id_farm.bemestingsplan"

/** The fertilizer plans moved to "Rapporten"; old links and bookmarks keep working. */
export function loader({ params }: Route.LoaderArgs) {
  return redirect(`/farm/${params.b_id_farm}/reports`, 301)
}
