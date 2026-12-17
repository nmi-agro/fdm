import {
  addCultivation,
  checkPermission,
  getCultivationsForFarm,
  getFarms,
  getFields,
} from "@nmi-agro/fdm-core"
import { useFeatureFlagEnabled } from "posthog-js/react"
import { Suspense, use, useEffect, useRef, useState } from "react"
import {
  type ActionFunctionArgs,
  data,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useFetcher,
  useLoaderData,
  useRouteLoaderData,
  useSearchParams,
} from "react-router"
import { dataWithSuccess } from "remix-toast"
import type { CultivationSuggestion } from "~/lib/cultivation-suggestion.server"
import type {
  AdviceBlockData,
  BalancesBlockData,
  MineralizationBlockData,
  NormsBlockData,
  ReportsBlockData,
  SoilBlockData,
} from "~/lib/farm-dashboard-blocks.server"
import type { HelpHandle } from "~/lib/manual/help-targets"
import {
  CultivationReviewDialog,
  type FieldCultivationSuggestion,
} from "~/components/blocks/cultivation/assistant"
import { AddFieldsMenu } from "~/components/blocks/farm-dashboard/add-fields-menu"
import { AttentionList } from "~/components/blocks/farm-dashboard/attention-list"
import { FarmCalculations } from "~/components/blocks/farm-dashboard/calculated-blocks"
import { FarmDataStrip } from "~/components/blocks/farm-dashboard/data-strip"
import { FarmMap } from "~/components/blocks/farm-dashboard/farm-map"
import { GettingStarted, isNewFarm } from "~/components/blocks/farm-dashboard/getting-started"
import { FarmGrazing } from "~/components/blocks/farm-dashboard/grazing"
import { FarmDashboardHeader } from "~/components/blocks/farm-dashboard/header"
import {
  blockValue,
  useDashboardBlock,
} from "~/components/blocks/farm-dashboard/use-dashboard-block"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { PageContainer } from "~/components/custom/page-container"
import { useFarmWarmup } from "~/hooks/use-farm-warmup"
import { useHydrated } from "~/hooks/use-hydrated"
import { getNmiApiKey } from "~/integrations/nmi.server"
import { getRvoCredentials } from "~/integrations/rvo.server"
import { captureEvent } from "~/lib/analytics.server"
import { getSession } from "~/lib/auth.server"
import { getTimeframe, isSupportedYear } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { getCultivationSuggestionResultsForFarm } from "~/lib/cultivation-suggestion.server"
import { handleActionError, handleLoaderError, isToastResponse } from "~/lib/error"
import {
  type FarmAttentionInput,
  getAttentionItems,
  hasPendingCalculations,
} from "~/lib/farm-attention"
import { type FarmDashboardFacts, getFarmDashboardFacts } from "~/lib/farm-dashboard.server"
import { fdm } from "~/lib/fdm.server"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import { useCalendarStore } from "~/store/calendar"
import type { loader as farmLayoutLoader } from "./farm"

// Caps the cultivations that are added, and the suggestions that are looked up, at the same time
// when suggestions are accepted, so the NMI API and the database get a limited load
const CULTIVATION_SUGGESTION_CONCURRENCY = 4

/** Splits an array into consecutive chunks of at most `size` items each. */
function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

// Meta

export const handle: HelpHandle = { help: "dashboard" }

export const meta: MetaFunction = () => {
  return [
    { title: `Bedrijf | ${clientConfig.name}` },
    {
      name: "description",
      content: "Zie in één oogopslag hoe uw bedrijf ervoor staat en wat er nog moet gebeuren.",
    },
  ]
}

/**
 * Loads the farm dashboard from the database only, so the sidebar can prefetch it: the header,
 * the attention rules that need no calculation, the map, the data strip, grazing and the
 * checklist. Calculated figures and the cultivation suggestions load after render.
 *
 * The year comes from an optional `calendar` search parameter (set when navigating here from a
 * page of a year), and is otherwise the current year.
 */
