import type { LoaderFunctionArgs } from "react-router"
import type { PortalImportCheckResult } from "~/components/blocks/portal-import/run-import"
import { getSession } from "~/lib/auth.server"
import { isSupportedYear } from "~/lib/calendar"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  assertPortalImportConfigured,
  getFarmSource,
  getLookupRefusal,
  importLegacyFarmOfUser,
  lookupLegacyFarmOfUser,
  prepareImportSteps,
} from "~/lib/portal-import.server"

const GENERIC_ERROR = "Het controleren is mislukt. Probeer het later opnieuw."

/**
 * API route: the fields and years of the user's NMI Portal farm with mowings or grazings but no
 * grassland in the BRP, and the number of grazings without a number of animals, to ask the user about
 * before the import. Nothing is imported.
 *
 * A resource route that the page loads after it renders, because the export and the BRP crops of a
 * large farm take a while. The `calendar` search parameter is the last year that gets a crop. The
 * answer holds no identifiers of the export, only keys to send back to the import.
 */
export async function loader({ request }: LoaderFunctionArgs): Promise<PortalImportCheckResult> {
  let principal_id: string
  try {
    assertPortalImportConfigured()
    principal_id = (await getSession(request)).principal_id
  } catch (err) {
    throw handleLoaderError(err)
  }

  try {
    const calendar = Number(new URL(request.url).searchParams.get("calendar"))
    if (!isSupportedYear(calendar)) return { result: "error", error: "Ongeldig jaar" }

    const refusal = getLookupRefusal(await lookupLegacyFarmOfUser(fdm, principal_id))
    if (refusal !== undefined) return { result: "error", error: refusal }

    const exported = await importLegacyFarmOfUser(fdm, principal_id)
    if (exported.result === "error") {
      return { result: "error", error: exported.error || GENERIC_ERROR }
    }
    const { steps } = exported.data
    const b_id_farm_source = getFarmSource(steps)
    if (!b_id_farm_source) {
      return { result: "error", error: "Er is geen bedrijf gevonden om te importeren." }
    }

    const { conflicts, failedFields, grazingsWithoutCount } = await prepareImportSteps(
      fdm,
      principal_id,
      b_id_farm_source,
      steps,
      calendar,
    )
    return {
      result: "checked",
      failedFields,
      grazingsWithoutCount,
      // Without `b_id_source`: the ids of an export stay on the server
      conflicts: conflicts
        .map(({ key, b_name, year, b_lu_name, mowings, grazings }) => ({
          key,
          b_name,
          year,
          b_lu_name,
          mowings,
          grazings,
        }))
        .sort(
          (a, b) =>
            (a.b_name ?? "").localeCompare(b.b_name ?? "", "nl", { numeric: true }) ||
            a.year - b.year,
        ),
    }
  } catch (err) {
    await handleActionError(err)
    return { result: "error", error: GENERIC_ERROR }
  }
}
