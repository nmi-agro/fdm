import { getFieldExclusionReason } from "@nmi-agro/fdm-calculator"
import {
  getCultivationsForFarm,
  getFields,
  getMeasuresFromCatalogue,
  getReports,
  listDataRequestsForFarm,
  type Timeframe,
} from "@nmi-agro/fdm-core"
/**
 * The calculated blocks of the farm dashboard: usage norms, nutrient advice, balances, soil,
 * mineralization and reports. Each block summarises what its own page calculates, with the same
 * functions and inputs, so it reads the same calculation cache and the page opens fast after it.
 *
 * The dashboard loads each block after render from `farm.$b_id_farm.$calendar.dashboard.$block`.
 * Every function returns a {@link DashboardBlockResult}, never throws for a failed calculation,
 * and keeps the payload small: the dashboard shows figures, not field tables.
 */
import { createReportStatusChecker } from "@nmi-agro/fdm-reports"
import { isRequestOpen } from "~/components/blocks/data-requests/util"
import { getIndicatorsForFarm } from "~/integrations/bln3.server"
import {
  getNitrogenBalanceForFarm,
  getOrganicMatterBalanceForFarm,
  getPhosphateBalanceForFarm,
} from "~/integrations/calculator"
import {
  calculateFarmNorms,
  collectFarmNormsContext,
  isNormsCalendar,
} from "~/integrations/farm-norms.server"
import {
  calculateFarmMineralization,
  getMineralizationTimeframe,
  loadFarmMineralizationContext,
} from "~/integrations/mineralization.server"
import { getNmiApiKey } from "~/integrations/nmi.server"
import { reportError } from "~/lib/error"
import { type FarmNormUsage, SOIL_INDICATOR_INSUFFICIENT_SCORE } from "~/lib/farm-attention"
import { getFarmMeasureStatus } from "~/lib/farm-measures.server"
import { fdm } from "~/lib/fdm.server"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import { getIndicatorInfo, scoreToDisplay } from "~/lib/indicators"
import { getAttentionItems as getMineralizationAttentionItems } from "~/lib/mineralization"
import { startFarmNutrientAdviceCalculation } from "~/lib/nutrient-advice.server"

/** The blocks the dashboard loads, by the name in the resource route. */
export const DASHBOARD_BLOCKS = [
  "norms",
  "advice",
  "balances",
  "soil",
  "mineralization",
  "reports",
] as const
export type DashboardBlock = (typeof DASHBOARD_BLOCKS)[number]

export function isDashboardBlock(value: string): value is DashboardBlock {
  return (DASHBOARD_BLOCKS as readonly string[]).includes(value)
}

/**
 * The outcome of a block: its data, nothing to show (`empty`), not available for this farm or
 * year (`unavailable`), or a failed calculation (`error`, already reported).
 */
export type DashboardBlockResult<T> =
  | { status: "ready"; data: T }
  | { status: "empty" | "unavailable" | "error"; message: string }

// The block offers "Opnieuw proberen" next to it
const ERROR_MESSAGE = "Deze berekening is nu niet gelukt."
const NO_NMI_MESSAGE = "Deze berekening is niet beschikbaar zonder koppeling met de NMI API."

/** The request context of a block. */
interface BlockArgs {
  principal_id: string
  b_id_farm: string
  calendar: string
  timeframe: Timeframe
}

/** Reports an unexpected failure and returns the general error result. */
function failed<T>(
  error: unknown,
  block: DashboardBlock,
  args: BlockArgs,
): DashboardBlockResult<T> {
  reportError(
    error,
    { page: "farm-dashboard", scope: `block:${block}` },
    { b_id_farm: args.b_id_farm, calendar: args.calendar },
  )
  return { status: "error", message: ERROR_MESSAGE }
}

/**
 * The production fields: without the buffer strips, nature and landscape elements, which the
 * calculations leave out, as the dashboard counts do.
 */
async function getProductionFields<T extends { b_id: string; b_bufferstrip?: boolean | null }>(
  args: BlockArgs,
  fields: T[],
): Promise<T[]> {
  const cultivationsByField = await getCultivationsForFarm(
    fdm,
    args.principal_id,
    args.b_id_farm,
    args.timeframe,
  )
  return fields.filter((field) => {
    const main = getMainCultivation(cultivationsByField.get(field.b_id) ?? [], args.calendar)
    return (
      getFieldExclusionReason({
        b_bufferstrip: field.b_bufferstrip,
        b_lu_croprotation: main?.b_lu_croprotation,
        b_lu_catalogue: main?.b_lu_catalogue,
      }) === null
    )
  })
}