export async function loader({ request, params, url }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", {
        status: 400,
        statusText: "Farm ID is required",
      })
    }

    const session = await getSession(request)

    let activeYear = new Date().getFullYear().toString()
    const calendarParam = url.searchParams.get("calendar")
    if (calendarParam) {
      const year = Number(calendarParam)
      if (isSupportedYear(year)) {
        activeYear = calendarParam
      } else {
        const searchParams = new URLSearchParams(url.searchParams)
        searchParams.set("calendar", activeYear)
        return redirect(`/farm/${b_id_farm}?${searchParams.toString()}`)
      }
    }

    const [facts, farms] = await Promise.all([
      getFarmDashboardFacts(session.principal_id, b_id_farm, activeYear, url.pathname),
      // The farms of the user, for the farm switcher
      getFarms(fdm, session.principal_id),
    ])

    return {
      ...facts,
      activeYear,
      farmOptions: farms.map((farm) => ({
        b_id_farm: farm.b_id_farm,
        b_name_farm: farm.b_name_farm,
      })),
      isRvoConfigured: getRvoCredentials() !== undefined,
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/**
 * Handles action requests for the farm dashboard, such as batch-accepting BRP cultivation suggestions in a single step.
 */
export async function action({ request, params, url }: ActionFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400 })
    }

    const session = await getSession(request)

    const farmWritePermission = await checkPermission(
      fdm,
      "farm",
      "write",
      b_id_farm,
      session.principal_id,
      url.pathname,
      false,
    )
    if (!farmWritePermission) {
      throw data("U heeft geen schrijfrechten op dit bedrijf.", { status: 403 })
    }

    const formData = await request.formData()
    const intent = formData.get("intent")

    if (intent === "accept_all_suggestions") {
      let activeYear = new Date().getFullYear().toString()
      const calendarValue = formData.get("calendar")
      if (typeof calendarValue === "string") {
        const year = Number(calendarValue)
        if (isSupportedYear(year)) {
          activeYear = calendarValue
        }
      }
      const timeframe = getTimeframe({ calendar: activeYear })

      const selectedBIds = formData.getAll("selected_b_id").map(String)
      if (selectedBIds.length === 0) {
        throw data("Geen percelen geselecteerd.", { status: 400 })
      }

      // Fetch fields and cultivations for the farm
      const [fields, cultivationsByField] = await Promise.all([
        getFields(fdm, session.principal_id, b_id_farm, timeframe),
        getCultivationsForFarm(fdm, session.principal_id, b_id_farm, timeframe),
      ])

      const fieldsMissingCultivation = fields
        .filter((field) => selectedBIds.includes(field.b_id))
        .filter(
          (field) => !getMainCultivation(cultivationsByField.get(field.b_id) ?? [], activeYear),
        )

      // The suggestions of all selected fields, with one database read for the farm and a limited
      // number of NMI API requests at the same time
      const suggestions = await getCultivationSuggestionResultsForFarm(
        fdm,
        session.principal_id,
        b_id_farm,
        fieldsMissingCultivation.map((field) => field.b_id),
        activeYear,
        getNmiApiKey(),
        { concurrency: CULTIVATION_SUGGESTION_CONCURRENCY },
      )
      const suggestedFields = fieldsMissingCultivation.flatMap((field) => {
        const result = suggestions.get(field.b_id)
        return result?.status === "suggested" ? [{ b_id: field.b_id, ...result.suggestion }] : []
      })

      let acceptedCount = 0
      let failedCount = 0

      for (const fieldsChunk of chunk(suggestedFields, CULTIVATION_SUGGESTION_CONCURRENCY)) {
        const results = await Promise.allSettled(
          fieldsChunk.map(async (suggestion) => {
            await addCultivation(
              fdm,
              session.principal_id,
              suggestion.b_lu_catalogue,
              suggestion.b_id,
              suggestion.b_lu_start,
              suggestion.b_lu_end,
            )

            captureEvent(session.principal_id, "cultivation_added", {
              b_id_farm,
              b_id: suggestion.b_id,
              b_lu_catalogue: suggestion.b_lu_catalogue,
              calendar: activeYear,
              source: "batch_brp_suggestion",
            })
          }),
        )

        for (const res of results) {
          if (res.status === "fulfilled") {
            acceptedCount++
          } else {
            failedCount++
          }
        }
      }

      let message: string
      if (failedCount > 0) {
        if (acceptedCount > 0) {
          message = `${acceptedCount} ${acceptedCount === 1 ? "hoofdteelt" : "hoofdteelten"} toegevoegd, ${failedCount} ${failedCount === 1 ? "perceel" : "percelen"} mislukt.`
        } else {
          message = `Het toevoegen van BRP-hoofdteelten is mislukt voor ${failedCount} ${failedCount === 1 ? "perceel" : "percelen"}.`
        }
      } else {
        if (acceptedCount > 0) {
          message = `${acceptedCount} ${acceptedCount === 1 ? "hoofdteelt" : "hoofdteelten"} succesvol toegevoegd! 🎉`
        } else {
          message = "Geen BRP-voorstellen beschikbaar om toe te voegen."
        }
      }

      return dataWithSuccess({ acceptedCount, failedCount }, { message })
    }

    throw data("Ongeldige actie", { status: 400 })
  } catch (error) {
    // extractFormValuesFromRequest already turned validation errors into a toast response
    if (isToastResponse(error)) return error
    return handleActionError(error)
  }
}

