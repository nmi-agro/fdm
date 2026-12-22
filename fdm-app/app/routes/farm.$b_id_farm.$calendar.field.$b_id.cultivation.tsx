import {
  addCultivation,
  checkPermission,
  getCultivations,
  getCultivationsFromCatalogue,
  getField,
  getHarvestsForFarm,
  removeCultivation,
} from "@nmi-agro/fdm-core"
import { getLastCultivationAvailabilityYear } from "@nmi-agro/fdm-data"
import { AlertTriangle } from "lucide-react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  Outlet,
  useLoaderData,
  useSearchParams,
} from "react-router"
import { dataWithSuccess, redirectWithSuccess } from "remix-toast"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { CultivationListCard } from "~/components/blocks/cultivation/card-list"
import { CultivationAddFormSchema } from "~/components/blocks/cultivation/schema"
import { CULTIVATION_SUGGESTION_READ_ONLY_EXPLANATION } from "~/components/blocks/cultivation/suggestion"
import { Alert } from "~/components/ui/alert"
import { captureEvent } from "~/lib/analytics.server"
import { getSession } from "~/lib/auth.server"
import { getCalendar, getTimeframe } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { getDuplicateCultivationResponse, handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { extractFormValuesFromRequest } from "~/lib/form"
import { isOfOrigin, stripDataSuffixFromAddress } from "~/lib/url-utils"

/** Parses a date string, returning `undefined` for missing or unparsable input rather than an Invalid Date. */
function parseValidDate(value: string | null): Date | undefined {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date
}

// Meta

export const handle: HelpHandle = { help: "gewassen" }

/** The query params that carry a suggested cultivation to this page. */
const SUGGESTION_PARAMS = ["suggest_b_lu_catalogue", "suggest_start", "suggest_end"] as const

export const meta: MetaFunction = () => {
  return [
    { title: `Gewas - Perceel | ${clientConfig.name}` },
    {
      name: "description",
      content: "Bekijk en bewerk de gewassen van je perceel.",
    },
  ]
}

/**
 * Loads data required for rendering the overview of a specific farm field.
 *
 * This function extracts the farm and field identifiers from the URL parameters and validates their presence.
 * It retrieves the user session to authorize data access, then fetches the field details, a catalogue of available
 * cultivations (formatted as combobox options), the list of cultivations for the field, and the corresponding harvests.
 *
 * @param args - An object containing the HTTP request and URL parameters. The route parameters must include "b_id_farm" (farm identifier) and "b_id" (field identifier).
 * @returns An object containing:
 *   - field: The details of the specified field.
 *   - cultivationsCatalogueOptions: A list of catalogue options for cultivations, formatted for use in a combobox.
 *   - cultivations: The list of cultivations associated with the field.
 *   - harvests: The harvest data for the first collection of cultivation harvests, or an empty array if none are available.
 *   - fieldWritePermissions: A Boolean indicating if the user is able to add cultivations to the field. Set to true if the information could not be obtained.
 *
 * @throws {Response} When the "b_id_farm" or "b_id" parameters are missing or if the field is not found.
 */
export async function loader({ request, params, url }: LoaderFunctionArgs) {
  try {
    // Get the farm id
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", {
        status: 400,
        statusText: "Farm ID is required",
      })
    }

    // Get the field id
    const b_id = params.b_id
    if (!b_id) {
      throw data("Field ID is required", {
        status: 400,
        statusText: "Field ID is required",
      })
    }

    // Get the session
    const session = await getSession(request)

    // Get timeframe from calendar store
    const calendar = getCalendar(params)
    const timeframe = getTimeframe(params)

    const [
      fieldWritePermission,
      field,
      lastCultivationAvailabilityYear,
      cultivations,
      harvestsForUrlFarm,
    ] = await Promise.all([
      checkPermission(fdm, "field", "write", b_id, session.principal_id, url.pathname, false),
      getField(fdm, session.principal_id, b_id),
      getLastCultivationAvailabilityYear(),
      getCultivations(fdm, session.principal_id, b_id, timeframe),
      // One read for the harvests of all cultivations, instead of one per cultivation
      getHarvestsForFarm(fdm, session.principal_id, b_id_farm, timeframe),
    ])
    if (!field) {
      throw data("Field is not found", {
        status: 404,
        statusText: "Field is not found",
      })
    }

    // The harvests were read for the farm in the URL. A field of another farm (only a hand-made
    // URL) reads the harvests of its own farm, so they don't depend on the URL.
    const harvestsForFarm =
      field.b_id_farm === b_id_farm
        ? harvestsForUrlFarm
        : await getHarvestsForFarm(fdm, session.principal_id, field.b_id_farm, timeframe)

    // Get available cultivations for the farm
    const availabilityYearRaw = Number.parseInt(calendar)
    const availabilityYear = Number.isNaN(availabilityYearRaw)
      ? undefined
      : Math.min(lastCultivationAvailabilityYear, availabilityYearRaw)
    const cultivationsCatalogue = await getCultivationsFromCatalogue(
      fdm,
      session.principal_id,
      b_id_farm,
      availabilityYear,
    )

    // Map cultivations to options for the combobox
    const cultivationsCatalogueOptions = cultivationsCatalogue
      .filter(
        (item) =>
          typeof availabilityYear === "undefined" ||
          item.b_lu_ya === null ||
          item.b_lu_ya.includes(availabilityYear),
      )
      .map((cultivation) => {
        return {
          value: cultivation.b_lu_catalogue,
          label: cultivation.b_lu_name,
          b_lu_ya: cultivation.b_lu_ya,
        }
      })

    // Get the harvests of the cultivations of this field
    const harvests = cultivations.flatMap(
      (cultivation) => harvestsForFarm.get(cultivation.b_lu) ?? [],
    )

    // Return user information from loader
    return {
      field: field,
      cultivationsCatalogueOptions: cultivationsCatalogueOptions,
      lastCultivationAvailabilityYear: lastCultivationAvailabilityYear,
      cultivations: cultivations,
      harvests: harvests,
      fieldWritePermission: fieldWritePermission,
    }
  } catch (error) {
    return handleLoaderError(error)
  }
}