/** Area-weighted average of values per ha, or `null` without area. */
function weightedMean(entries: { value: number; area: number }[]): number | null {
  let total = 0
  let area = 0
  for (const entry of entries) {
    if (!Number.isFinite(entry.value) || !(entry.area > 0)) continue
    total += entry.value * entry.area
    area += entry.area
  }
  return area > 0 ? total / area : null
}

// Usage norms ("Gebruiksruimte")

export type NormsBlockData = {
  items: FarmNormUsage[]
  /** Fields whose norms could not be calculated; the farm totals leave them out. */
  fieldsNotCounted: number
}

/** The usage and limit of each farm norm in kg, as on the usage norms page. */
export async function getNormsBlock(
  args: BlockArgs,
): Promise<DashboardBlockResult<NormsBlockData>> {
  const { principal_id, b_id_farm, calendar, timeframe } = args
  if (!isNormsCalendar(calendar)) {
    return {
      status: "unavailable",
      message: `Voor ${calendar} berekent de app geen gebruiksruimte.`,
    }
  }
  try {
    const fields = await getFields(fdm, principal_id, b_id_farm, timeframe)
    if (fields.length === 0)
      return { status: "empty", message: "Dit bedrijf heeft nog geen percelen." }
    const context = await collectFarmNormsContext({
      fdm,
      principal_id,
      b_id_farm,
      calendar,
      fields,
    })
    const result = await calculateFarmNorms(fdm, context)
    const items: FarmNormUsage[] = [
      {
        key: "nitrogen",
        label: "stikstof",
        used: result.farmFillings.nitrogen,
        limit: result.farmNorms.nitrogen,
        unit: "kg N",
      },
      {
        key: "manure",
        label: "dierlijke mest",
        used: result.farmFillings.manure,
        limit: result.farmNorms.manure,
        unit: "kg N",
      },
      {
        key: "phosphate",
        label: "fosfaat",
        used: result.farmFillings.phosphate,
        limit: result.farmNorms.phosphate,
        unit: "kg P₂O₅",
      },
    ]
    return {
      status: "ready",
      data: {
        items,
        // A norm that does not apply to a field is no gap in the totals
        fieldsNotCounted: result.fieldNorms.filter(
          (field) => field.errorMessage && !field.isWarning,
        ).length,
      },
    }
  } catch (error) {
    return failed(error, "norms", args)
  }
}

// Nutrient advice ("Bemestingsadvies")

export type AdviceBlockData = {
  /** Applied and advised dose in kg/ha, averaged over the area of the fields with an advice. */
  nutrients: Array<{
    symbol: "N" | "P" | "K"
    label: string
    unit: string
    applied: number
    advised: number
  }>
  fieldsWithAdvice: number
  fieldsWithoutAdvice: number
}

const ADVICE_NUTRIENTS = [
  { symbol: "N", label: "Stikstof", unit: "kg N/ha" },
  { symbol: "P", label: "Fosfaat", unit: "kg P₂O₅/ha" },
  { symbol: "K", label: "Kali", unit: "kg K₂O/ha" },
] as const