export default function FarmDashboardIndex() {
  const loaderData = useLoaderData<typeof loader>()
  const calendar = useCalendarStore((state) => state.calendar)
  const setCalendar = useCalendarStore((state) => state.setCalendar)
  const [searchParams, setSearchParams] = useSearchParams()

  // Fill the calculation cache in the background, so the calculation pages open faster. Only for
  // the year that stays: without a year in the URL, the page first switches to the selected year.
  useFarmWarmup(
    loaderData.b_id_farm,
    loaderData.activeYear,
    loaderData.fields.count > 0 &&
      (searchParams.get("calendar") === loaderData.activeYear ||
        calendar === loaderData.activeYear),
  )

  const lastRedirectedCalendarVal = useRef(loaderData.activeYear)
  const pendingCalendarVal = useRef<string | null>(null)
  // Set the selected calendar year to what is sent from the server
  useEffect(() => {
    if (searchParams.get("calendar") === loaderData.activeYear) {
      pendingCalendarVal.current = loaderData.activeYear
      setCalendar(loaderData.activeYear)
    }
  }, [loaderData.activeYear, searchParams, setCalendar])

  useEffect(() => {
    if (pendingCalendarVal.current !== null) {
      if (calendar !== pendingCalendarVal.current) {
        return
      }
      pendingCalendarVal.current = null
    }
    if (
      calendar &&
      calendar !== lastRedirectedCalendarVal.current &&
      loaderData.activeYear !== calendar
    ) {
      setSearchParams({ ...Object.fromEntries(searchParams.entries()), calendar: calendar })
      lastRedirectedCalendarVal.current = calendar
    }
  }, [loaderData.activeYear, searchParams, setSearchParams, calendar, setCalendar])

  const { b_id_farm, activeYear } = loaderData

  return (
    <PageContainer>
      <Header
        action={{
          to: "/",
          label: "Naar overzicht bedrijven",
          disabled: false,
        }}
      >
        <HeaderFarm b_id_farm={b_id_farm} farmOptions={loaderData.farmOptions} />
      </Header>
      <div>
        <FarmDashboardHeader
          b_id_farm={b_id_farm}
          name={loaderData.farm.b_name_farm ?? ""}
          roleLabel={loaderData.farm.roleLabel}
          fieldCount={loaderData.fields.count}
          area={loaderData.fields.area}
          characteristics={loaderData.characteristics}
          calendar={activeYear}
          onCalendarChange={setCalendar}
          accessCount={loaderData.accessCount}
        />
        <FarmContent>
          {/* Remounted per farm and year, so nothing of another year shows while it loads */}
          <DashboardBody key={`${b_id_farm}:${activeYear}`} data={loaderData} />
        </FarmContent>
      </div>
    </PageContainer>
  )
}

function gettingStartedSteps(facts: FarmDashboardFacts) {
  return {
    fields: facts.fields.count > 0,
    mainCultivations: facts.fields.count > 0 && facts.fields.missingMainCultivation.length === 0,
    characteristics: facts.characteristics.grazingIntentionRecorded,
    soil: facts.soil.fieldsMeasured > 0,
    fertilizer: facts.fertilizer.applicationCount > 0,
  }
}

type DashboardData = ReturnType<typeof useLoaderData<typeof loader>>

/** The body of the dashboard for one farm and year. */
function DashboardBody({ data }: { data: DashboardData }) {
  const { b_id_farm, activeYear: calendar, canWrite } = data

  const gettingStarted = (
    <GettingStarted
      b_id_farm={b_id_farm}
      calendar={calendar}
      canWrite={canWrite}
      isRvoConfigured={data.isRvoConfigured}
      steps={gettingStartedSteps(data)}
    />
  )

  // A farm without fields: only the way to start
  if (data.fields.count === 0) {
    return <div className="max-w-4xl pb-10">{gettingStarted}</div>
  }
  return <DashboardWithFields data={data} gettingStarted={gettingStarted} />
}

