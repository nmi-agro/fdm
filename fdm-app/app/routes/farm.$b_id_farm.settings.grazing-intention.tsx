import { checkPermission, getGrazingIntentions, setGrazingIntention } from "@nmi-agro/fdm-core"
import { useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  useFetcher,
  useLoaderData,
} from "react-router"
import { dataWithSuccess } from "remix-toast"
import type { FarmSettingsHandle } from "~/components/blocks/farm-settings/page"
import { YearChoiceList } from "~/components/blocks/farm-settings/year-choice-list"
import { getSession } from "~/lib/auth.server"
import { getCalendarSelection } from "~/lib/calendar"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"

export const handle: FarmSettingsHandle = {
  settingsPage: {
    title: "Beweiding",
    description:
      "Geef per jaar aan of u weidt of van plan bent te weiden. Dit telt mee voor de stikstofgebruiksruimte.",
  },
}

export async function loader({ request, params, url }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw new Error("invalid: b_id_farm")
    }
    const session = await getSession(request)
    const grazingIntentions = await getGrazingIntentions(fdm, session.principal_id, b_id_farm)
    const farmWritePermission = await checkPermission(
      fdm,
      "farm",
      "write",
      b_id_farm,
      session.principal_id,
      url.pathname,
      false,
    )
    return { b_id_farm, grazingIntentions, farmWritePermission }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export async function action({ request, params }: ActionFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw new Error("invalid: b_id_farm")
    }
    const session = await getSession(request)
    const formData = await request.formData()
    const year = Number(formData.get("year"))
    // The chosen value, so "no" can be filled in as well as "yes"
    const value = formData.get("b_grazing_intention")
    if (Number.isNaN(year) || (value !== "true" && value !== "false")) {
      throw data("invalid: year or b_grazing_intention", { status: 400 })
    }
    const b_grazing_intention = value === "true"

    await setGrazingIntention(fdm, session.principal_id, b_id_farm, year, b_grazing_intention)

    return dataWithSuccess(
      {},
      b_grazing_intention
        ? `Beweiding in ${year} vastgelegd: ja.`
        : `Beweiding in ${year} vastgelegd: nee.`,
    )
  } catch (error) {
    return handleActionError(error)
  }
}

export default function GrazingIntentionSettings() {
  const { grazingIntentions, farmWritePermission } = useLoaderData<typeof loader>()
  const fetcher = useFetcher<typeof action>()

  // Computed once, not on every render: only used to bound the selectable years below.
  const [currentYear] = useState(() => new Date().getFullYear())
  const years = getCalendarSelection()
    .map(Number)
    .filter((year) => year >= 2006 && year <= currentYear + 1)

  // The year being changed shows its new value at once
  const pendingYear = fetcher.formData ? Number(fetcher.formData.get("year")) : null
  const pendingValue = fetcher.formData?.get("b_grazing_intention") === "true"

  return (
    <YearChoiceList
      years={years}
      value={(year) => {
        if (year === pendingYear) return pendingValue
        const intention = grazingIntentions.find((g) => g.b_grazing_intention_year === year)
        return intention ? intention.b_grazing_intention : null
      }}
      label={(year) => `Beweiding in ${year}`}
      canWrite={farmWritePermission}
      onChange={(year, value) => {
        void fetcher.submit(
          { year: String(year), b_grazing_intention: String(value) },
          { method: "post" },
        )
      }}
    />
  )
}
