import {
  getCultivationsForFarm,
  getFarm,
  getFertilizerApplicationsForFarm,
  getFertilizers,
  getFields,
  getMeasuresForFarm,
} from "@nmi-agro/fdm-core"
import { cn } from "cn"
import { Check } from "lucide-react"
import { useState } from "react"
import {
  data,
  type MetaFunction,
  NavLink,
  useLocation,
  useNavigate,
  useNavigation,
} from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarmCreate } from "~/components/blocks/header/create-farm"
import { PortalImportActions } from "~/components/blocks/portal-import/actions"
import { AddMainCultivationDialog } from "~/components/blocks/portal-import/add-cultivation-dialog"
import { PortalImportSummaryAlert } from "~/components/blocks/portal-import/import-summary"
import {
  type ImportOverviewField,
  ImportOverviewTable,
} from "~/components/blocks/portal-import/overview-table"
import { PortalImportWizardSteps } from "~/components/blocks/portal-import/wizard-steps"
import { PageContainer } from "~/components/custom/page-container"
import { buttonVariants } from "~/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { getSession } from "~/lib/auth.server"
import { getTimeframe, isSupportedYear } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import {
  getFirstYearOfFarm,
  getMainCultivationOptions,
  getYearsWithoutCultivations,
} from "~/lib/cultivation-suggestion.server"
import { getFreePeriod, getYearsToFill } from "~/lib/cultivation-years"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import { assertPortalImportConfigured } from "~/lib/portal-import.server"
import type { Route } from "./+types/farm.create.$b_id_farm.$calendar.import-overview"

export const handle: HelpHandle = { help: "nmi-portal" }

export const meta: MetaFunction = () => {
  return [
    { title: `Overzicht - Importeren uit NMI Portal | ${clientConfig.name}` },
    {
      name: "description",
      content: "Bekijk per jaar de percelen, gewassen, bemestingen en maatregelen van uw bedrijf.",
    },
  ]
}

