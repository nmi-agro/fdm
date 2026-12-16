import type { Geometry } from "geojson"
import {
  enrichCurrentSoilDataWithNlv,
  isNormsYear,
  NormNotApplicableError,
} from "@nmi-agro/fdm-calculator"
import {
  calculateDose,
  calculateNitrogenBalance,
  calculateOrganicMatterBalance,
  calculatePhosphateBalance,
  collectGrazingInputForBalances,
  collectInputForNitrogenBalance,
  collectInputForOrganicMatterBalance,
  collectInputForPhosphateBalance,
  getNutrientAdvice,
  type PhosphateBalanceField,
  getSoilParameterEstimates,
} from "@nmi-agro/fdm-calculator"
import {
  checkPermission,
  type Cultivation,
  type Drainage,
  type SubpolderStatus,
  fdmSchema,
  getCultivations,
  getCultivationsForFarm,
  getCultivationsFromCatalogue,
  getCurrentSoilData,
  getDrainages,
  getField,
  getFields,
  getFertilizerApplications,
  getFertilizers,
  getHarvestsForFarm,
  getMeasures,
  getParametersForHarvestCat,
  getSoilAnalyses,
  getSoilParametersDescription,
  getSubpolderStatuses,
  isDrained,
  listAvailableAcquiringMethods,
} from "@nmi-agro/fdm-core"
import { getCultivationCatalogue, getLastCultivationAvailabilityYear } from "@nmi-agro/fdm-data"
import { simplify } from "@turf/simplify"
import { cn } from "cn"
import { useEffect } from "react"
import { data, type LoaderFunctionArgs, type MetaFunction, useLoaderData } from "react-router"
import type {
  AsyncTileResult,
  FieldDashboardBlnSummary,
  FieldDashboardCultivationHistoryEntry,
  FieldDashboardData,
  FieldDashboardDrainageSummary,
  FieldDashboardFertilizerAsyncSummary,
  FieldDashboardNitrogenBalanceSummary,
  FieldDashboardNormSummary,
  FieldDashboardNutrientAdviceSummary,
  FieldDashboardOrganicMatterBalanceSummary,
  FieldDashboardPhosphateBalanceSummary,
} from "~/components/blocks/field-dashboard/types"
import type { CultivationSuggestionResult } from "~/lib/cultivation-suggestion.server"
import {
  formatPhosphateAim,
  getPhosphateStatus,
  getPhosphateYearsToThreshold,
  NMI_ESTIMATE_SOURCE,
} from "~/components/blocks/balance/phosphate-format"
import {
  buildFieldDashboardRegistry,
  FIELD_DASHBOARD_SECTIONS,
} from "~/components/blocks/field-dashboard/registry"
import { FieldDashboardSectionHeading } from "~/components/blocks/field-dashboard/tile"
import { getHarvestParameterLabel } from "~/components/blocks/harvest/parameters"
import {
  getEffectiveHarvestable,
  getHarvestDateTerm,
  getHarvestTerm,
} from "~/components/blocks/harvest/utils"
import { constructSoilDataCards } from "~/components/blocks/soil/cards"
import {
  getSoilAnalysisDownloadName,
  getSoilAnalysisTitle,
} from "~/components/blocks/soil/download"
import { useAnalytics } from "~/hooks/use-analytics"
import { getIndicatorsForField } from "~/integrations/bln3.server"
import { getNorms } from "~/integrations/calculator"
import { getMapStyle } from "~/integrations/map"
import { getNmiApiKey } from "~/integrations/nmi.server"
import { getFieldAggregationScore } from "~/lib/aggregations"
import { getSession } from "~/lib/auth.server"
import { isBcsAnalysis } from "~/lib/bcs"
import { deriveBcsScores } from "~/lib/bcs-derived.server"
import { computeBcs } from "~/lib/bcs.server"
import { getTimeframe } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { isCultivationUnavailableInPeriod } from "~/lib/cultivation-availability"
import { getCultivationSuggestionResult } from "~/lib/cultivation-suggestion.server"
import { handleLoaderError, reportError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import { getIndicatorInfo, getScoreTier, getScoreVerdict, scoreToDisplay } from "~/lib/indicators"

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => {
  const fieldName = loaderData?.field?.b_name ?? "Perceel"
  return [
    { title: `${fieldName} | Dashboard | ${clientConfig.name}` },
    {
      name: "description",
      content: `Overzicht van perceel ${fieldName} met teelt, bemesting, bodem en maatregelen.`,
    },
  ]
}

function toIsoString(value: Date | string | null | undefined) {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : value
}

function toDate(value: Date | string | null | undefined) {
  if (!value) return undefined
  return value instanceof Date ? value : new Date(value)
}

/** The drainage and onderbemaling of a field in a timeframe, for the dashboard tile. */
function summarizeDrainage(
  drainages: Drainage[],
  subpolderStatuses: SubpolderStatus[],
  timeframe: ReturnType<typeof getTimeframe>,
): FieldDashboardDrainageSummary {
  // getDrainages returns the newest first
  const drainage = drainages[0]
  // The statuses come in ascending order, the last earlier one included: the newest one holds at
  // the end of the timeframe, so a status that ended during the year is not shown as current
  const latestStatus = subpolderStatuses.at(-1)
  const subpolder = latestStatus?.b_subpolder ?? null
  // When that status began during the timeframe, say since when, so a status known only from
  // December is not read as one for the whole year
  const timeframeStart = timeframe.start?.getTime() ?? Number.NEGATIVE_INFINITY
  const subpolderSince =
    latestStatus && latestStatus.b_subpolder_date.getTime() > timeframeStart
      ? toIsoString(latestStatus.b_subpolder_date)
      : null
  if (!drainage) return { current: null, subpolder, subpolderSince }

  const typeLabel =
    fdmSchema.drainageTypeOptions.find((option) => option.value === drainage.b_drainage_type)
      ?.label ?? drainage.b_drainage_type
  // The levels come in ascending order, the last earlier one included
  const latestLevel = drainage.levels.at(-1)
  return {
    current: {
      typeLabel,
      drained: isDrained(drainage),
      start: toIsoString(drainage.b_drainage_start),
      end: toIsoString(drainage.b_drainage_end),
      depth: drainage.b_drainage_depth,
      spacing: drainage.b_drainage_spacing,
      level: latestLevel?.b_drainage_level ?? null,
      levelSince: toIsoString(latestLevel?.b_drainage_level_date),
      lastFlushing: toIsoString(drainage.flushings[0]?.b_drainage_flushing_date),
    },
    subpolder,
    subpolderSince,
  }
}

function buildErrorResult<T>(message: string): AsyncTileResult<T> {
  return { status: "error", message }
}

// Sanitizes thrown errors before surfacing them to the client: logs/reports the real error via
// `reportError` (Sentry + console), but returns a generic Dutch message so no internal exception
// text (stack traces, SQL errors, etc.) ever reaches the browser.
function buildSanitizedErrorResult<T>(
  error: unknown,
  tags: Record<string, string>,
  context?: Record<string, unknown>,
): AsyncTileResult<T> {
  reportError(error, tags, context)
  return buildErrorResult("Deze gegevens konden niet worden opgehaald. Probeer het later opnieuw.")
}

function buildUnavailableResult<T>(message: string): AsyncTileResult<T> {
  return { status: "unavailable", message }
}

function buildEmptyResult<T>(message: string): AsyncTileResult<T> {
  return { status: "empty", message }
}

// Shared shape for the nitrogen/organic-matter balance tiles: both check the bufferstrip
// exemption, collect balance input, calculate the farm-wide balance, then pick out and shape
// this field's result. Only the balance-specific collect/calculate functions and the final
// data mapping differ between the two callers.
async function computeFieldBalanceResult<TData>(options: {
  isBufferstrip: boolean
  bufferstripMessage: string
  collectInput: () => Promise<unknown>
  calculate: (input: unknown) => Promise<{
    fields: Array<{ b_id: string; errorMessage?: string; balance?: unknown; exclusion?: string }>
  }>
  b_id: string
  /** Message when the calculator leaves the field out (e.g. nature), or `undefined` */
  exclusionMessage?: (exclusion: string) => string
  missingParamsMessage: string
  genericErrorMessage: string
  emptyMessage: string
  mapResult: (fieldResult: { b_id: string; errorMessage?: string; balance?: unknown }) => TData
  reportTags: Record<string, string>
  reportContext: Record<string, unknown>
}): Promise<AsyncTileResult<TData>> {
  const {
    isBufferstrip,
    bufferstripMessage,
    collectInput,
    calculate,
    b_id,
    missingParamsMessage,
    genericErrorMessage,
    emptyMessage,
    mapResult,
    reportTags,
    reportContext,
    exclusionMessage,
  } = options

  if (isBufferstrip) {
    return buildUnavailableResult(bufferstripMessage)
  }

  try {
    const input = await collectInput()
    const result = await calculate(input)
    const fieldResult = result.fields.find((entry) => entry.b_id === b_id)

    if (fieldResult?.errorMessage) {
      reportError(fieldResult.errorMessage, reportTags, reportContext)
      return buildErrorResult(
        fieldResult.errorMessage.match(/Missing required soil parameters/)
          ? missingParamsMessage
          : genericErrorMessage,
      )
    }

    if (fieldResult?.exclusion && exclusionMessage) {
      return buildUnavailableResult(exclusionMessage(fieldResult.exclusion))
    }

    if (!fieldResult?.balance) {
      return buildEmptyResult(emptyMessage)
    }

    return { status: "ready", data: mapResult(fieldResult) }
  } catch (error) {
    return buildSanitizedErrorResult(error, reportTags, reportContext)
  }
}

function formatRequirementItem(
  label: string,
  current: number,
  target: number,
  unit: string,
): FieldDashboardNutrientAdviceSummary["items"][number] {
  return {
    label,
    current: Math.round(current),
    target: Math.round(target),
    unit,
  }
}

function formatNormItem(
  label: string,
  used: number,
  limit: number,
  unit: string,
): FieldDashboardNormSummary["items"][number] {
  return {
    label,
    used: Math.round(used),
    limit: Math.round(limit),
    unit,
  }
}

/**
 * Resolves FDM-registered main cultivations across candidate years (including active calendar year,
 * current year, and any estimated years from NMI). For every year where `getMainCultivation`
 * resolves an active FDM cultivation, returns an entry with `source: "fdm"`.
 */
function getFdmCultivationHistoryEntries(
  allCultivations: Cultivation[],
  calendar: string,
  extraYears: number[] = [],
): FieldDashboardCultivationHistoryEntry[] {
  const currentYear = new Date().getFullYear()
  const calendarYear = Number(calendar)

  const yearsSet = new Set<number>([calendarYear, currentYear, ...extraYears])

  for (const cultivation of allCultivations) {
    const startYear = toDate(cultivation.b_lu_start)?.getFullYear()
    const endYear =
      toDate(cultivation.b_lu_end)?.getFullYear() ?? Math.max(calendarYear, currentYear)
    if (startYear != null) {
      for (let y = startYear; y <= endYear; y++) {
        yearsSet.add(y)
      }
    }
  }

  const sortedYears = Array.from(yearsSet).sort((a, b) => b - a)

  const history: FieldDashboardCultivationHistoryEntry[] = []
  for (const year of sortedYears) {
    const cultivationForYear = getMainCultivation(allCultivations, String(year))
    if (!cultivationForYear) continue
    history.push({
      year,
      b_lu_catalogue: cultivationForYear.b_lu_catalogue,
      b_lu_name: cultivationForYear.b_lu_name ?? undefined,
      b_lu_croprotation: cultivationForYear.b_lu_croprotation ?? undefined,
      b_lu_rest_oravib: cultivationForYear.b_lu_rest_oravib ?? false,
      source: "fdm",
    })
  }

  return history
}

export async function loader({ request, params, url }: LoaderFunctionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    const b_id = params.b_id
    const calendar = params.calendar

    if (!b_id_farm) {
      throw data("Farm ID is required", { status: 400, statusText: "Farm ID is required" })
    }
    if (!b_id) {
      throw data("Field ID is required", { status: 400, statusText: "Field ID is required" })
    }
    if (!calendar) {
      throw data("Calendar is required", { status: 400, statusText: "Calendar is required" })
    }

    const session = await getSession(request)
    const timeframe = getTimeframe(params)
    const pathname = url.pathname

    const [
      field,
      fields,
      cultivations,
      allCultivations,
      fertilizerApplications,
      fertilizers,
      currentSoilDataRaw,
      soilAnalyses,
      measures,
      harvestsForUrlFarm,
      drainages,
      subpolderStatuses,
    ] = await Promise.all([
      getField(fdm, session.principal_id, b_id),
      getFields(fdm, session.principal_id, b_id_farm, timeframe),
      getCultivations(fdm, session.principal_id, b_id, timeframe),
      // Fetched without a timeframe to cover the field's full multi-year cultivation history
      getCultivations(fdm, session.principal_id, b_id),
      getFertilizerApplications(fdm, session.principal_id, b_id, timeframe),
      getFertilizers(fdm, session.principal_id, b_id_farm),
      getCurrentSoilData(fdm, session.principal_id, b_id, timeframe),
      getSoilAnalyses(fdm, session.principal_id, b_id, {
        start: null,
        end: timeframe.end,
      }),
      getMeasures(fdm, session.principal_id, b_id, timeframe),
      // One read for the harvests of all cultivations, instead of one per cultivation
      getHarvestsForFarm(fdm, session.principal_id, b_id_farm, timeframe),
      getDrainages(fdm, session.principal_id, b_id, timeframe),
      getSubpolderStatuses(fdm, session.principal_id, b_id, timeframe),
    ])

    const currentSoilData = enrichCurrentSoilDataWithNlv(currentSoilDataRaw)

    if (!field) {
      throw data("Unable to find field", { status: 404, statusText: "Unable to find field" })
    }

    // The harvests were read for the farm in the URL. A field of another farm (only a hand-made
    // URL) reads the harvests of its own farm, so they don't depend on the URL.
    const harvestsForFarm =
      field.b_id_farm === b_id_farm
        ? harvestsForUrlFarm
        : await getHarvestsForFarm(fdm, session.principal_id, field.b_id_farm, timeframe)

    const fieldWritePermission = !!(await checkPermission(
      fdm,
      "field",
      "write",
      b_id,
      session.principal_id,
      pathname,
      false,
    ))

    const farmFieldsGeoJson = {
      type: "FeatureCollection" as const,
      features: fields
        .filter((candidate) => candidate.b_geometry)
        .map((candidate) => ({
          type: "Feature" as const,
          properties: {
            b_id: candidate.b_id,
            b_name: candidate.b_name,
            b_area: candidate.b_area,
          },
          geometry: simplify(candidate.b_geometry as Geometry, {
            tolerance: 0.00001,
            highQuality: true,
          }),
        })),
    }

    const selectedFieldGeoJson = {
      type: "FeatureCollection" as const,
      features: farmFieldsGeoJson.features.filter((feature) => feature.properties.b_id === b_id),
    }

    const harvestsByCultivation = Object.fromEntries(
      cultivations.map(
        (cultivation) => [cultivation.b_lu, harvestsForFarm.get(cultivation.b_lu) ?? []] as const,
      ),
    )

    const mainCultivation = getMainCultivation(cultivations, calendar)
    const activeCultivation = mainCultivation ?? null
    const hasDefaultCultivation = !!mainCultivation
    // "not_configured" doubles as "nothing to show" here when a default cultivation already
    // exists — CultivationSuggestionStatusBanner renders null for that status either way.
    // Deferred (not awaited) so a slow/unavailable NMI lookup never blocks the rest of the
    // field dashboard — consumed via `dashboard.asyncInsights.cultivationSuggestion` and an
    // <Await> boundary, same as the other NMI-backed tiles (cultivation history, bln, etc.).
    const cultivationSuggestionPromise: Promise<CultivationSuggestionResult> = hasDefaultCultivation
      ? Promise.resolve({ status: "not_configured" })
      : getCultivationSuggestionResult(
          fdm,
          session.principal_id,
          b_id_farm,
          b_id,
          calendar,
          getNmiApiKey(),
        )

    const cultivationSummary = activeCultivation
      ? {
          id: activeCultivation.b_lu,
          name: activeCultivation.b_lu_name ?? "Onbekend gewas",
          startDate: toIsoString(activeCultivation.b_lu_start),
          endDate: toIsoString(activeCultivation.b_lu_end),
          detailHref: `./cultivation/${activeCultivation.b_lu}`,
          b_lu_croprotation: activeCultivation.b_lu_croprotation,
          b_lu_harvestable: getEffectiveHarvestable(
            activeCultivation.b_lu_harvestable,
            activeCultivation.b_lu_croprotation,
          ),
          harvestTermPlural: getHarvestTerm(
            activeCultivation.b_lu_croprotation,
            true,
            activeCultivation.b_lu_harvestable,
          ),
          harvestDateTerm: getHarvestDateTerm(
            activeCultivation.b_lu_croprotation,
            activeCultivation.b_lu_harvestable,
          ),
          harvests: (harvestsByCultivation[activeCultivation.b_lu] ?? [])
            .slice()
            .sort(
              (
                a: (typeof harvestsByCultivation)[string][number],
                b: (typeof harvestsByCultivation)[string][number],
              ) =>
                new Date(b.b_lu_harvest_date ?? 0).getTime() -
                new Date(a.b_lu_harvest_date ?? 0).getTime(),
            )
            .map((harvest: (typeof harvestsByCultivation)[string][number]) => {
              const parameters = getParametersForHarvestCat(activeCultivation.b_lu_harvestcat)
              const analyses = harvest.harvestable?.harvestable_analyses?.[0]
              const metrics = parameters
                .map((parameter) => ({
                  label: parameter,
                  value: analyses?.[parameter],
                }))
                .filter((metric) => metric.value != null)
                .slice(0, 3)
                .map((metric) => ({
                  label: getHarvestParameterLabel(metric.label),
                  value: String(metric.value),
                }))

              return {
                id: harvest.b_id_harvesting,
                date: toIsoString(harvest.b_lu_harvest_date),
                detailHref: `./cultivation/${activeCultivation.b_lu}/harvest/${harvest.b_id_harvesting}`,
                metrics,
              }
            }),
        }
      : null

    const initialFdmHistory = getFdmCultivationHistoryEntries(allCultivations, calendar)

    const dose = calculateDose({
      applications: fertilizerApplications,
      fertilizers,
    }).dose

    const filteredSoilAnalyses = soilAnalyses.filter((analysis) => !isBcsAnalysis(analysis))
    const sourceParam = getSoilParametersDescription().find((item) => item.parameter === "a_source")
    const basisCards = constructSoilDataCards(currentSoilData, getSoilParametersDescription())
      .filter((card) =>
        [
          "b_soiltype_agr",
          "a_som_loi",
          "a_p_al",
          "a_p_cc",
          "a_clay_mi",
          "d_n_supply_base",
        ].includes(card.parameter),
      )
      .map(({ zones, coverage, has_coverage_warning, ...card }) => ({
        ...card,
        zoneCount: zones.length,
        coverage,
        hasCoverageWarning: has_coverage_warning,
        date: toIsoString(card.date),
        sourceLabel:
          sourceParam?.options?.find((option) => option.value === card.source)?.label ??
          card.source ??
          "Onbekend",
      }))

    const latestAnalysis = filteredSoilAnalyses
      .slice()
      .sort(
        (a, b) =>
          new Date(b.b_sampling_date ?? b.a_date ?? 0).getTime() -
          new Date(a.b_sampling_date ?? a.a_date ?? 0).getTime(),
      )[0]

    const latestAnalysisPdf = latestAnalysis?.a_file_path
      ? {
          a_id: latestAnalysis.a_id,
          filename: getSoilAnalysisDownloadName(
            latestAnalysis,
            field.b_name,
            getSoilParametersDescription(),
          ),
          title: getSoilAnalysisTitle(latestAnalysis, getSoilParametersDescription()),
        }
      : null

    const measuredCount = filteredSoilAnalyses.filter(
      (analysis) =>
        analysis.a_source && analysis.a_source !== "nl-other-nmi" && analysis.a_source !== "other",
    ).length
    const estimatedCount = filteredSoilAnalyses.filter(
      (analysis) => analysis.a_source === "nl-other-nmi",
    ).length
    const unknownCount = filteredSoilAnalyses.length - measuredCount - estimatedCount

    const latestBcsAnalysis = soilAnalyses
      .filter((analysis) => isBcsAnalysis(analysis))
      .slice()
      .sort(
        (a, b) =>
          new Date(b.b_sampling_date ?? b.a_date ?? 0).getTime() -
          new Date(a.b_sampling_date ?? a.a_date ?? 0).getTime(),
      )[0]

    const bcsSummary = latestBcsAnalysis
      ? await (async () => {
          const { labContext } = await deriveBcsScores(
            fdm,
            session.principal_id,
            b_id,
            new Date(latestBcsAnalysis.b_sampling_date ?? latestBcsAnalysis.a_date ?? new Date()),
          )
          return {
            scores: latestBcsAnalysis,
            ...computeBcs(latestBcsAnalysis, labContext ?? undefined),
            measuredAt: toIsoString(latestBcsAnalysis.b_sampling_date ?? latestBcsAnalysis.a_date),
          }
        })()
      : null

    const showAvailabilityYearWarningPromise = (async function getShowAvailabilityYearWarning() {
      // The catalogue holds the years in which each RVO crop code is available.
      const cultivationCatalogue = activeCultivation
        ? await getCultivationsFromCatalogue(fdm, session.principal_id, b_id_farm)
        : []
      const activeCatalogueItem = activeCultivation
        ? cultivationCatalogue.find(
            (item) => item.b_lu_catalogue === activeCultivation.b_lu_catalogue,
          )
        : undefined
      return activeCultivation
        ? isCultivationUnavailableInPeriod(
            activeCultivation,
            activeCatalogueItem?.b_lu_ya,
            await getLastCultivationAvailabilityYear(),
          )
        : null
    })()

    const cultivationHistoryPromise = (async (): Promise<
      AsyncTileResult<FieldDashboardCultivationHistoryEntry[]>
    > => {
      const nmiApiKey = getNmiApiKey()

      if (!nmiApiKey || !field.b_geometry) {
        return initialFdmHistory.length > 0
          ? { status: "ready", data: initialFdmHistory }
          : buildEmptyResult("Nog geen teelthistorie beschikbaar voor dit perceel.")
      }

      try {
        // `field.b_centroid` was already resolved by the `getField` call above — build the
        // estimates input directly instead of re-fetching the field via
        // `collectInputForSoilParameterEstimates` (which would call `getField` again).
        const [a_lon, a_lat] = field.b_centroid
        const [estimates, cultivationCatalogue] = await Promise.all([
          getSoilParameterEstimates(fdm, { a_lat, a_lon, nmiApiKey }),
          getCultivationCatalogue("brp"),
        ])
        const catalogueMap = new Map(
          cultivationCatalogue.map((item) => [item.b_lu_catalogue, item]),
        )

        const estimatedYears = estimates.cultivations.map((c) => c.year)
        const fdmHistory = getFdmCultivationHistoryEntries(
          allCultivations,
          calendar,
          estimatedYears,
        )
        const fdmYears = new Set(fdmHistory.map((entry) => entry.year))

        // Fill in years not registered in fdm with NMI's BRP-based cultivation-history estimate
        const nmiHistory: FieldDashboardCultivationHistoryEntry[] = estimates.cultivations
          .filter((cultivation) => !fdmYears.has(cultivation.year))
          .map((cultivation) => {
            const b_lu_catalogue = `nl_${cultivation.b_lu_brp}`
            const catalogueItem = catalogueMap.get(b_lu_catalogue)
            return {
              year: cultivation.year,
              b_lu_catalogue,
              b_lu_name: catalogueItem?.b_lu_name ?? "Onbekend gewas",
              b_lu_croprotation: catalogueItem?.b_lu_croprotation ?? "other",
              b_lu_rest_oravib: catalogueItem?.b_lu_rest_oravib ?? false,
              source: "nmi",
            }
          })

        const merged = [...fdmHistory, ...nmiHistory].sort((a, b) => b.year - a.year)

        return merged.length > 0
          ? { status: "ready", data: merged }
          : buildEmptyResult("Nog geen teelthistorie beschikbaar voor dit perceel.")
      } catch (error) {
        // NMI enrichment failed: fall back to the field's own registered history rather than a hard error
        if (initialFdmHistory.length > 0) {
          return { status: "ready", data: initialFdmHistory }
        }
        return buildSanitizedErrorResult(
          error,
          { page: "field-dashboard", scope: "loader", tile: "cultivation-history" },
          { b_id, b_id_farm, timeframe, userId: session.principal_id },
        )
      }
    })()

    // Streamed separately: colours the map by crop rotation without blocking the initial render.
    const fieldCultivationColorsPromise = (async (): Promise<Record<string, string | null>> => {
      try {
        const cultivationsByField = await getCultivationsForFarm(
          fdm,
          session.principal_id,
          b_id_farm,
          timeframe,
        )
        const entries = fields.map((candidate) => {
          if (candidate.b_id === b_id) {
            return [candidate.b_id, activeCultivation?.b_lu_croprotation ?? null] as const
          }
          const fieldCultivations = cultivationsByField.get(candidate.b_id) ?? []
          const active = getMainCultivation(fieldCultivations, calendar) ?? null
          return [candidate.b_id, active?.b_lu_croprotation ?? null] as const
        })
        return Object.fromEntries(entries)
      } catch {
        return {}
      }
    })()

    const fertilizerAsyncPromise = (async (): Promise<FieldDashboardFertilizerAsyncSummary> => {
      const nmiApiKey = getNmiApiKey()

      if (!nmiApiKey) {
        return {
          advice: buildUnavailableResult(
            "Advies is nu niet beschikbaar omdat er geen NMI-koppeling is ingesteld.",
          ),
          norms: buildUnavailableResult(
            "Gebruiksruimte is nu niet beschikbaar omdat de NMI-koppeling voor dit dashboard ontbreekt.",
          ),
        }
      }

      const adviceResult = await (async (): Promise<
        AsyncTileResult<FieldDashboardNutrientAdviceSummary>
      > => {
        if (!activeCultivation) {
          return buildEmptyResult("Voeg eerst een gewas toe om bemestingsadvies te tonen.")
        }

        try {
          const nutrientAdvice = await getNutrientAdvice(fdm, {
            b_lu_catalogue: activeCultivation.b_lu_catalogue,
            b_centroid: field.b_centroid,
            currentSoilData,
            nmiApiKey,
            b_bufferstrip: field.b_bufferstrip,
          })

          return {
            status: "ready",
            data: {
              items: [
                formatRequirementItem("Stikstof", dose.p_dose_n, nutrientAdvice.d_n_req, "kg N"),
                formatRequirementItem("Fosfaat", dose.p_dose_p, nutrientAdvice.d_p_req, "kg P₂O₅"),
                formatRequirementItem("Kalium", dose.p_dose_k, nutrientAdvice.d_k_req, "kg K₂O"),
              ],
            },
          }
        } catch (error) {
          return buildSanitizedErrorResult(
            error,
            { page: "field-dashboard", scope: "loader", tile: "nutrient-advice" },
            { b_id, b_id_farm, timeframe, userId: session.principal_id },
          )
        }
      })()

      const normsResult = await (async (): Promise<AsyncTileResult<FieldDashboardNormSummary>> => {
        if (!isNormsYear(calendar)) {
          return buildUnavailableResult(
            "Gebruiksruimte is alleen beschikbaar voor 2025 tot en met 2027.",
          )
        }

        try {
          const norms = await getNorms({
            fdm,
            principal_id: session.principal_id,
            b_id,
            calendar,
          })

          return {
            status: "ready",
            data: {
              items: [
                formatNormItem(
                  "Stikstof",
                  norms.filling.nitrogen.normFilling,
                  norms.value.nitrogen.normValue,
                  "kg N",
                ),
                formatNormItem(
                  "Fosfaat",
                  norms.filling.phosphate.normFilling,
                  norms.value.phosphate.normValue,
                  "kg P₂O₅",
                ),
                formatNormItem(
                  "Dierlijke mest",
                  norms.filling.manure.normFilling,
                  norms.value.manure.normValue,
                  "kg N",
                ),
                ...(Number.parseInt(calendar, 10) >= 2026 && norms.value.renure
                  ? [
                      formatNormItem(
                        "Renure",
                        norms.filling.renure?.normFilling ?? 0,
                        norms.value.renure.normValue,
                        "kg N",
                      ),
                    ]
                  : []),
              ],
            },
          }
        } catch (error) {
          if (error instanceof NormNotApplicableError) {
            return buildEmptyResult(String(error).replace("NormNotApplicableError: ", ""))
          }
          return buildSanitizedErrorResult(
            error,
            { page: "field-dashboard", scope: "loader", tile: "norms" },
            { b_id, b_id_farm, timeframe, userId: session.principal_id },
          )
        }
      })()

      return {
        advice: adviceResult,
        norms: normsResult,
      }
    })()

    const blnPromise = (async (): Promise<AsyncTileResult<FieldDashboardBlnSummary>> => {
      const nmiApiKey = getNmiApiKey()
      if (!nmiApiKey) {
        return buildUnavailableResult(
          "BLN is nu niet beschikbaar omdat de NMI-koppeling ontbreekt.",
        )
      }

      try {
        const result = await getIndicatorsForField({
          principal_id: session.principal_id,
          b_id,
          timeframe,
        })

        if (!result.score) {
          if (result.inputs.exclusionReason === "no_main_cultivation") {
            return buildEmptyResult(
              "Dit perceel heeft dit jaar geen hoofdteelt en is uitgesloten van BLN3.",
            )
          }
          if (result.inputs.isExcluded) {
            return buildEmptyResult(
              "Dit perceel is een bufferstrook of natuurperceel en is uitgesloten van BLN3.",
            )
          }
          return buildEmptyResult("Nog geen BLN-score beschikbaar voor dit perceel.")
        }

        const mainScore01 =
          getFieldAggregationScore(result.score, "S_BLN") ??
          (result.score.indicators.length > 0
            ? result.score.indicators.reduce((sum, indicator) => sum + indicator.score, 0) /
              result.score.indicators.length
            : null)

        if (mainScore01 == null) {
          return buildEmptyResult("Nog geen BLN-score beschikbaar voor dit perceel.")
        }

        const score = scoreToDisplay(mainScore01)
        const attentionItems = result.score.indicators
          .filter((indicator) => getScoreTier(scoreToDisplay(indicator.score)) !== "green")
          .map((indicator) => {
            const info = getIndicatorInfo(indicator.indicator_id)
            return {
              id: indicator.indicator_id,
              name: info?.name ?? indicator.indicator_id,
              score: scoreToDisplay(indicator.score),
            }
          })
          .sort((a, b) => a.score - b.score)

        const attentionCount = attentionItems.length

        const aggregations = [
          { id: "S_WAT", label: "Water" },
          { id: "S_NUT", label: "Nutriëntenkringloop" },
          { id: "S_CLIM", label: "Klimaat" },
          { id: "S_PROD", label: "Productie" },
        ].map(({ id, label }) => {
          const score01 = getFieldAggregationScore(
            result.score,
            id as Parameters<typeof getFieldAggregationScore>[1],
          )
          return {
            id,
            label,
            score: score01 == null ? null : scoreToDisplay(score01),
          }
        })

        return {
          status: "ready",
          data: {
            score,
            verdict: getScoreVerdict(score),
            attentionCount,
            attentionItems,
            aggregations,
          },
        }
      } catch (error) {
        return buildSanitizedErrorResult(
          error,
          { page: "field-dashboard", scope: "loader", tile: "bln" },
          { b_id, b_id_farm, timeframe, userId: session.principal_id },
        )
      }
    })()

    // The three balances share one read of the grazing data of this field; when it fails, each
    // balance reads it itself
    const grazingPromise = field.b_bufferstrip
      ? Promise.resolve(undefined)
      : collectGrazingInputForBalances(fdm, session.principal_id, b_id_farm, timeframe, b_id).catch(
          () => undefined,
        )

    const nitrogenBalancePromise = computeFieldBalanceResult<FieldDashboardNitrogenBalanceSummary>({
      isBufferstrip: !!field.b_bufferstrip,
      bufferstripMessage: "Bufferstroken hebben geen stikstofbalans.",
      collectInput: async () =>
        collectInputForNitrogenBalance(fdm, session.principal_id, b_id_farm, timeframe, b_id, {
          grazing: await grazingPromise,
        }),
      calculate: (input) =>
        calculateNitrogenBalance(fdm, input as Parameters<typeof calculateNitrogenBalance>[1]),
      b_id,
      missingParamsMessage:
        "Voor dit perceel ontbreken bodemparameters die nodig zijn voor de stikstofbalans.",
      genericErrorMessage: "De stikstofbalans kon niet berekend worden voor dit perceel.",
      emptyMessage:
        "Dit perceel was niet in gebruik in dit jaar, dus er is geen stikstofbalans beschikbaar.",
      mapResult: (fieldResult) => {
        const balance = fieldResult.balance as {
          balance: number
          target: number
          supply: { total: number }
          removal: { total: number }
          emission: { ammonia: { total: number }; nitrate: { total: number } }
        }
        return {
          balance: balance.balance,
          target: balance.target,
          supply: balance.supply.total,
          removal: balance.removal.total,
          emissionAmmonia: balance.emission.ammonia.total,
          emissionNitrate: balance.emission.nitrate.total,
          unit: "kg N/ha",
        }
      },
      reportTags: { page: "field-dashboard", scope: "loader", tile: "nitrogen-balance" },
      reportContext: { b_id, b_id_farm, timeframe, userId: session.principal_id },
    })

    const organicMatterBalancePromise =
      computeFieldBalanceResult<FieldDashboardOrganicMatterBalanceSummary>({
        isBufferstrip: !!field.b_bufferstrip,
        bufferstripMessage: "Bufferstroken hebben geen organische stofbalans.",
        collectInput: async () =>
          collectInputForOrganicMatterBalance(
            fdm,
            session.principal_id,
            b_id_farm,
            timeframe,
            b_id,
            { grazing: await grazingPromise },
          ),
        calculate: (input) => {
          type InputType = Omit<
            Awaited<ReturnType<typeof collectInputForOrganicMatterBalance>>,
            "timeFrame"
          > & { timeFrame: { start: Date; end: Date } }
          return calculateOrganicMatterBalance(fdm, input as InputType)
        },
        b_id,
        missingParamsMessage:
          "Voor dit perceel ontbreken bodemparameters die nodig zijn voor de organische stofbalans.",
        genericErrorMessage: "De organische stofbalans kon niet berekend worden voor dit perceel.",
        emptyMessage:
          "Dit perceel was niet in gebruik in dit jaar, dus er is geen organische stofbalans beschikbaar.",
        mapResult: (fieldResult) => {
          const balance = fieldResult.balance as {
            balance: number
            supply: { total: number }
            degradation: { total: number }
          }
          return {
            balance: balance.balance,
            supply: balance.supply.total,
            degradation: balance.degradation.total,
            unit: "kg OS/ha",
          }
        },
        reportTags: { page: "field-dashboard", scope: "loader", tile: "organic-matter-balance" },
        reportContext: { b_id, b_id_farm, timeframe, userId: session.principal_id },
      })

    const phosphateBalancePromise =
      computeFieldBalanceResult<FieldDashboardPhosphateBalanceSummary>({
        isBufferstrip: !!field.b_bufferstrip,
        bufferstripMessage: "Bufferstroken hebben geen fosfaatbalans.",
        exclusionMessage: (exclusion) =>
          exclusion === "landscape_element"
            ? "Landschapselementen hebben geen fosfaatbalans."
            : exclusion === "nature"
              ? "Natuurpercelen hebben geen fosfaatbalans."
              : "Bufferstroken hebben geen fosfaatbalans.",
        collectInput: async () =>
          collectInputForPhosphateBalance(fdm, session.principal_id, b_id_farm, timeframe, b_id, {
            nmiApiKey: getNmiApiKey(),
            grazing: await grazingPromise,
          }),
        calculate: (input) =>
          calculatePhosphateBalance(fdm, input as Parameters<typeof calculatePhosphateBalance>[1]),
        b_id,
        missingParamsMessage:
          "Voor dit perceel ontbreken bodemparameters die nodig zijn voor de fosfaatbalans.",
        genericErrorMessage: "De fosfaatbalans kon niet berekend worden voor dit perceel.",
        emptyMessage:
          "Dit perceel was niet in gebruik in dit jaar, dus er is geen fosfaatbalans beschikbaar.",
        mapResult: (fieldResult) => {
          const balance = fieldResult.balance as PhosphateBalanceField
          const status = getPhosphateStatus(balance)
          const psd = balance.projection?.psd ?? null
          // The first source is the one the PSD itself comes from (P-ox or a delivered PSD); a
          // later one only supplied Fe-ox and Al-ox for the binding capacity
          const estimated = balance.saturation.analysis_sources[0] === NMI_ESTIMATE_SOURCE
          return {
            balance: balance.balance,
            supply: balance.supply.total,
            removal: balance.removal.total,
            status: status.verdict,
            aim: formatPhosphateAim(status),
            psd: psd?.current.value ?? null,
            threshold: psd?.threshold.value ?? null,
            years: getPhosphateYearsToThreshold(balance),
            psdSource: psd ? (estimated ? "schatting" : "bodemanalyse") : null,
            unit: "kg P₂O₅/ha",
          }
        },
        reportTags: { page: "field-dashboard", scope: "loader", tile: "phosphate-balance" },
        reportContext: { b_id, b_id_farm, timeframe, userId: session.principal_id },
      })

    const dashboardData: FieldDashboardData = {
      b_id,
      b_id_farm,
      calendar,
      field,
      fieldWritePermission,
      acquiringMethodOptions: listAvailableAcquiringMethods(),
      mapStyle: getMapStyle("satellite"),
      farmFieldsGeoJson,
      selectedFieldGeoJson,
      cultivation: {
        active: cultivationSummary,
      },
      fertilizer: {
        applicationCount: fertilizerApplications.length,
        lastApplicationDate:
          fertilizerApplications.length > 0
            ? toIsoString(
                fertilizerApplications
                  .slice()
                  .sort(
                    (a, b) =>
                      new Date(b.p_app_date ?? 0).getTime() - new Date(a.p_app_date ?? 0).getTime(),
                  )[0].p_app_date,
              )
            : null,
        applications: fertilizerApplications
          .slice()
          .sort(
            (a, b) => new Date(b.p_app_date ?? 0).getTime() - new Date(a.p_app_date ?? 0).getTime(),
          )
          .map((application) => ({
            p_app_id: application.p_app_id,
            p_name: application.p_name_nl ?? "Onbekende meststof",
            date: toIsoString(application.p_app_date),
            amount: application.p_app_amount_display ?? application.p_app_amount,
            unit: application.p_app_amount_unit,
          })),
      },
      soil: {
        parameterCards: basisCards,
        analysisCount: filteredSoilAnalyses.length,
        latestAnalysisDate: toIsoString(latestAnalysis?.b_sampling_date ?? latestAnalysis?.a_date),
        latestAnalysisPdf,
        measuredCount,
        estimatedCount,
        unknownCount,
        bcs: bcsSummary,
      },
      drainage: summarizeDrainage(drainages, subpolderStatuses, timeframe),
      measures: {
        items: measures.map((measure) => ({
          b_id_measure: measure.b_id_measure,
          m_name: measure.m_name,
          m_summary: measure.m_summary,
          m_start: toIsoString(measure.m_start),
          m_end: toIsoString(measure.m_end),
        })),
        activeCount: measures.length,
        ongoingCount: measures.filter((measure) => !measure.m_end).length,
        endedCount: measures.filter((measure) => !!measure.m_end).length,
      },
      asyncInsights: {
        showAvailabilityYearWarning: showAvailabilityYearWarningPromise,
        fertilizer: fertilizerAsyncPromise,
        bln: blnPromise,
        cultivationHistory: cultivationHistoryPromise,
        cultivationSuggestion: cultivationSuggestionPromise,
        fieldCultivationColors: fieldCultivationColorsPromise,
        nitrogenBalance: nitrogenBalancePromise,
        organicMatterBalance: organicMatterBalancePromise,
        phosphateBalance: phosphateBalancePromise,
      },
    }

    return data(dashboardData)
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function FieldDashboardRoute() {
  const dashboard = useLoaderData<typeof loader>()
  const registry = buildFieldDashboardRegistry({
    b_id: dashboard.b_id,
    b_id_farm: dashboard.b_id_farm,
    calendar: dashboard.calendar,
  })
  const { capture } = useAnalytics()

  useEffect(() => {
    capture("field_dashboard_viewed", {
      b_id_farm: dashboard.b_id_farm,
      b_id: dashboard.b_id,
      calendar: dashboard.calendar,
    })
  }, [dashboard.b_id_farm, dashboard.b_id, dashboard.calendar, capture])

  return (
    <div className="space-y-8 pb-8">
      {FIELD_DASHBOARD_SECTIONS.map((section) => {
        const tiles = registry.filter((tile) => tile.section === section.id)
        if (tiles.length === 0) return null

        return (
          <section
            key={section.id}
            className="space-y-4"
            aria-labelledby={section.showHeading !== false ? `${section.id}-heading` : undefined}
          >
            {section.showHeading !== false ? (
              <div id={`${section.id}-heading`}>
                <FieldDashboardSectionHeading title={section.title} />
              </div>
            ) : null}
            <div className={section.gridClassName}>
              {tiles.map((tile) => (
                <div key={tile.id} className={cn("min-w-0", tile.span)}>
                  <tile.Component dashboard={dashboard} tile={tile} />
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