/** The dashboard of a farm with fields; loads the calculated blocks after render. */
function DashboardWithFields({
  data,
  gettingStarted,
}: {
  data: DashboardData
  gettingStarted: React.ReactNode
}) {
  const { b_id_farm, activeYear: calendar, canWrite } = data

  // Mineralization is a Labs feature behind a flag; until hydration the flag is unknown
  const isHydrated = useHydrated()
  const mineralizationFlag = useFeatureFlagEnabled("mineralization")
  const showMineralization = isHydrated && (mineralizationFlag ?? true)

  const blocks = {
    norms: useDashboardBlock<NormsBlockData>(b_id_farm, calendar, "norms"),
    advice: useDashboardBlock<AdviceBlockData>(b_id_farm, calendar, "advice"),
    balances: useDashboardBlock<BalancesBlockData>(b_id_farm, calendar, "balances"),
    soil: useDashboardBlock<SoilBlockData>(b_id_farm, calendar, "soil"),
    mineralization: useDashboardBlock<MineralizationBlockData>(
      b_id_farm,
      calendar,
      "mineralization",
      showMineralization,
    ),
    reports: useDashboardBlock<ReportsBlockData>(b_id_farm, calendar, "reports"),
  }

  const calculated: CalculatedAttentionInput = {
    norms: blockValue(blocks.norms, (norms) => norms),
    nitrogenBalance: blockValue(blocks.balances, (balances) => balances.nitrogen),
    soilIndicators: blockValue(blocks.soil, (soil) => ({
      lowest: soil.lowest,
      fieldsWithOpenMeasures: soil.fieldsWithOpenMeasures ?? 0,
    })),
    fertilizerPlan: blockValue(blocks.reports, (reports) =>
      reports.latestPlan ? { outdated: reports.latestPlan.status === "expired" } : null,
    ),
    // Before hydration the flag is unknown: wait instead of showing "nothing to do"
    mineralization: isHydrated
      ? blockValue(blocks.mineralization, (mineralization) => ({
          fieldsNeedingAttention: mineralization.needingAttention,
        }))
      : undefined,
  }

  const showGettingStarted = isNewFarm({
    withMainCultivation: data.fields.withMainCultivation,
    grazingIntentionRecorded: data.characteristics.grazingIntentionRecorded,
    applicationCount: data.fertilizer.applicationCount,
    harvestCount: data.harvest.harvestCount,
  })

  return (
    <div className="space-y-10 pb-10">
      {showGettingStarted && <div className="max-w-4xl">{gettingStarted}</div>}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <FarmAttention data={data} calculated={calculated} />
        <FarmMap
          b_id_farm={b_id_farm}
          calendar={calendar}
          geojson={data.map.geojson}
          legend={data.map.legend}
          areaWithoutMain={data.map.areaWithoutMain}
        />
      </div>
      <FarmDataStrip
        b_id_farm={b_id_farm}
        calendar={calendar}
        canWrite={canWrite}
        fields={{
          count: data.fields.count,
          withMainCultivation: data.fields.withMainCultivation,
        }}
        soil={data.soil}
        fertilizer={data.fertilizer}
        harvest={data.harvest}
        addFields={
          <AddFieldsMenu
            b_id_farm={b_id_farm}
            calendar={calendar}
            isRvoConfigured={data.isRvoConfigured}
            variant="outline"
            size="sm"
          />
        }
      />
      {data.grazing && (
        <FarmGrazing
          b_id_farm={b_id_farm}
          calendar={calendar}
          canWrite={canWrite}
          grazing={data.grazing}
        />
      )}
      <FarmCalculations
        b_id_farm={b_id_farm}
        calendar={calendar}
        canWrite={canWrite}
        norms={blocks.norms ?? LOADING}
        advice={blocks.advice ?? LOADING}
        balances={blocks.balances ?? LOADING}
        soil={blocks.soil ?? LOADING}
        mineralization={blocks.mineralization}
        reports={blocks.reports ?? LOADING}
      />
    </div>
  )
}

