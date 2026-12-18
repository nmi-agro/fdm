import {
  data,
  type MetaFunction,
  redirect,
  type ShouldRevalidateFunctionArgs,
  useLoaderData,
} from "react-router"
import z from "zod"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import {
  AdvisedFarmers,
  type InviteActionData,
} from "~/components/blocks/portal-import/advised-farmers"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  captureAdvisorRequests,
  inviteAdvisedFarmers,
  lookupAdvisedFarmersOfUser,
} from "~/lib/portal-advice.server"
import { buildPortalAdviceSupportMessage } from "~/lib/portal-import-support"
import { assertPortalImportConfigured } from "~/lib/portal-import.server"
import type { Route } from "./+types/user.settings.portal-advice._index"

export const handle: HelpHandle = { help: "nmi-portal-adviseurs" }

export const meta: MetaFunction = () => {
  return [
    { title: `Boeren uitnodigen - Instellingen | ${clientConfig.name}` },
    {
      name: "description",
      content: `Nodig de boeren die je in NMI Portal adviseerde uit om hun bedrijf over te zetten naar ${clientConfig.name}.`,
    },
  ]
}

export async function loader({ request }: Route.LoaderArgs) {
  try {
    assertPortalImportConfigured()
    const session = await getSession(request)

    return {
      email: session.user.email,
      lookup: lookupAdvisedFarmersOfUser(fdm, session.principal_id),
    }
  } catch (err) {
    throw handleLoaderError(err)
  }
}

/** At most this many farmers are invited with one submission. */
const MAX_INVITES = 100

const ActionSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("invite"),
    lookup_reference: z.array(z.string().min(1)).min(1).max(MAX_INVITES),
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
export async function action({ request }: Route.ActionArgs) {
  try {
    assertPortalImportConfigured()
    const session = await getSession(request)
    const formData = await request.formData()
    const parsed = ActionSchema.safeParse({
      intent: formData.get("intent"),
      lookup_reference: formData.getAll("lookup_reference"),
      reason: formData.get("reason"),
      name: formData.get("name") ?? "",
      b_name_farm: formData.get("b_name_farm") ?? "",
    })
    if (!parsed.success) {
      throw data("Ongeldige actie", { status: 400 })
    }

    if (parsed.data.intent === "support") {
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
    captureAdvisorRequests(session.principal_id, results)
    return { results } satisfies InviteActionData
  } catch (err) {
    return handleActionError(err)
  }
}

/**
 * Keeps the list after invitations: a new lookup would give new references, so the outcome of
 * each invitation could no longer be shown on its row.
 */
export function shouldRevalidate({
  formData,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formData?.get("intent") === "invite") return false
  return defaultShouldRevalidate
}

export default function PortalAdvicePage() {
  const { email, lookup } = useLoaderData<typeof loader>()

  return (
    <>
      <FarmTitle
        title="Boeren uitnodigen"
        description={`Was je in NMI Portal adviseur van boeren? Nodig ze uit om hun bedrijf over te zetten naar ${clientConfig.name}. Zij importeren het zelf; daarna kunnen ze je toegang geven.`}
      />
      <div className="space-y-6 px-4 pb-8 md:px-8">
        <AdvisedFarmers email={email} lookup={lookup} />
      </div>
    </>
  )
}
