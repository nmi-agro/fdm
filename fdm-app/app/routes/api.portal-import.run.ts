import type { ActionFunctionArgs } from "react-router"
import { z } from "zod"
import { PortalImportFarmDetailsSchema } from "~/components/blocks/portal-import/farm-details"
import {
  MAX_GRAZING_COUNT,
  PORTAL_IMPORT_KINDS,
  type PortalImportEvent,
} from "~/components/blocks/portal-import/run-import"
import { captureEvent } from "~/lib/analytics.server"
import { getSession } from "~/lib/auth.server"
import { isSupportedYear } from "~/lib/calendar"
import { handleActionError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  assertPortalImportConfigured,
  finishPortalImport,
  getErrorCode,
  getFarmSource,
  getLookupRefusal,
  getPortalImportInvitations,
  IN_PROGRESS_MESSAGE,
  importLegacyFarmOfUser,
  lookupLegacyFarmOfUser,
  type PortalImportProgress,
  prepareImportSteps,
  runImportSteps,
  startPortalImport,
  summarizePortalImport,
  withFarmDetails,
} from "~/lib/portal-import.server"

const GENERIC_ERROR = "Het importeren is mislukt. Probeer het later opnieuw."

/** Body of the request, see `PortalImportRequest`. */
const RequestSchema = z.object({
  details: PortalImportFarmDetailsSchema,
  calendar: z.coerce.number().refine(isSupportedYear),
  grassland: z.array(z.string()).default([]),
  grazingCount: z.int().min(1).max(MAX_GRAZING_COUNT).optional(),
})

/**
 * Stage of the import at which it stopped, in the `portal_import_failed` event:
 *
 * - `invalid_request`: the farm details or the calendar year of the request are not valid.
 * - `refused`: the farm can't be imported (not found, already imported, running, not enabled or
 *   the lookup failed); `error_code` is the lookup result.
 * - `export`: the export of the farm failed.
 * - `no_farm`: the export has no farm that can be imported.
 * - `import`: running the steps failed; nothing was imported.
 * - `unexpected`: another error.
 */
type FailedStage = "invalid_request" | "refused" | "export" | "no_farm" | "import" | "unexpected"

/**
 * API route: import the legacy NMI Portal farm of the user.
 *
 * This is a resource route instead of the action of the review page because an action answers
 * once, and the import of a large farm takes a while. The route streams its progress as NDJSON
 * (one {@link PortalImportEvent} per line), so the page can show a progress bar.
 *
 * The request body (`PortalImportRequest`) holds the farm details the user confirmed, which replace
 * those of NMI Portal, and the calendar year. The cultivations are the BRP crops of each field up to
 * that year, not those of NMI Portal; a failed lookup is reported and leaves the field without
 * crops, but does not fail the import. The `grassland` keys come from `/api/portal-import/check`:
 * the fields and years that were grassland after all. In the others, the mowings and grazings
 * without grassland are left out. The grazings without a number of animals get the `grazingCount` of
 * the user, or are left out.
 *
 * When the user leaves the page, the stream closes but the import still runs to its end. While it
 * runs, a second request of the same user is refused, so a reload doesn't import the farm twice.
 *
 * PostHog events, without personal data: `portal_import_started` when the export is requested,
 * `portal_import_completed` with the counts of the import and `portal_import_failed` with the
 * stage and an error code.
 */