const LOADING = { status: "loading" } as const

/** The facts of the attention rules that come from the calculated blocks. */
type CalculatedAttentionInput = Pick<
  FarmAttentionInput,
  "norms" | "nitrogenBalance" | "soilIndicators" | "fertilizerPlan" | "mineralization"
>

/**
 * "Dit vraagt aandacht" with the review of the cultivation suggestions. The suggestions come from
 * the NMI API through a resource route, after render; the open data requests from the farm
 * layout, which counts them for the sidebar.
 */
function FarmAttention({
  data,
  calculated,
}: {
  data: DashboardData
  calculated: CalculatedAttentionInput
}) {
  const { b_id_farm, activeYear: calendar, canWrite } = data
  const missing = data.fields.missingMainCultivation

  const suggestionsUrl =
    canWrite && missing.length > 0 ? `/farm/${b_id_farm}/${calendar}/cultivation-suggestions` : null
  const suggestionsFetcher = useFetcher<{ suggestions: Record<string, CultivationSuggestion> }>({
    key: `cultivation-suggestions:${b_id_farm}:${calendar}`,
  })
  const { load: loadSuggestions } = suggestionsFetcher
  useEffect(() => {
    if (suggestionsUrl) void loadSuggestions(suggestionsUrl)
  }, [suggestionsUrl, loadSuggestions])
  const suggestions = suggestionsUrl ? suggestionsFetcher.data?.suggestions : {}

  const suggestedFields: FieldCultivationSuggestion[] = missing.map((field) => {
    const suggestion = suggestions?.[field.b_id]
    return {
      b_id: field.b_id,
      b_name: field.b_name,
      result: suggestion ? { status: "suggested", suggestion } : { status: "unavailable" },
    }
  })
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewKey, setReviewKey] = useState(0)

  // Counted by the farm layout for the sidebar; a redirect has no data
  const layoutData = useRouteLoaderData<typeof farmLayoutLoader>("routes/farm")
  const requestsNeedingAttention =
    layoutData && "requestsNeedingAttention" in layoutData
      ? layoutData.requestsNeedingAttention
      : null

  const input: FarmAttentionInput = {
    b_id_farm,
    calendar,
    currentYear: data.currentYear,
    canWrite,
    fields: { count: data.fields.count, missingMainCultivation: missing.length },
    cultivationSuggestions: suggestions ? Object.keys(suggestions).length : undefined,
    harvestsMissing: data.harvest.missing,
    soil: {
      fieldsWithoutAnalysis: data.soil.fieldsWithoutAnalysis,
      fieldsWithOldAnalysis: data.soil.fieldsWithOldAnalysis,
    },
    dataRequestsWaiting: requestsNeedingAttention ? undefined : null,
    // The bar shows for every farm with herds; the row only for a farm with dairy cows
    weidemelk: data.grazing?.isDairy
      ? {
          qualifyingDays: data.grazing.summary.weidemelkDays,
          plannedDays: data.grazing.summary.weidemelkPlannedDays,
          remainingSeasonDays: data.grazing.remainingSeasonDays,
        }
      : null,
    grazingToday: data.grazing?.grazingToday ?? null,
    ...calculated,
  }

  const list = (dataRequestsWaiting: FarmAttentionInput["dataRequestsWaiting"]) => {
    const withRequests = { ...input, dataRequestsWaiting }
    return (
      <AttentionList
        b_id_farm={b_id_farm}
        calendar={calendar}
        items={getAttentionItems(withRequests)}
        pending={hasPendingCalculations(withRequests)}
        onReviewSuggestions={() => {
          setReviewKey((key) => key + 1)
          setReviewOpen(true)
        }}
      />
    )
  }

  return (
    <>
      {requestsNeedingAttention ? (
        <Suspense fallback={list(undefined)}>
          <WithResolved promise={requestsNeedingAttention}>{(count) => list(count)}</WithResolved>
        </Suspense>
      ) : (
        list(null)
      )}
      {canWrite && (
        <CultivationReviewDialog
          key={reviewKey}
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          cultivationYear={calendar}
          fields={suggestedFields}
        />
      )}
    </>
  )
}

/** Renders its children with the value of a promise; suspends until it resolves. */
function WithResolved<T>({
  promise,
  children,
}: {
  promise: Promise<T>
  children: (value: T) => React.ReactNode
}) {
  return children(use(promise))
}
