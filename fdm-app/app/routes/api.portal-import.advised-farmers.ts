import {
  type ActionFunctionArgs,
  type ClientLoaderFunctionArgs,
  data,
  type LoaderFunctionArgs,
  redirect,
} from "react-router"
import z from "zod"
import { INVITE_METHODS, MAX_INVITES_PER_SUBMIT } from "~/lib/advised-farmers"
import { getSession } from "~/lib/auth.server"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  type AdvisedFarmersLookup,
  type AdvisorInvitationResult,
  captureAdvisorLookup,
  captureAdvisorRequests,
  captureAdvisorSupport,
  inviteAdvisedFarmers,
  lookupAdvisedFarmersOfUser,
} from "~/lib/portal-advice.server"
import { buildPortalAdviceSupportMessage } from "~/lib/portal-import-support"
import { assertPortalImportConfigured } from "~/lib/portal-import.server"

/** Response of the invite intent. */
export interface InviteActionData {
  results: AdvisorInvitationResult[]
}

/**
 * API route: the farmers whom the user advised in NMI Portal.
 *
 * A resource route instead of part of the page loaders, because those pages are prefetched and
 * their loaders only read the database; the pages load this after they render.
 */
export async function loader({ request }: LoaderFunctionArgs): Promise<AdvisedFarmersLookup> {
  try {
    assertPortalImportConfigured()
    const session = await getSession(request)
    const lookup = await lookupAdvisedFarmersOfUser(fdm, session.principal_id)
    captureAdvisorLookup(session.principal_id, lookup)
    return lookup
  } catch (err) {
    throw handleLoaderError(err)
  }
}

/**
 * Turns a failed request, such as a dropped connection, into the `error` result. The list is an
 * extra on its pages, so its failure must not replace the page, and what the user typed there, with
 * the error page. A redirect, such as to sign in, still works.
 */
export async function clientLoader({
  serverLoader,
}: ClientLoaderFunctionArgs): Promise<AdvisedFarmersLookup> {
  try {
    return await serverLoader<typeof loader>()
  } catch (err) {
    if (err instanceof Response) throw err
    return { result: "error", error: "NMI Portal is op dit moment niet bereikbaar." }
  }
}

const ActionSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("invite"),
    method: z.enum(INVITE_METHODS),
    lookup_reference: z.array(z.string().min(1)).min(1).max(MAX_INVITES_PER_SUBMIT),
  }),
  z.object({
    intent: z.literal("support"),
    reason: z.enum(["no_address", "wrong_address", "invite_limit"]),
    name: z.string().max(200),
    b_name_farm: z.string().max(200),
  }),
])

/**
 * Invites the selected farmers (`invite`), or opens a pre-filled support ticket about one farmer
 * (`support`).
 */
export async function action({ request }: ActionFunctionArgs) {
  try {
    assertPortalImportConfigured()
    const session = await getSession(request)
    const formData = await request.formData()
    const parsed = ActionSchema.safeParse({
      intent: formData.get("intent"),
      method: formData.get("method"),
      lookup_reference: formData.getAll("lookup_reference"),
      reason: formData.get("reason"),
      name: formData.get("name") ?? "",
      b_name_farm: formData.get("b_name_farm") ?? "",
    })
    if (!parsed.success) {
      throw data("Ongeldige actie", { status: 400 })
    }

    if (parsed.data.intent === "support") {
      captureAdvisorSupport(session.principal_id, parsed.data.reason)
      const message = buildPortalAdviceSupportMessage(
        parsed.data.reason,
        parsed.data.name || null,
        parsed.data.b_name_farm || null,
      )
      return redirect(`/support/new?${new URLSearchParams({ message }).toString()}`)
    }

    const results = await inviteAdvisedFarmers(
      fdm,
      session.principal_id,
      session.userName,
      parsed.data.lookup_reference,
    )
    captureAdvisorRequests(session.principal_id, results, parsed.data.method)
    return { results } satisfies InviteActionData
  } catch (err) {
    return handleActionError(err)
  }
}

/**
 * Never looks the farmers up again by itself, such as after an action: a new lookup gives new
 * references, so the outcome of an invitation could no longer be shown at its farmer. The pages
 * decide when the list is too old (see `useAdvisedFarmers`).
 */
export function shouldRevalidate() {
  return false
}