/**
 * Loads the years of the imported farm, from its first year up to the calendar year, with the
 * number of fields without a main cultivation per year, and the fields of the year in the `year`
 * search parameter (the calendar year by default) with their cultivations, fertilizers and
 * number of measures. When a field misses a main cultivation in that year, also the crops to choose
 * from.
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    assertPortalImportConfigured()
    const { b_id_farm, calendar } = params
    const calendarYear = Number(calendar)
    if (!isSupportedYear(calendarYear)) {
      throw data("Ongeldig jaar", { status: 400 })
    }
    const { principal_id } = await getSession(request)

    const [farm, firstYear] = await Promise.all([
      getFarm(fdm, principal_id, b_id_farm),
      getFirstYearOfFarm(principal_id, b_id_farm),
    ])
    // The calendar year is supported, so there is always at least that one
    const years = getYearsToFill(
      Math.min(firstYear ?? calendarYear, calendarYear),
      calendarYear,
    ).map(String)
    const yearsWithoutCultivations = await getYearsWithoutCultivations(
      principal_id,
      b_id_farm,
      calendarYear,
      Number(years[0]),
    )
    // Without a chosen year, the first year that has fields without a main cultivation, so the user
    // sees what is left to do
    const requestedYear = new URL(request.url).searchParams.get("year")
    const year =
      requestedYear && years.includes(requestedYear)
        ? requestedYear
        : (yearsWithoutCultivations[0]?.year ?? calendar)

    const timeframe = getTimeframe({ calendar: year })
    const [fields, cultivationsByField, applicationsByField, measures, fertilizers] =
      await Promise.all([
        getFields(fdm, principal_id, b_id_farm, timeframe),
        getCultivationsForFarm(fdm, principal_id, b_id_farm, timeframe),
        getFertilizerApplicationsForFarm(fdm, principal_id, b_id_farm, timeframe),
        getMeasuresForFarm(fdm, principal_id, b_id_farm, timeframe),
        getFertilizers(fdm, principal_id, b_id_farm),
      ])

    const missingPerYear = new Map(
      yearsWithoutCultivations.map((entry) => [entry.year, entry.fields.length]),
    )
    const fieldsMissing = (missingPerYear.get(year) ?? 0) > 0
    const [mainCultivationOptions, allCultivationsByField] = fieldsMissing
      ? await Promise.all([
          getMainCultivationOptions(principal_id, b_id_farm, Number(year)),
          // Of all years, for the crops before and after the missing one
          getCultivationsForFarm(fdm, principal_id, b_id_farm),
        ])
      : [null, null]
    const fertilizersById = new Map(fertilizers.map((fertilizer) => [fertilizer.p_id, fertilizer]))

    const overviewFields: ImportOverviewField[] = fields
      .map((field) => {
        const cultivations = cultivationsByField.get(field.b_id) ?? []
        const main = getMainCultivation(cultivations, year)
        const appliedIds = new Set(
          (applicationsByField.get(field.b_id) ?? []).map((application) => application.p_id),
        )
        return {
          b_id: field.b_id,
          b_name: field.b_name,
          b_area: Math.round((field.b_area ?? 0) * 10) / 10,
          cultivations: cultivations.map((cultivation) => ({
            b_lu: cultivation.b_lu,
            b_lu_catalogue: cultivation.b_lu_catalogue,
            b_lu_name: cultivation.b_lu_name,
            b_lu_croprotation: cultivation.b_lu_croprotation ?? null,
            isMain: cultivation.b_lu === main?.b_lu,
          })),
          fertilizers: [...appliedIds].flatMap((p_id) => {
            const fertilizer = fertilizersById.get(p_id)
            return fertilizer
              ? [
                  {
                    p_id,
                    p_name_nl: fertilizer.p_name_nl,
                    p_type_rvo: fertilizer.p_type_rvo,
                  },
                ]
              : []
          }),
          measures: measures.get(field.b_id)?.length ?? 0,
          freePeriod: main
            ? null
            : getFreePeriod(allCultivationsByField?.get(field.b_id) ?? [], Number(year)),
        }
      })
      // The fields without a main cultivation first, as those are left to do; then by name
      .sort(
        (a, b) =>
          Number(hasMainCultivation(a)) - Number(hasMainCultivation(b)) ||
          a.b_name.localeCompare(b.b_name, "nl"),
      )

    return {
      b_id_farm,
      b_name_farm: farm.b_name_farm,
      calendar,
      year,
      years: years.map((y) => ({ year: y, missing: missingPerYear.get(y) ?? 0 })),
      fields: overviewFields,
      mainCultivationOptions,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/** Whether a field of the overview has a main cultivation in the year shown. */
function hasMainCultivation(field: ImportOverviewField) {
  return field.cultivations.some((cultivation) => cultivation.isMain)
}

/** The fields of a year in a sentence: "12 percelen, waarvan 3 zonder hoofdteelt". */
function fieldsSentence(fields: number, missing: number) {
  const total = `${fields} ${fields === 1 ? "perceel" : "percelen"}`
  if (missing === 0) return `${total}, alle met een hoofdteelt.`
  return `${total}, waarvan ${missing} zonder hoofdteelt. Die staan bovenaan.`
}

/**
 * Third step of the NMI Portal import: the imported farm per year. The cultivations are those of the
 * BRP; a main cultivation that is missing in a year is added in a dialog.
 */