/**
 * Renders the overview block for farm fields.
 *
 * This component displays a UI section for managing cultivations in a farm field. It renders a header with a description,
 * a form for adding new cultivations (populated with catalogue options from loader data), and a list of existing cultivations
 * along with their associated harvests. The form's action is determined by the current URL.
 */
export default function FarmFieldsOverviewBlock() {
  const loaderData = useLoaderData<typeof loader>()
  const [searchParams, setSearchParams] = useSearchParams()

  if ("warning" in loaderData) {
    return (
      <div className="space-y-6">
        <p className="text-muted-foreground text-sm">{loaderData.warning}</p>
      </div>
    )
  }

  // Pre-fill (and auto-open) the add-cultivation dialog when a suggestion was accepted
  // elsewhere in the app (dashboard, field list, field detail, nutrient advice overview).
  // Query params are untrusted input: parse defensively and drop the whole suggestion rather
  // than seed the form with an Invalid Date if either date fails to parse.
  const suggestedCatalogue = searchParams.get("suggest_b_lu_catalogue")
  const suggestedStart = parseValidDate(searchParams.get("suggest_start"))
  const suggestedEnd = parseValidDate(searchParams.get("suggest_end"))
  const hasSuggestionParams = Boolean(suggestedCatalogue && suggestedStart)
  const defaultValues =
    loaderData.fieldWritePermission && suggestedCatalogue && suggestedStart
      ? {
          b_lu_catalogue: suggestedCatalogue,
          b_lu_start: suggestedStart,
          b_lu_end: suggestedEnd,
        }
      : undefined

  // Strip the suggestion query params once the dialog is closed (submitted or dismissed) so
  // navigating back, refreshing, or sharing this URL doesn't keep reopening it.
  const clearSuggestionParams = () => {
    if (!SUGGESTION_PARAMS.some((param) => searchParams.has(param))) return
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const param of SUGGESTION_PARAMS) next.delete(param)
        return next
      },
      { replace: true },
    )
  }

  return (
    <div className="space-y-6">
      {hasSuggestionParams && !loaderData.fieldWritePermission && (
        <Alert className="mb-6 border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <AlertTriangle
            className="size-4 text-amber-700! dark:text-amber-400!"
            aria-hidden="true"
          />
          <p>{CULTIVATION_SUGGESTION_READ_ONLY_EXPLANATION}</p>
        </Alert>
      )}
      <div className="grid gap-4 2xl:grid-cols-2">
        <CultivationListCard
          cultivationsCatalogueOptions={loaderData.cultivationsCatalogueOptions}
          lastCultivationAvailabilityYear={loaderData.lastCultivationAvailabilityYear}
          cultivations={loaderData.cultivations}
          harvests={loaderData.harvests}
          editable={loaderData.fieldWritePermission}
          defaultValues={defaultValues}
          onSuggestionDialogClose={clearSuggestionParams}
        />
        <Outlet />
      </div>
    </div>
  )
}

