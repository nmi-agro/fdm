import { useEffect } from "react"
import { data, type MetaFunction, redirect, useLoaderData } from "react-router"
import z from "zod"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { LookupResult } from "~/components/blocks/portal-import/lookup-result"
import { PortalImportPage } from "~/components/blocks/portal-import/page"
import { portalImportPath } from "~/components/blocks/portal-import/paths"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import {
  buildPortalImportSupportMessage,
  PORTAL_IMPORT_SUPPORT_INTENTS,
} from "~/lib/portal-import-support"
import { assertPortalImportConfigured, lookupLegacyFarmOfUser } from "~/lib/portal-import.server"
import { usePortalImportSeenStore } from "~/store/portal-import-seen"
import { Route } from "./+types/farm.create.$calendar.import-from-portal._index"

export const handle: HelpHandle = { help: "nmi-portal" }

export const meta: MetaFunction = () => {
  return [
    { title: `Importeren uit NMI Portal | ${clientConfig.name}` },
    {
      name: "description",
      content: "Importeer uw bedrijf uit NMI Portal, met percelen, gewassen en bemestingen.",
    },
  ]
}

const IntentSchema = z.enum(PORTAL_IMPORT_SUPPORT_INTENTS)

export async function loader({ params, request }: Route.LoaderArgs) {
  // The new farm starts in a year, so "all" years falls back to this year.
  if (!/^\d{4}$/.test(params.calendar)) {
    throw redirect(portalImportPath(params.calendar))
  }
  try {
    assertPortalImportConfigured()
    const session = await getSession(request)

    const resultPromise = lookupLegacyFarmOfUser(fdm, session.principal_id)

    return {
      calendar: params.calendar,
      email: session.user.email,
      // A new key for every lookup, so "Opnieuw zoeken" shows the search again.
      lookedUpAt: Date.now(),
      result: resultPromise,
    }
  } catch (err) {
    throw handleLoaderError(err)
  }
}

/** Sends the user to a new support ticket with a message that fits the reason they chose. */
export async function action({ request }: Route.ActionArgs) {
  try {
    assertPortalImportConfigured()
    const session = await getSession(request)
    const formData = await request.formData()
    const intent = IntentSchema.safeParse(formData.get("intent"))
    if (!intent.success) {
      throw data("Ongeldige actie", { status: 400 })
    }

    // Look up again for the farm name and the error message: the loader's result is not kept.
    const lookup = await lookupLegacyFarmOfUser(fdm, session.principal_id)
    const message = buildPortalImportSupportMessage(intent.data, lookup)

    const searchParams = new URLSearchParams({ message: message.message })
    if (message.context_farm_id) {
      searchParams.set("context_farm_id", message.context_farm_id)
    }
    return redirect(`/support/new?${searchParams.toString()}`)
  } catch (err) {
    return handleActionError(err)
  }
}

export default function ImportFromPortalLookupPage() {
  const { calendar, email, lookedUpAt, result } = useLoaderData<typeof loader>()
  const markAnnouncementAsSeen = usePortalImportSeenStore((state) => state.markAsSeen)

  // The user found the import, so the sidebar no longer needs to announce it.
  useEffect(() => {
    markAnnouncementAsSeen()
  }, [markAnnouncementAsSeen])

  return (
    <PortalImportPage>
      <LookupResult key={lookedUpAt} calendar={calendar} email={email} result={result} />
    </PortalImportPage>
  )
}