/** Applied versus advised N, P and K for the farm, as on the nutrient advice page. */
export async function getAdviceBlock(
  args: BlockArgs,
): Promise<DashboardBlockResult<AdviceBlockData>> {
  if (!getNmiApiKey()) return { status: "unavailable", message: NO_NMI_MESSAGE }
  try {
    const allFields = await getFields(fdm, args.principal_id, args.b_id_farm, args.timeframe)
    if (allFields.length === 0)
      return { status: "empty", message: "Dit bedrijf heeft nog geen percelen." }
    // Advice is about production fields; this also spares a request per buffer strip or ditch
    const fields = await getProductionFields(args, allFields)
    if (fields.length === 0) {
      return { status: "empty", message: "Dit bedrijf heeft geen productiepercelen." }
    }
    const rows = await Promise.all(startFarmNutrientAdviceCalculation(args, fields))
    const failedRead = rows.find((row) => row.error?.code === "farm_data_unavailable")
    if (failedRead?.error) throw new Error(failedRead.error.message)

    const withAdvice = rows.filter((row) => !row.error && Object.keys(row.values).length > 0)
    if (withAdvice.length === 0) {
      // The fields have the data for an advice, but its calculation failed: offer a retry
      const failedAdvice = rows.find((row) => row.error?.code === "advice_failed")
      if (failedAdvice?.error) throw new Error(failedAdvice.error.message)
      return { status: "empty", message: "Nog geen advies: leg eerst de hoofdteelten vast." }
    }
    const nutrients = ADVICE_NUTRIENTS.map((nutrient) => {
      const entries = withAdvice.flatMap((row) => {
        const value = row.values[nutrient.symbol]
        return value ? [{ row, value }] : []
      })
      return {
        ...nutrient,
        applied:
          weightedMean(
            entries.map(({ row, value }) => ({ value: value.dose, area: row.b_area ?? 0 })),
          ) ?? 0,
        advised:
          weightedMean(
            entries.map(({ row, value }) => ({ value: value.advice, area: row.b_area ?? 0 })),
          ) ?? 0,
      }
    })
    return {
      status: "ready",
      data: {
        nutrients,
        fieldsWithAdvice: withAdvice.length,
        fieldsWithoutAdvice: rows.length - withAdvice.length,
      },
    }
  } catch (error) {
    return failed(error, "advice", args)
  }
}

// Balances ("Balansen")

/**
 * A farm balance per ha, or `null` when it could not be calculated. `hasErrors` means some fields
 * are left out.
 */
type BalanceFigure = { balance: number; hasErrors: boolean } | null

export type BalancesBlockData = {
  /**
   * kg N/ha, with the target, whether harvests count in the removal yet, and the terms of the
   * balance page.
   */
  nitrogen:
    | (NonNullable<BalanceFigure> & {
        target: number
        hasHarvests: boolean
        supply: number
        removal: number
        emissionAmmonia: number
        emissionNitrate: number
      })
    | null
  /** kg OS/ha, with the supply and degradation. */
  organicMatter: (NonNullable<BalanceFigure> & { supply: number; degradation: number }) | null
  /** kg P₂O₅/ha, with the supply and removal. */
  phosphate: (NonNullable<BalanceFigure> & { supply: number; removal: number }) | null
  /** The balances whose calculation failed (reported), as opposed to not being applicable. */
  failed: Array<"nitrogen" | "organicMatter" | "phosphate">
}

/** The farm nitrogen, organic matter and phosphate balance, as on the balance pages. */
export async function getBalancesBlock(
  args: BlockArgs,
): Promise<DashboardBlockResult<BalancesBlockData>> {
  try {
    return await calculateBalancesBlock(args)
  } catch (error) {
    return failed(error, "balances", args)
  }
}

async function calculateBalancesBlock(
  args: BlockArgs,
): Promise<DashboardBlockResult<BalancesBlockData>> {
  const { principal_id, b_id_farm, timeframe } = args
  const fields = await getFields(fdm, principal_id, b_id_farm, timeframe)
  if (fields.length === 0)
    return { status: "empty", message: "Dit bedrijf heeft nog geen percelen." }

  const [nitrogen, organicMatter, phosphate] = await Promise.allSettled([
    getNitrogenBalanceForFarm({ fdm, principal_id, b_id_farm, timeframe }),
    getOrganicMatterBalanceForFarm({ fdm, principal_id, b_id_farm, timeframe }),
    getPhosphateBalanceForFarm({ fdm, principal_id, b_id_farm, timeframe }),
  ])
  const failedBalances: BalancesBlockData["failed"] = []
  const value = <T extends { errorMessage?: string }>(
    result: PromiseSettledResult<T>,
    name: BalancesBlockData["failed"][number],
  ): T | null => {
    if (result.status === "rejected") {
      reportError(
        result.reason,
        { page: "farm-dashboard", scope: `block:balances:${name}` },
        { b_id_farm },
      )
      failedBalances.push(name)
      return null
    }
    // A balance that could not be calculated for the farm carries its own message
    return result.value.errorMessage ? null : result.value
  }
  const nitrogenValue = value(nitrogen, "nitrogen")
  const organicMatterValue = value(organicMatter, "organicMatter")
  const phosphateValue = value(phosphate, "phosphate")
  const data: BalancesBlockData = {
    nitrogen: nitrogenValue
      ? {
          balance: nitrogenValue.balance,
          hasErrors: nitrogenValue.hasErrors,
          target: nitrogenValue.target,
          hasHarvests: nitrogenValue.removal.harvests !== 0,
          supply: nitrogenValue.supply.total,
          removal: nitrogenValue.removal.total,
          emissionAmmonia: nitrogenValue.emission.ammonia.total,
          // On farm level the nitrate leaching is one figure, not split by source
          emissionNitrate: nitrogenValue.emission.nitrate,
        }
      : null,
    organicMatter: organicMatterValue
      ? {
          balance: organicMatterValue.balance,
          hasErrors: organicMatterValue.hasErrors,
          supply: organicMatterValue.supply,
          degradation: organicMatterValue.degradation,
        }
      : null,
    phosphate: phosphateValue
      ? {
          balance: phosphateValue.balance,
          hasErrors: phosphateValue.hasErrors,
          supply: phosphateValue.supply,
          removal: phosphateValue.removal,
        }
      : null,
    failed: failedBalances,
  }
  if (!data.nitrogen && !data.organicMatter && !data.phosphate) {
    return { status: "error", message: ERROR_MESSAGE }
  }
  return { status: "ready", data }
}

