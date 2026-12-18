import type { LoaderFunctionArgs } from "react-router"
import { getSession } from "~/lib/auth.server"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  assertPortalImportConfigured,
  captureLookup,
  lookupLegacyFarmOfUser,
} from "~/lib/portal-import.server"

/**
 * Summary of the user's NMI Portal farm, for offering the import. Only a farm that can be imported
 * comes with its summary; the other results carry no details, such as an error message.
 */
export type PortalImportOfferLookup =
  | {
      result: "found"
      farm: {
        b_name_farm: string | null
        b_years_farm: number[]
        counts: {
          fields: number
          cultivations: number
          fertilizer_applications: number
          measures: number
        }
      }
    }
  | { result: "none" | "already_imported" | "not_enabled" | "in_progress" | "error" }

/**
 * API route: whether the user has an NMI Portal farm to import.
 *
 * A resource route instead of part of the page loaders, because those pages are prefetched and
 * their loaders only read the database; the pages load this after they render.
 */
export async function loader({ request }: LoaderFunctionArgs): Promise<PortalImportOfferLookup> {
  try {
    assertPortalImportConfigured()
    const session = await getSession(request)
    const lookup = await lookupLegacyFarmOfUser(fdm, session.principal_id)
    captureLookup(session.principal_id, "offer", lookup)
    if (lookup.result !== "found") {
      return { result: lookup.result }
    }
    const { b_name_farm, b_years_farm, counts } = lookup.farm
    return {
      result: "found",
      farm: {
        b_name_farm,
        b_years_farm,
        counts: {
          fields: counts.fields,
          cultivations: counts.cultivations,
          fertilizer_applications: counts.fertilizer_applications,
          measures: counts.measures,
        },
      },
    }
  } catch (err) {
    throw handleLoaderError(err)
  }
}
