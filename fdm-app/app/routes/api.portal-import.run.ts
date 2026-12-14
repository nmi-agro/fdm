import type { ActionFunctionArgs } from "react-router"
import { revalidateImportSteps } from "@nmi-agro/fdm-portal-import"
import type { PortalImportEvent } from "~/components/blocks/portal-import/run-import"
import { getSession } from "~/lib/auth.server"
import { handleActionError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  assertPortalImportConfigured,
  autofixImportFarmSteps,
  finishPortalImport,
  getLookupRefusal,
  IN_PROGRESS_MESSAGE,
  importLegacyFarmOfUser,
  lookupLegacyFarmOfUser,
  type PortalImportProgress,
  runImportSteps,
  startPortalImport,
  summarizePortalImport,
} from "~/lib/portal-import.server"

const GENERIC_ERROR = "Het importeren is mislukt. Probeer het later opnieuw."

/**
 * API route: import the legacy NMI Portal farm of the user.
 *
 * This is a resource route instead of the action of the review page because an action answers
 * once, and the import of a large farm takes a while. The route streams its progress as NDJSON
 * (one {@link PortalImportEvent} per line), so the page can show a progress bar.
 *
 * When the user leaves the page, the stream closes but the import still runs to its end. While it
 * runs, a second request of the same user is refused, so a reload doesn't import the farm twice.
 */
export async function action({ request }: ActionFunctionArgs) {
  assertPortalImportConfigured()
  const session = await getSession(request)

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
      let lastPercentage = -1
      const sendProgress = ({ phase, completed, total }: PortalImportProgress) => {
        const percentage = total > 0 ? Math.floor((completed / total) * 100) : 100
        if (percentage === lastPercentage) return
        lastPercentage = percentage
        send({ type: "progress", phase, completed, total })
      }

      let started = false
      try {
        send({ type: "export" })
        // Also checked here, not only on the review page: a farm is imported only once.
        const lookup = await lookupLegacyFarmOfUser(fdm, session.principal_id)
        const refusal = getLookupRefusal(lookup)
        if (refusal !== undefined) {
          send({ type: "error", error: refusal })
          return
        }
        // Two requests can both find the farm before either has claimed it; only one may run.
        started = startPortalImport(session.principal_id)
        if (!started) {
          send({ type: "error", error: IN_PROGRESS_MESSAGE })
          return
        }

        const importResult = await importLegacyFarmOfUser(fdm, session.principal_id)
        if (importResult.result === "error") {
          send({ type: "error", error: importResult.error || GENERIC_ERROR })
          return
        }

        const { steps } = importResult.data
        const addFarmStep = steps.find(
          (s) => s.functionName === "addFarm" && s.status !== "invalid",
        )
        const b_id_farm_source =
          addFarmStep?.functionName === "addFarm"
            ? addFarmStep.arguments.b_id_farm_source
            : undefined
        if (!b_id_farm_source) {
          send({ type: "error", error: "Er is geen bedrijf gevonden om te importeren." })
          return
        }

        const correctedSteps = await revalidateImportSteps(fdm, session.principal_id, steps)

        const finalSteps = autofixImportFarmSteps(b_id_farm_source, correctedSteps)

        const runResult = await runImportSteps(fdm, session.principal_id, finalSteps, sendProgress)
        if (runResult.result === "error") {
          send({ type: "error", error: runResult.error })
          return
        }

        send({
          type: "done",
          b_id_farm: runResult.b_id_farm,
          // The export as received: revalidation clears the links of rejected children.
          summary: summarizePortalImport(b_id_farm_source, steps, runResult.imported),
        })
      } catch (err) {
        await handleActionError(err)
        send({ type: "error", error: GENERIC_ERROR })
      } finally {
        if (started) finishPortalImport(session.principal_id)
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