// Soil ("Bodem")

export type SoilBlockData = {
  /** Area-weighted BLN score of the farm (0–100), or `null` without scored fields. */
  bln: number | null
  /**
   * The indicator with the lowest insufficient score on any field, and on how many fields that
   * indicator is insufficient; `null` when no indicator is insufficient.
   */
  lowest: { name: string; score: number; fields: number } | null
  /** The themes of the BLN (water, nutrients, climate, production), averaged over the area. */
  themes: { id: string; label: string; score: number | null }[]
  /** The indicators that are insufficient on any field, lowest score first. */
  insufficientIndicators: { id: string; name: string; fields: number; lowestScore: number }[]
  /**
   * Fields with an insufficient indicator and a recommended measure that is not applied, or
   * `null` when the recommendations could not be loaded.
   */
  fieldsWithOpenMeasures: number | null
  scoredFields: number
  /** Production fields without a score (buffer strips, nature and landscape elements excluded). */
  unscoredFields: number
}

/** The themes of the BLN, with the labels of the field dashboard. */
const BLN_THEMES = [
  { id: "S_WAT", label: "Water" },
  { id: "S_NUT", label: "Nutriëntenkringloop" },
  { id: "S_CLIM", label: "Klimaat" },
  { id: "S_PROD", label: "Productie" },
] as const

