import {
  addDerogation,
  checkPermission,
  listDerogations,
  removeDerogation,
} from "@nmi-agro/fdm-core"
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  useFetcher,
  useLoaderData,
} from "react-router"
import { dataWithError, dataWithSuccess } from "remix-toast"
import type { FarmSettingsHandle } from "~/components/blocks/farm-settings/page"
import { YearChoiceList } from "~/components/blocks/farm-settings/year-choice-list"
import { getSession } from "~/lib/auth.server"
import { getCalendarSelection } from "~/lib/calendar"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"

export const handle: FarmSettingsHandle = {
  settingsPage: {
    title: "Derogatie",
    description:
      "Derogatie bestaat niet meer vanaf 2026. Geef aan in welke eerdere jaren dit bedrijf derogatie had; dat telt mee voor de gebruiksruimte van die jaren.",
  },
}

export async function loader({ request, params, url }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm!
    const session = await getSession(request)
    const derogations = await listDerogations(fdm, session.principal_id, b_id_farm)
    const farmWritePermission = await checkPermission(
      fdm,
      "farm",
      "write",
      b_id_farm,
      session.principal_id,
      url.pathname,
      false,
    )
    return { b_id_farm, derogations, farmWritePermission }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export async function action({ request, params }: ActionFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm!
    const session = await getSession(request)
    const formData = await request.formData()
    const year = Number(formData.get("year"))
    const currentlyHasDerogation = formData.get("hasDerogation") === "true"
    if (currentlyHasDerogation) {
      // User is turning OFF the switch, so remove derogation
      const derogations = await listDerogations(fdm, session.principal_id, b_id_farm)
      const derogation = derogations.find((d) => d.b_derogation_year === year)
      if (derogation) {
        await removeDerogation(fdm, session.principal_id, derogation.b_id_derogation)
        return dataWithSuccess({}, `Derogatie voor ${year} verwijderd.`)
      }
    } else {
      // User is turning ON the switch, so add derogation
      if (year >= 2026) {
        return dataWithError({}, "Derogatie is niet meer beschikbaar vanaf 2026.")
      }
      await addDerogation(fdm, session.principal_id, b_id_farm, year)
      return dataWithSuccess({}, `Derogatie voor ${year} toegevoegd.`)
    }
    return dataWithError({}, `Het is niet gelukt derogatie voor ${year} aan te passen.`)
  } catch (error) {
    return handleActionError(error)
  }
}

export default function DerogationSettings() {
  const { derogations, farmWritePermission } = useLoaderData<typeof loader>()
  const fetcher = useFetcher<typeof action>()

  const years = getCalendarSelection()
    .map((year) => Number(year))
    .filter((year) => year >= 2006 && year <= 2025)

  // The year being changed shows its new value at once
  const pendingYear = fetcher.formData ? Number(fetcher.formData.get("year")) : null
  const stored = (year: number) => derogations.some((d) => d.b_derogation_year === year)

  return (
    <YearChoiceList
      years={years}
      // A year without derogation is a plain "no"
      value={(year) => (year === pendingYear ? !stored(year) : stored(year))}
      label={(year) => `Derogatie in ${year}`}
      // The action switches the stored value, so a second change before the first is saved would
      // be lost or reversed: the choices wait until it is saved
      canWrite={farmWritePermission && fetcher.state === "idle"}
      onChange={(year, next) => {
        if (next === stored(year)) return
        // The action takes the current value and switches it
        void fetcher.submit(
          { year: String(year), hasDerogation: String(!next) },
          { method: "post" },
        )
      }}
    />
  )
}