/**
 * Handles form submissions to add or remove a cultivation.
 *
 * For POST requests, the function extracts cultivation data from the request,
 * and adds a new cultivation to the specified field using the current user session.
 * For DELETE requests, it removes an existing cultivation based on the cultivation ID
 * provided in the form data.
 *
 * Throws an error if the field identifier (b_id) is missing from the URL parameters,
 * or if, in a DELETE request, the cultivation identifier (b_lu) is missing or invalid.
 *
 * @returns A response object containing a success message, or a 400 with `errors` per form field
 *   when the field already has this cultivation with the same sowing date.
 *
 * @throws {Error} When the field identifier is absent, or when the cultivation identifier is missing or invalid.
 */
export async function action({ request, params, url }: ActionFunctionArgs) {
  try {
    // Get the field ID
    const b_id = params.b_id
    if (!b_id) {
      throw new Error("missing: b_id")
    }

    const b_id_farm = params.b_id_farm
    const calendar = params.calendar

    // Get the session
    const session = await getSession(request)

    if (request.method === "POST") {
      // Collect form entry
      const formValues = await extractFormValuesFromRequest(request, CultivationAddFormSchema)
      const { b_lu_catalogue, b_lu_start, b_lu_end } = formValues

      await addCultivation(fdm, session.principal_id, b_lu_catalogue, b_id, b_lu_start, b_lu_end)

      captureEvent(session.principal_id, "cultivation_added", {
        b_id_farm,
        b_id,
        b_lu_catalogue,
        calendar: String(calendar),
      })

      const returnUrl = url.searchParams.get("returnUrl")
      if (returnUrl?.startsWith("/") && isOfOrigin(returnUrl, url.origin)) {
        return redirectWithSuccess(stripDataSuffixFromAddress(returnUrl), {
          message: "Gewas is toegevoegd! 🎉",
        })
      }

      // A confirmed suggestion is done: leave its query params behind. Otherwise the page, which
      // now shows the add dialog in another place, would open it again with the suggestion.
      // (`url` is the page URL; `request.url` can be the `.data` URL of the submission)
      if (SUGGESTION_PARAMS.some((param) => url.searchParams.has(param))) {
        const target = new URL(url)
        for (const param of SUGGESTION_PARAMS) target.searchParams.delete(param)
        return redirectWithSuccess(`${target.pathname}${target.search}`, {
          message: "Gewas is toegevoegd! 🎉",
        })
      }

      return dataWithSuccess(
        { result: "Data saved successfully" },
        { message: "Gewas is toegevoegd! 🎉" },
      )
    }
    if (request.method === "DELETE") {
      const formData = await request.formData()
      const b_lu = formData.get("b_lu")

      if (!b_lu) {
        throw new Error("missing: b_lu")
      }
      if (typeof b_lu !== "string") {
        throw new Error("invalid: b_lu")
      }

      await removeCultivation(fdm, session.principal_id, b_lu)

      return dataWithSuccess("Date deleted successfully", {
        message: "Gewas is verwijderd",
      })
    }
  } catch (error) {
    return getDuplicateCultivationResponse(error) ?? handleActionError(error)
  }
}