/** The BLN score of the farm, its weakest indicator and the open measures. */
export async function getSoilBlock(args: BlockArgs): Promise<DashboardBlockResult<SoilBlockData>> {
  if (!getNmiApiKey()) return { status: "unavailable", message: NO_NMI_MESSAGE }
  const { principal_id, b_id_farm, calendar, timeframe } = args
  try {
    const fields = await getFields(fdm, principal_id, b_id_farm, timeframe)
    if (fields.length === 0)
      return { status: "empty", message: "Dit bedrijf heeft nog geen percelen." }
    const [scores, catalogue] = await Promise.all([
      getIndicatorsForFarm({ principal_id, b_id_farm, timeframe, preloadedFields: fields }),
      getMeasuresFromCatalogue(fdm),
    ])
    const areaById = new Map(fields.map((field) => [field.b_id, field.b_area ?? 0]))
    // A production field without a main cultivation is excluded from scoring, but still a
    // production field without a score
    const production = scores.filter((field) => !field.isBufferstrip && !field.isNature)
    const scored = production.filter((field) => field.score)
    if (scored.length === 0) {
      // Fields that could be scored but have no score: their requests failed
      if (production.some((field) => !field.isExcluded)) {
        return failed(new Error("No BLN3 score for any scorable field"), "soil", args)
      }
      return { status: "empty", message: "Nog geen bodemscores: leg eerst de hoofdteelten vast." }
    }

    const blnEntries: { value: number; area: number }[] = []
    // The themes of the BLN, as on the field dashboard, averaged over the area
    const themeEntries = new Map<string, { value: number; area: number }[]>(
      BLN_THEMES.map((theme) => [theme.id, []]),
    )
    // Per insufficient indicator, its lowest score on any field
    const lowestScoreByIndicator = new Map<string, number>()
    let lowest: { id: string; name: string; score: number } | null = null
    const fieldsWithInsufficientIndicator = new Set<string>()
    // Per indicator, the fields on which it is insufficient
    const insufficientFieldsByIndicator = new Map<string, Set<string>>()
    for (const field of scored) {
      const bln = field.score?.aggregations?.find((item) => item.aggregation_id === "S_BLN")?.score
      if (typeof bln === "number" && Number.isFinite(bln)) {
        blnEntries.push({ value: bln, area: areaById.get(field.b_id) ?? 0 })
      }
      for (const theme of BLN_THEMES) {
        const value = field.score?.aggregations?.find(
          (item) => item.aggregation_id === theme.id,
        )?.score
        if (typeof value === "number" && Number.isFinite(value)) {
          themeEntries.get(theme.id)?.push({ value, area: areaById.get(field.b_id) ?? 0 })
        }
      }
      for (const indicator of field.score?.indicators ?? []) {
        if (!Number.isFinite(indicator.score)) continue
        const score = scoreToDisplay(indicator.score)
        const info = getIndicatorInfo(indicator.indicator_id)
        if (!info || score >= SOIL_INDICATOR_INSUFFICIENT_SCORE) continue
        fieldsWithInsufficientIndicator.add(field.b_id)
        const fieldsOfIndicator =
          insufficientFieldsByIndicator.get(indicator.indicator_id) ?? new Set<string>()
        fieldsOfIndicator.add(field.b_id)
        insufficientFieldsByIndicator.set(indicator.indicator_id, fieldsOfIndicator)
        const lowestOfIndicator = lowestScoreByIndicator.get(indicator.indicator_id)
        if (lowestOfIndicator === undefined || score < lowestOfIndicator) {
          lowestScoreByIndicator.set(indicator.indicator_id, score)
        }
        if (!lowest || score < lowest.score) {
          lowest = { id: indicator.indicator_id, name: info.name, score }
        }
      }
    }

    const measureStatus = await getFarmMeasureStatus({
      principal_id,
      b_id_farm,
      calendar,
      timeframe,
      catalogue,
    }).catch((error: unknown) => {
      reportError(error, { page: "farm-dashboard", scope: "block:soil:measures" }, { b_id_farm })
      return null
    })
    let fieldsWithOpenMeasures: number | null = null
    if (measureStatus?.recommendationsAvailable) {
      const open = new Set<string>()
      for (const entries of measureStatus.fieldsByMeasure.values()) {
        for (const entry of entries) {
          if (entry.status === "recommended" && fieldsWithInsufficientIndicator.has(entry.b_id)) {
            open.add(entry.b_id)
          }
        }
      }
      fieldsWithOpenMeasures = open.size
    }

    const bln = weightedMean(blnEntries)
    return {
      status: "ready",
      data: {
        bln: bln === null ? null : scoreToDisplay(bln),
        lowest: lowest
          ? {
              name: lowest.name,
              score: lowest.score,
              fields: insufficientFieldsByIndicator.get(lowest.id)?.size ?? 0,
            }
          : null,
        themes: BLN_THEMES.map((theme) => {
          const mean = weightedMean(themeEntries.get(theme.id) ?? [])
          return {
            id: theme.id,
            label: theme.label,
            score: mean === null ? null : scoreToDisplay(mean),
          }
        }),
        insufficientIndicators: [...insufficientFieldsByIndicator.entries()]
          .map(([id, fieldIds]) => ({
            id,
            name: getIndicatorInfo(id)?.name ?? id,
            fields: fieldIds.size,
            lowestScore: lowestScoreByIndicator.get(id) ?? 0,
          }))
          .sort((a, b) => a.lowestScore - b.lowestScore),
        fieldsWithOpenMeasures,
        scoredFields: scored.length,
        unscoredFields: production.length - scored.length,
      },
    }
  } catch (error) {
    return failed(error, "soil", args)
  }
}

// Mineralization (Labs)

export type MineralizationBlockData = {
  calculated: number
  needingAttention: number
  waitingForHarvest: number
  failed: number
}

