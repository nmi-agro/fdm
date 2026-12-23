import { checkPermission, getFarm } from "@nmi-agro/fdm-core"
import { Suspense } from "react"
import {
  Await,
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
  NavLink,
  redirect,
  useLoaderData,
  useLocation,
} from "react-router"
import { dataWithSuccess } from "remix-toast"
import type { HelpHandle } from "~/lib/manual/help-targets"
import {
  CultivationAssistant,
  type FieldCultivationSuggestion,
} from "~/components/blocks/cultivation/assistant"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarmCreate } from "~/components/blocks/header/create-farm"
import { PortalImportSummaryAlert } from "~/components/blocks/portal-import/import-summary"
import { PageContainer } from "~/components/custom/page-container"
import { buttonVariants } from "~/components/ui/button"
import { Separator } from "~/components/ui/separator"
import { getNmiApiKey } from "~/integrations/nmi.server"
import { getSession } from "~/lib/auth.server"
import { getCalendar, isSupportedYear } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import {
  acceptCultivationSuggestions,
  acceptedCultivationSuggestionsMessage,
  CULTIVATION_SUGGESTION_CONCURRENCY,
  getCultivationSuggestionResultsForFarm,
  getYearsWithoutCultivations,
  type YearWithoutCultivations,
} from "~/lib/cultivation-suggestion.server"
import { handleActionError, handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"

export const handle: HelpHandle = { help: "nmi-portal" }

export const meta: MetaFunction = () => {
  return [
    { title: `Gewassen aanvullen - Bedrijf toevoegen | ${clientConfig.name}` },
    {
      name: "description",
      content: "Vul de gewassen aan voor de jaren waarin uw percelen nog geen hoofdteelt hebben.",
    },
  ]
}

/** "2026", "2026 en 2027" or "2025, 2026 en 2027". */
function formatYearList(years: string[]) {
  if (years.length <= 1) return years.join("")
  return `${years.slice(0, -1).join(", ")} en ${years.at(-1)}`
}

/**
 * Loads the years after the farm's last cultivation in which fields have no main cultivation, as
 * after an import from NMI Portal whose data ends before the calendar year. The BRP-based
 * suggestions per year are not awaited, so the page renders before the NMI API answers; the years
 * are looked up one after the other to limit the requests at the same time.
 *
 * Without such years there is nothing to fill in, and the user goes on to the fields step.
 *
 * The first year is kept in the `from` search parameter: the crops the user adds here move the last
 * cultivation forward, and without it the years that are not done yet would drop out.
 */
export async function loader({ request, params, url: pageUrl }: LoaderFunctionArgs) {
  const b_id_farm = params.b_id_farm
  const calendar = getCalendar(params)
  const url = new URL(pageUrl)
  const fromParam = Number(url.searchParams.get("from"))
  const firstYear = isSupportedYear(fromParam) ? fromParam : undefined
  let principal_id: string
  let years: YearWithoutCultivations[]
  try {
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }
    if (!isSupportedYear(Number(calendar))) {
      throw data("Ongeldig jaar", { status: 400 })
    }
    principal_id = (await getSession(request)).principal_id
    years = await getYearsWithoutCultivations(principal_id, b_id_farm, Number(calendar), firstYear)
  } catch (error) {
    throw handleLoaderError(error)
  }
  // Outside the try, so the redirects are not handled as errors
  if (years.length === 0) {
    throw redirect(`/farm/create/${b_id_farm}/${calendar}/fields`)
  }
  // Redirected before anything else is read or the suggestions start: the request for the URL
  // with `from` loads them, so nothing is loaded twice.
  if (firstYear === undefined) {
    url.searchParams.set("from", years[0].year)
    throw redirect(`${url.pathname}${url.search}`)
  }

  try {
    const [farm, canWrite] = await Promise.all([
      getFarm(fdm, principal_id, b_id_farm),
      checkPermission(fdm, "farm", "write", b_id_farm, principal_id, url.pathname, false),
    ])

    let previous: Promise<unknown> = Promise.resolve()
    const yearsWithSuggestions = years.map(({ year, fields }) => {
      const suggestions: Promise<FieldCultivationSuggestion[]> = previous
        .then(() =>
          getCultivationSuggestionResultsForFarm(
            fdm,
            principal_id,
            b_id_farm,
            fields.map((field) => field.b_id),
            year,
            getNmiApiKey(),
            { concurrency: CULTIVATION_SUGGESTION_CONCURRENCY },
          ),
        )
        .then((results) =>
          fields.map((field) => ({
            ...field,
            result: results.get(field.b_id) ?? { status: "unavailable" as const },
          })),
        )
      previous = suggestions
      return { year, fieldsMissingCultivation: fields.length, suggestions }
    })

    return {
      b_id_farm,
      b_name_farm: farm.b_name_farm,
      calendar,
      canWrite,
      years: yearsWithSuggestions,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/** Adds the BRP-based main cultivations that the user accepted for one year. */
export async function action({ request, params }: ActionFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }
    const session = await getSession(request)
    const formData = await request.formData()
    if (formData.get("intent") !== "accept_all_suggestions") {
      throw data("Ongeldige actie", { status: 400 })
    }
    const year = formData.get("calendar")
    if (typeof year !== "string" || !isSupportedYear(Number(year))) {
      throw data("Ongeldig jaar", { status: 400 })
    }
    const selectedBIds = formData.getAll("selected_b_id").map(String)
    if (selectedBIds.length === 0) {
      throw data("Geen percelen geselecteerd.", { status: 400 })
    }

    const accepted = await acceptCultivationSuggestions(
      session.principal_id,
      b_id_farm,
      year,
      selectedBIds,
      "farm_create_brp_suggestion",
    )
    return dataWithSuccess(accepted, { message: acceptedCultivationSuggestionsMessage(accepted) })
  } catch (error) {
    return handleActionError(error)
  }
}

/**
 * Step of the farm creation wizard after an import from NMI Portal: for each year after the last
 * year with crops, the fields without a main cultivation, with the Teeltassistent to add the
 * BRP-based crops in one go.
 */
export default function CropYearsStep() {
  const { b_id_farm, b_name_farm, calendar, canWrite, years } = useLoaderData<typeof loader>()
  const location = useLocation()
  // The page that adds cultivations, which comes back here when the cultivation is added.
  const returnUrl = encodeURIComponent(`${location.pathname}${location.search}`)
  const manualCultivationPath = (year: string) => (b_id: string) =>
    `/farm/${b_id_farm}/${year}/field/${b_id}/cultivation?returnUrl=${returnUrl}`

  return (
    <PageContainer>
      <Header action={undefined} help="nmi-portal">
        <HeaderFarmCreate b_name_farm={b_name_farm} />
      </Header>
      <div className="flex-1 overflow-y-auto">
        <div className="space-y-6 p-4 pb-16 md:p-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="space-y-0.5">
              <h2 className="text-2xl font-bold tracking-tight">Gewassen aanvullen</h2>
              <p className="text-muted-foreground max-w-prose">
                Voor {formatYearList(years.map((y) => y.year))} hebben nog niet al uw percelen een
                hoofdteelt. Neem de gewassen over uit de BRP met de Teeltassistent, of vul ze later
                aan.
              </p>
            </div>
            <NavLink
              to={`/farm/create/${b_id_farm}/${calendar}/fields`}
              className={buttonVariants({ className: "shrink-0 sm:ml-auto" })}
            >
              Doorgaan
            </NavLink>
          </div>
          <PortalImportSummaryAlert b_id_farm={b_id_farm} />
          <Separator className="my-6" />
          <div className="grid max-w-5xl gap-6 md:grid-cols-2">
            {years.map(({ year, fieldsMissingCultivation, suggestions }) => (
              <section key={year} aria-labelledby={`crop-year-${year}`} className="space-y-2">
                <h3 id={`crop-year-${year}`} className="text-lg font-semibold">
                  {year}
                </h3>
                <Suspense
                  fallback={
                    <CultivationAssistant
                      b_id_farm={b_id_farm}
                      cultivationYear={year}
                      fieldsMissingCultivation={fieldsMissingCultivation}
                      fields={undefined}
                      canWrite={canWrite}
                      manualCultivationPath={manualCultivationPath(year)}
                    />
                  }
                >
                  <Await resolve={suggestions}>
                    {(fields) => (
                      <CultivationAssistant
                        b_id_farm={b_id_farm}
                        cultivationYear={year}
                        fieldsMissingCultivation={fieldsMissingCultivation}
                        fields={fields}
                        canWrite={canWrite}
                        manualCultivationPath={manualCultivationPath(year)}
                      />
                    )}
                  </Await>
                </Suspense>
              </section>
            ))}
          </div>
        </div>
      </div>
    </PageContainer>
  )
}