export default function PortalImportOverviewPage({ loaderData }: Route.ComponentProps) {
  const { b_id_farm, b_name_farm, calendar, year, years, fields, mainCultivationOptions } =
    loaderData
  const navigate = useNavigate()
  const navigation = useNavigation()
  const location = useLocation()
  // Kept apart from the loader data, which has no crops anymore once the last missing one is added:
  // the dialog must still be there to close
  const [adding, setAdding] = useState<
    | ({ field: ImportOverviewField; year: string } & NonNullable<typeof mainCultivationOptions>)
    | null
  >(null)
  const [isAdding, setIsAdding] = useState(false)

  const nextPath = `/farm/create/${b_id_farm}/${calendar}/import-advisors`
  const missing = years.find((entry) => entry.year === year)?.missing ?? 0
  const showYear = (value: string) =>
    void navigate(`?year=${value}`, { replace: true, preventScrollReset: true })
  const startAdding = (field: ImportOverviewField) => {
    if (!mainCultivationOptions) return
    setAdding({ field, year, ...mainCultivationOptions })
    setIsAdding(true)
    // Without a year in the address, the overview would move on to the next year with missing crops
    // as soon as the last one of this year is added
    if (!new URLSearchParams(location.search).has("year")) showYear(year)
  }
  const isLoadingYear =
    navigation.state === "loading" && navigation.location.pathname === location.pathname

  return (
    <PageContainer>
      <Header action={undefined} help="nmi-portal">
        <HeaderFarmCreate b_name_farm={b_name_farm} />
      </Header>
      <div className="flex-1">
        <FarmTitle
          title="Overzicht van uw bedrijf"
          description="Controleer per jaar wat uit NMI Portal is overgenomen. De gewassen komen uit de BRP. Klopt een gewas niet, pas het dan aan bij het perceel."
        >
          <PortalImportWizardSteps current="overview" />
        </FarmTitle>
        <div className="space-y-6 p-4 pb-8 md:px-8">
          <PortalImportSummaryAlert b_id_farm={b_id_farm} />
          <Tabs value={year} onValueChange={showYear}>
            <TabsList variant="line" activateOnFocus={false} className="flex-wrap">
              {years.map((entry) => (
                <TabsTrigger key={entry.year} value={entry.year} className="flex-none gap-2 px-3">
                  <span>{entry.year}</span>
                  {entry.missing > 0 ? (
                    <span
                      key={entry.missing}
                      className="rounded-full bg-amber-100 px-1.5 text-xs font-medium text-amber-900 tabular-nums"
                    >
                      <span aria-hidden="true">{entry.missing}</span>
                      <span className="sr-only">
                        {`, ${entry.missing} ${entry.missing === 1 ? "perceel" : "percelen"} zonder hoofdteelt`}
                      </span>
                    </span>
                  ) : (
                    <span className="text-emerald-700">
                      <Check aria-hidden="true" className="size-3.5" />
                      <span className="sr-only">, alle percelen met een hoofdteelt</span>
                    </span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent
              value={year}
              className={cn(
                "mt-4 space-y-3 transition-opacity",
                isLoadingYear && "opacity-60 motion-reduce:transition-none",
              )}
              aria-busy={isLoadingYear}
            >
              {fields.length > 0 ? (
                <>
                  <p key={`${year}-${missing}`} className="text-muted-foreground">
                    {fieldsSentence(fields.length, missing)}
                  </p>
                  <ImportOverviewTable year={year} fields={fields} onAddCultivation={startAdding} />
                </>
              ) : (
                <Empty className="border">
                  <EmptyHeader>
                    <EmptyTitle>
                      <h3 key={year}>{`Geen percelen in ${year}`}</h3>
                    </EmptyTitle>
                    <EmptyDescription>
                      Uw bedrijf had in NMI Portal in dit jaar geen percelen.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </TabsContent>
          </Tabs>
          {adding && (
            <AddMainCultivationDialog
              key={`${adding.year}-${adding.field.b_id}`}
              field={adding.field}
              year={adding.year}
              options={adding.options}
              lastCultivationAvailabilityYear={adding.lastCultivationAvailabilityYear}
              action={`/farm/${b_id_farm}/${adding.year}/field/${adding.field.b_id}/cultivation`}
              open={isAdding}
              onOpenChange={setIsAdding}
            />
          )}
          <PortalImportActions className="justify-end">
            <NavLink to={nextPath} className={buttonVariants({})}>
              Volgende
            </NavLink>
          </PortalImportActions>
        </div>
      </div>
    </PageContainer>
  )
}