/** How many fields the mineralization calculation flags, as the summary on its page. */
export async function getMineralizationBlock(
  args: BlockArgs,
): Promise<DashboardBlockResult<MineralizationBlockData>> {
  if (!getNmiApiKey()) return { status: "unavailable", message: NO_NMI_MESSAGE }
  const { principal_id, b_id_farm, calendar } = args
  try {
    const year = Number(calendar)
    const fields = await getFields(fdm, principal_id, b_id_farm, getMineralizationTimeframe(year))
    if (fields.length === 0)
      return { status: "empty", message: "Dit bedrijf heeft nog geen percelen." }
    const context = await loadFarmMineralizationContext({ principal_id, b_id_farm, year })
    const outcomes = await Promise.all(
      calculateFarmMineralization(
        context,
        fields.map((field) => field.b_id),
        principal_id,
        b_id_farm,
      ),
    )
    const data: MineralizationBlockData = {
      calculated: 0,
      needingAttention: 0,
      waitingForHarvest: 0,
      failed: 0,
    }
    for (const outcome of outcomes) {
      if (outcome.status === "ok") {
        data.calculated++
        if (getMineralizationAttentionItems(outcome).length > 0) data.needingAttention++
      } else if (outcome.status === "missing_harvest") data.waitingForHarvest++
      else if (outcome.status === "error") data.failed++
    }
    // Every calculation failed: a retry may help; a missing harvest is resolved by recording it
    if (data.failed > 0 && data.calculated === 0 && data.waitingForHarvest === 0) {
      return failed(new Error("Mineralization failed for every field"), "mineralization", args)
    }
    return { status: "ready", data }
  } catch (error) {
    return failed(error, "mineralization", args)
  }
}

// Reports ("Rapporten")

export type ReportsBlockData = {
  /** The newest fertilizer plan of the year for the whole farm, or `null` when there is none. */
  latestPlan: {
    b_id_report: string
    b_report_date: Date
    status: "fresh" | "expired" | "unknown"
  } | null
  /**
   * The open data requests of the farm: the ones it takes part in, then the ones it fits and has
   * not answered yet. Ended and declined requests are left out.
   */
  requests: {
    b_id_request: string
    title: string
    organization: string
    state: "participating" | "open"
  }[]
}

/**
 * The newest fertilizer plan of the year, whether the data changed since, and the open data
 * requests of the farm, as on the reports page.
 */
export async function getReportsBlock(
  args: BlockArgs,
): Promise<DashboardBlockResult<ReportsBlockData>> {
  const { principal_id, b_id_farm, calendar } = args
  try {
    const [reports, dataRequests] = await Promise.all([
      getReports(fdm, principal_id, b_id_farm, {
        b_report_type: "fertilizer_plan",
        b_report_year: Number(calendar),
      }),
      listDataRequestsForFarm(fdm, principal_id, b_id_farm),
    ])
    const requests: ReportsBlockData["requests"] = [
      ...dataRequests.participating
        .filter((entry) => entry.participation?.active && isRequestOpen(entry.request))
        .map((entry) => ({ entry, state: "participating" as const })),
      ...dataRequests.open
        .filter((entry) => isRequestOpen(entry.request))
        .map((entry) => ({ entry, state: "open" as const })),
    ].map(({ entry, state }) => ({
      b_id_request: entry.request.b_id_request,
      title: entry.request.b_request_title,
      organization: entry.organization.name,
      state,
    }))

    // Newest first; a plan for one data request has its own scope
    const latest = reports.find((report) => !report.b_report_parameters.b_id_request) ?? null
    if (!latest) return { status: "ready", data: { latestPlan: null, requests } }
    const status = await createReportStatusChecker(fdm, principal_id, b_id_farm)(latest)
    return {
      status: "ready",
      data: {
        latestPlan: {
          b_id_report: latest.b_id_report,
          b_report_date: latest.b_report_date,
          status,
        },
        requests,
      },
    }
  } catch (error) {
    return failed(error, "reports", args)
  }
}

/** Calculates one block. */
export function getDashboardBlock(block: DashboardBlock, args: BlockArgs) {
  switch (block) {
    case "norms":
      return getNormsBlock(args)
    case "advice":
      return getAdviceBlock(args)
    case "balances":
      return getBalancesBlock(args)
    case "soil":
      return getSoilBlock(args)
    case "mineralization":
      return getMineralizationBlock(args)
    case "reports":
      return getReportsBlock(args)
  }
}