export async function action({ request }: ActionFunctionArgs) {
  assertPortalImportConfigured()
  const session = await getSession(request)
  const principal_id = session.principal_id
  const body = RequestSchema.safeParse(await request.json().catch(() => undefined))

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true
      const send = (event: PortalImportEvent) => {
        if (!open) return
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        } catch {
          // The browser closed the connection; the import goes on without reporting.
          open = false
        }
      }

      // Only whole percentages are sent, so a farm with thousands of steps sends at most 100 lines.
      let lastProgress = ""
      const sendProgress = ({ phase, completed, total }: PortalImportProgress) => {
        const percentage = total > 0 ? Math.floor((completed / total) * 100) : 100
        const key = `${phase}:${percentage}`
        if (key === lastProgress) return
        lastProgress = key
        send({ type: "progress", phase, completed, total })
      }

      const fail = (stage: FailedStage, error_code: string, error: string) => {
        captureEvent(principal_id, "portal_import_failed", { stage, error_code })
        send({ type: "error", error })
      }

      let started = false
      try {
        send({ type: "export" })
        if (!body.success) {
          fail(
            "invalid_request",
            "invalid_request",
            "De bedrijfsgegevens zijn niet geldig. Controleer ze en probeer het opnieuw.",
          )
          return
        }
        const { details, calendar, grassland, grazingCount } = body.data

        // Also checked here, not only on the review page: a farm is imported only once.
        const lookup = await lookupLegacyFarmOfUser(fdm, principal_id)
        const refusal = getLookupRefusal(lookup)
        if (refusal !== undefined) {
          fail("refused", lookup.result, refusal)
          return
        }
        // Two requests can both find the farm before either has claimed it; only one may run.
        started = startPortalImport(principal_id)
        if (!started) {
          fail("refused", "in_progress", IN_PROGRESS_MESSAGE)
          return
        }

        const startedAt = Date.now()
        captureEvent(principal_id, "portal_import_started", {
          calendar: String(calendar),
          has_kvk: details.b_businessid_farm !== null,
          has_address: details.b_address_farm !== null,
          has_postalcode: details.b_postalcode_farm !== null,
        })

        const importResult = await importLegacyFarmOfUser(fdm, principal_id, grazingCount)
        if (importResult.result === "error") {
          fail("export", importResult.code, importResult.error || GENERIC_ERROR)
          return
        }

        const { steps, invitationSuggestions } = importResult.data
        const b_id_farm_source = getFarmSource(steps)
        if (!b_id_farm_source) {
          fail("no_farm", "no_farm", "Er is geen bedrijf gevonden om te importeren.")
          return
        }

        const prepared = await prepareImportSteps(
          fdm,
          principal_id,
          b_id_farm_source,
          steps,
          calendar,
          { grassland: new Set(grassland), onProgress: sendProgress },
        )
        const portalFarm = prepared.steps.find((s) => s.functionName === "addFarm")
        const portalName =
          portalFarm?.functionName === "addFarm" ? portalFarm.arguments.b_name_farm : null
        const finalSteps = withFarmDetails(prepared.steps, b_id_farm_source, details)

        const runResult = await runImportSteps(fdm, principal_id, finalSteps, sendProgress)
        if (runResult.result === "error") {
          fail("import", runResult.code, runResult.error)
          return
        }
        const { b_id_farm } = runResult

        // The export as received: revalidation clears the links of rejected children.
        const summary = {
          ...summarizePortalImport(b_id_farm_source, steps, runResult.imported),
          failedFields: prepared.failedFields,
        }
        const invitations = getPortalImportInvitations(invitationSuggestions, session.user.email)

        captureEvent(principal_id, "portal_import_completed", {
          b_id_farm,
          calendar: String(calendar),
          duration_ms: Date.now() - startedAt,
          ...Object.fromEntries(
            PORTAL_IMPORT_KINDS.flatMap((kind) => [
              [`imported_${kind}`, summary.imported[kind]],
              [`skipped_${kind}`, summary.skipped[kind]],
            ]),
          ),
          crops_failed: summary.failedFields,
          grassland_conflicts: prepared.conflicts.length,
          grassland_confirmed: prepared.conflicts.filter(({ key }) => grassland.includes(key))
            .length,
          invitation_suggestions: invitations.length,
          has_kvk: details.b_businessid_farm !== null,
          has_address: details.b_address_farm !== null,
          name_changed: portalName !== details.b_name_farm,
        })

        send({
          type: "done",
          b_id_farm,
          summary,
          invitations,
        })
      } catch (err) {
        await handleActionError(err)
        fail("unexpected", getErrorCode(err), GENERIC_ERROR)
      } finally {
        if (started) finishPortalImport(principal_id)
        if (open) controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  })
}
