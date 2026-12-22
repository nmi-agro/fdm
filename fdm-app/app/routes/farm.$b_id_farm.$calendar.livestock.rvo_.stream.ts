import { getFarm } from "@nmi-agro/fdm-core"
import { data, type LoaderFunctionArgs } from "react-router"
import { parseRvoToken, rvoTokenCookie } from "~/integrations/rvo.server"
import { getSession } from "~/lib/auth.server"
import { getCalendar } from "~/lib/calendar"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  type AnimalImportFetchResult,
  assertCanImportAnimals,
  fetchAnimalImportReview,
  getAnimalFetch,
  getAnimalImportYear,
} from "~/lib/rvo-animal-import.server"
import { describeRvoMaintenance } from "~/lib/rvo-maintenance"
import { getRvoMaintenance } from "~/lib/rvo-maintenance.server"

/**
 * Fetches the animals of a farm from I&R as server-sent events, so the page can show how far the
 * request is: `progress` events while it runs, then one `result` event with the review or the
 * error, after which the stream closes.
 *
 * The eHerkenning token is used once, as on the fields page: the response clears its cookie. The
 * page opens one stream per visit (see `useAnimalImportStream`).
 */
export async function loader({ request, params }: LoaderFunctionArgs) {
  let b_id_farm: string
  let principal_id: string
  let year: number
  let kvkNumber: string | null
  try {
    if (!params.b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }
    b_id_farm = params.b_id_farm
    year = getAnimalImportYear(getCalendar(params))
    const session = await getSession(request)
    principal_id = session.principal_id
    await assertCanImportAnimals(request, principal_id, b_id_farm)
    kvkNumber = (await getFarm(fdm, principal_id, b_id_farm)).b_businessid_farm
  } catch (error) {
    throw handleLoaderError(error)
  }

  const maintenance = await getRvoMaintenance(principal_id, "ienr")
  const animalFetch =
    maintenance?.status === "active" ? null : await getAnimalFetch(request, kvkNumber, year)
  const hasToken = (await parseRvoToken(request.headers.get("Cookie"), "animals")) !== null

  const encoder = new TextEncoder()
  const abort = new AbortController()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let isClosed = false
      const close = () => {
        if (isClosed) return
        isClosed = true
        try {
          controller.close()
        } catch {
          // Already closed by the client
        }
      }
      const send = (event: string, payload: unknown) => {
        if (isClosed) return
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`))
      }
      request.signal.addEventListener("abort", () => {
        abort.abort(new Error("The page closed the stream"))
        close()
      })

      let result: AnimalImportFetchResult
      if (maintenance?.status === "active") {
        result = {
          status: "error",
          accessDenied: false,
          ubnNotFound: false,
          message: describeRvoMaintenance(maintenance, "ienr"),
        }
      } else if (!animalFetch) {
        result = {
          status: "error",
          accessDenied: false,
          ubnNotFound: false,
          message: "De verbinding met RVO is verlopen. Verbind opnieuw om de dieren op te halen.",
        }
      } else {
        result = await fetchAnimalImportReview(
          animalFetch.client,
          principal_id,
          b_id_farm,
          animalFetch.request,
          animalFetch.source,
          { onProgress: (progress) => send("progress", progress), signal: abort.signal },
        )
      }
      send("result", result)
      close()
    },
    cancel() {
      abort.abort(new Error("The page closed the stream"))
    },
  })

  const headers = new Headers({
    "Content-Type": "text/event-stream",
    // no-transform keeps the compression middleware from buffering the events
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  })
  // One use per login, as on the fields page
  if (hasToken) {
    headers.append("Set-Cookie", await rvoTokenCookie.serialize("", { maxAge: 0 }))
  }
  return new Response(stream, { headers })
}
