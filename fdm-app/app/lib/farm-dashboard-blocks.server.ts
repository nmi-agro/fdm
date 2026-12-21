import type { PhosphateBalance } from "@nmi-agro/fdm-calculator"
import {
  type AppAmountUnit,
  getCultivationsForFarm,
  getFertilizerApplicationsForFarm,
  getFertilizers,
  getFields,
  getMeasuresFromCatalogue,
  getReports,
  listDataRequestsForFarm,
  type Timeframe,
  toFdmDateString,
} from "@nmi-agro/fdm-core"
/**
 * The calculated blocks of the farm dashboard: usage norms, fertilizers, balances, soil,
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
import {
  type FieldMineralizationOk,
  getAttentionItems as getMineralizationAttentionItems,
  getSignalKinds,
  type MineralizationSignalKind,
  SIGNAL_KIND_ORDER,
  seriesInYear,
} from "~/lib/mineralization"

/** The blocks the dashboard loads, by the name in the resource route. */
export const DASHBOARD_BLOCKS = [
  "norms",
  "fertilizers",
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

// Fertilizers ("Meststoffen")

/** The unit of a total amount, from the unit per ha in which the fertilizer is entered. */
export type FertilizerTotalUnit = "kg" | "ton" | "m³" | "l"

const TOTAL_UNIT: Record<AppAmountUnit, FertilizerTotalUnit> = {
  "kg/ha": "kg",
  "ton/ha": "ton",
  "m3/ha": "m³",
  "l/ha": "l",
}

export type FertilizersBlockData = {
  /** The fertilizers applied in the year, the most nitrogen first. */
  fertilizers: {
    p_id: string
    name: string
    /**
     * Total applied on the farm, in the unit the fertilizer is entered in; `null` when an amount
     * cannot be shown in that unit (a volume without a density).
     */
    total: number | null
    unit: FertilizerTotalUnit
    /** Total N and P₂O₅ supplied, in kg; `null` without a known content. */
    nitrogen: number | null
    phosphate: number | null
    /** Per field: its main crop and the amount per ha, in the unit of `unit` per ha. */
    fields: { b_id: string; name: string; crop: string | null; perHa: number | null }[]
  }[]
}

/**
 * The fertilizers applied on the farm in the year: per fertilizer the total amount and the N and
 * P₂O₅ it supplied, and per field its main crop and the amount per ha.
 */
export async function getFertilizersBlock(
  args: BlockArgs,
): Promise<DashboardBlockResult<FertilizersBlockData>> {
  const { principal_id, b_id_farm, calendar, timeframe } = args
  try {
    const [fields, applicationsByField, fertilizers, cultivationsByField] = await Promise.all([
      getFields(fdm, principal_id, b_id_farm, timeframe),
      getFertilizerApplicationsForFarm(fdm, principal_id, b_id_farm, timeframe),
      getFertilizers(fdm, principal_id, b_id_farm),
      getCultivationsForFarm(fdm, principal_id, b_id_farm, timeframe),
    ])
    if (fields.length === 0)
      return { status: "empty", message: "Dit bedrijf heeft nog geen percelen." }
    const fertilizerById = new Map(fertilizers.map((fertilizer) => [fertilizer.p_id, fertilizer]))

    type Entry = FertilizersBlockData["fertilizers"][number]
    const byFertilizer = new Map<string, Entry>()
    for (const field of fields) {
      const area = field.b_area ?? 0
      const crop =
        getMainCultivation(cultivationsByField.get(field.b_id) ?? [], calendar)?.b_lu_name ?? null
      for (const application of applicationsByField.get(field.b_id) ?? []) {
        const fertilizer = fertilizerById.get(application.p_id)
        let entry = byFertilizer.get(application.p_id)
        if (!entry) {
          entry = {
            p_id: application.p_id,
            name: application.p_name_nl ?? "Onbekende meststof",
            total: 0,
            unit: TOTAL_UNIT[application.p_app_amount_unit],
            nitrogen: null,
            phosphate: null,
            fields: [],
          }
          byFertilizer.set(application.p_id, entry)
        }
        const perHa = application.p_app_amount_display
        entry.total = entry.total === null || perHa === null ? null : entry.total + perHa * area
        // The contents are in g per kg fertilizer; the stored amount is in kg/ha
        const kg = (application.p_app_amount ?? 0) * area
        if (fertilizer?.p_n_rt != null) {
          entry.nitrogen = (entry.nitrogen ?? 0) + (kg * fertilizer.p_n_rt) / 1000
        }
        if (fertilizer?.p_p_rt != null) {
          entry.phosphate = (entry.phosphate ?? 0) + (kg * fertilizer.p_p_rt) / 1000
        }
        const row = entry.fields.find((item) => item.b_id === field.b_id)
        if (row) {
          row.perHa = row.perHa === null || perHa === null ? null : row.perHa + perHa
        } else {
          entry.fields.push({ b_id: field.b_id, name: field.b_name, crop, perHa })
        }
      }
    }
    if (byFertilizer.size === 0) {
      return { status: "empty", message: `Nog geen bemestingen in ${calendar}.` }
    }
    return {
      status: "ready",
      data: {
        fertilizers: [...byFertilizer.values()]
          .map((entry) => ({
            ...entry,
            fields: entry.fields.sort((a, b) => a.name.localeCompare(b.name, "nl")),
          }))
          .sort(
            (a, b) => (b.nitrogen ?? 0) - (a.nitrogen ?? 0) || a.name.localeCompare(b.name, "nl"),
          ),
      },
    }
  } catch (error) {
    return failed(error, "fertilizers", args)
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
  /**
   * kg P₂O₅/ha, with the supply and removal, and the area and number of fields per verdict of
   * the phosphate page (good, attention, adjust, unknown).
   */
  phosphate:
    | (NonNullable<BalanceFigure> & {
        supply: number
        removal: number
        statusArea: PhosphateBalance["status_area"]
      })
    | null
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
  const value = <
    T extends {
      errorMessage?: string
      fields: { balance?: unknown; errorMessage?: string; b_bufferstrip: boolean }[]
    },
  >(
    result: PromiseSettledResult<T>,
    name: BalancesBlockData["failed"][number],
  ): T | null => {
    // Every field failed: the farm figures would be zeros, so it counts as a failed calculation.
    // Buffer strips always get a zero balance and don't count for the farm, so they are left out.
    const counted =
      result.status === "fulfilled"
        ? result.value.fields.filter((field) => !field.b_bufferstrip)
        : []
    const reason =
      result.status === "rejected"
        ? result.reason
        : counted.some((field) => field.errorMessage) && !counted.some((field) => field.balance)
          ? new Error(`The ${name} balance failed for every field`)
          : null
    if (reason) {
      reportError(
        reason,
        { page: "farm-dashboard", scope: `block:balances:${name}` },
        { b_id_farm },
      )
      failedBalances.push(name)
      return null
    }
    if (result.status === "rejected") return null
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
          statusArea: phosphateValue.status_area,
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
  /** The themes of the BLN (water, nutrients, climate, production), averaged over the area. */
  themes: { id: string; label: string; score: number | null }[]
  /** The indicators that are insufficient on any field, lowest score first. */
  insufficientIndicators: { id: string; name: string; fields: number; lowestScore: number }[]
  /**
   * The insufficient indicators that a recommended measure improves, with the fields on which
   * both hold, most fields first; `null` when the recommendations could not be loaded.
   */
  improvableIndicators: { name: string; fields: number }[] | null
  /**
   * The measures of the farm, as on the measures page: the active ones (every measure on every
   * field, and on how many fields), the most chosen and the most recommended ones by number of
   * fields; `null` when the recommendations could not be loaded.
   */
  measures: {
    active: number
    activeFields: number
    chosen: { m_id: string; name: string; fields: number }[]
    /** With the fields it is recommended on, to open the measure for them. */
    recommended: { m_id: string; name: string; fields: number; fieldIds: string[] }[]
  } | null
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

/** The number of chosen and of recommended measures the dashboard names. */
const MEASURES_SHOWN = 3

/** The BLN score of the farm, its insufficient indicators and the measures that improve them. */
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
        const fieldsOfIndicator =
          insufficientFieldsByIndicator.get(indicator.indicator_id) ?? new Set<string>()
        fieldsOfIndicator.add(field.b_id)
        insufficientFieldsByIndicator.set(indicator.indicator_id, fieldsOfIndicator)
        const lowestOfIndicator = lowestScoreByIndicator.get(indicator.indicator_id)
        if (lowestOfIndicator === undefined || score < lowestOfIndicator) {
          lowestScoreByIndicator.set(indicator.indicator_id, score)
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
    // The measures of the farm: active ones counted per field, as "Actieve maatregelen" on the
    // measures page, the most chosen and the most recommended ones by number of fields. Per field,
    // the indicators that a recommended measure improves.
    let measures: SoilBlockData["measures"] = null
    let improvableIndicators: SoilBlockData["improvableIndicators"] = null
    if (measureStatus?.recommendationsAvailable) {
      const nameById = new Map(catalogue.map((measure) => [measure.m_id, measure.m_name]))
      const byFields = (a: { name: string; fields: number }, b: { name: string; fields: number }) =>
        b.fields - a.fields || a.name.localeCompare(b.name, "nl")
      const activeFields = new Set<string>()
      let active = 0
      const chosen: NonNullable<SoilBlockData["measures"]>["chosen"] = []
      const recommended: NonNullable<SoilBlockData["measures"]>["recommended"] = []
      const improvedByField = new Map<string, Set<string>>()
      for (const [m_id, entries] of measureStatus.fieldsByMeasure) {
        const name = nameById.get(m_id) ?? m_id
        const applied = entries.filter((entry) => entry.status === "applied")
        active += applied.length
        for (const entry of applied) activeFields.add(entry.b_id)
        const appliedFields = new Set(applied.map((entry) => entry.b_id)).size
        if (appliedFields > 0) chosen.push({ m_id, name, fields: appliedFields })
        const open = entries.filter((entry) => entry.status === "recommended")
        if (open.length > 0) {
          const fieldIds = [...new Set(open.map((entry) => entry.b_id))]
          recommended.push({ m_id, name, fields: fieldIds.length, fieldIds })
        }
        for (const entry of open) {
          const improved = improvedByField.get(entry.b_id) ?? new Set<string>()
          for (const id of entry.indicatorIds ?? []) improved.add(id)
          improvedByField.set(entry.b_id, improved)
        }
      }
      measures = {
        active,
        activeFields: activeFields.size,
        chosen: chosen.sort(byFields).slice(0, MEASURES_SHOWN),
        recommended: recommended.sort(byFields).slice(0, MEASURES_SHOWN),
      }
      // An insufficient score is worth attention where a recommended measure can improve it
      improvableIndicators = [...insufficientFieldsByIndicator.entries()]
        .map(([id, fieldIds]) => ({
          name: getIndicatorInfo(id)?.name ?? id,
          fields: [...fieldIds].filter((b_id) => improvedByField.get(b_id)?.has(id)).length,
          lowestScore: lowestScoreByIndicator.get(id) ?? 0,
        }))
        .filter((indicator) => indicator.fields > 0)
        .sort((a, b) => b.fields - a.fields || a.lowestScore - b.lowestScore)
        .map(({ name, fields }) => ({ name, fields }))
    }

    const bln = weightedMean(blnEntries)
    return {
      status: "ready",
      data: {
        bln: bln === null ? null : scoreToDisplay(bln),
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
        improvableIndicators,
        measures,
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
  /** Per kind of signal, on how many calculated fields it occurs; most urgent first. */
  signals: { kind: MineralizationSignalKind; fields: number }[]
  /** The days of the curves, one per week of the calculation and today, as `YYYY-MM-DD`. */
  dates: string[]
  /**
   * The calculated fields per crop group of their main crop, largest area first: the largest
   * groups on their own, the rest together as `other`. A farm average would mix crops whose
   * nitrogen runs very differently, so the figures stay per crop. In kg N/ha, averaged over the
   * area of the fields of the group.
   */
  crops: {
    /** The crop group (`b_lu_croprotation`), or `other` for the rest together. */
    key: string
    fields: number
    /** Available N on each of `dates`; `null` where no field of the group has a value. */
    available: (number | null)[]
    /** Uptake and leaching up to today, or to the end of the year for a past year. */
    uptake: number | null
    leaching: number | null
  }[]
  /** Today as `YYYY-MM-DD` when it lies in the year, to mark it on the curves; otherwise `null`. */
  today: string | null
}

/** Days between two points of the curves: weekly keeps the payload small and the lines calm. */
const MINERALIZATION_SERIES_STEP = 7

/**
 * Crop groups that get a line of their own; the rest share one. Three is the most that stays
 * distinguishable for colour-blind readers in the chart colours.
 */
const MINERALIZATION_CROPS_SHOWN = 3

/**
 * Groups the calculated fields by the crop group of their main crop and averages each group over
 * its area: the curve of available N per week, and uptake and leaching to date.
 */
function summarizeMineralizationPerCrop(
  outcomes: FieldMineralizationOk[],
  year: number,
  today: string | null,
): Pick<MineralizationBlockData, "dates" | "crops"> {
  // The largest groups by area keep their own line; the rest go together
  const areaByGroup = new Map<string, number>()
  for (const outcome of outcomes) {
    const group = outcome.mainCultivation.b_lu_croprotation ?? "other"
    areaByGroup.set(group, (areaByGroup.get(group) ?? 0) + (outcome.b_area ?? 0))
  }
  const ranked = [...areaByGroup.entries()]
    .filter(([group]) => group !== "other")
    .sort((a, b) => b[1] - a[1])
    .map(([group]) => group)
  const shown = new Set(
    ranked.length > MINERALIZATION_CROPS_SHOWN
      ? ranked.slice(0, MINERALIZATION_CROPS_SHOWN - 1)
      : ranked,
  )
  const groupOf = (outcome: FieldMineralizationOk) => {
    const group = outcome.mainCultivation.b_lu_croprotation ?? "other"
    return shown.has(group) ? group : "other"
  }

  // The days of the calculation; below, one every week, its last day and today, the same for
  // every group
  const allDates = [
    ...new Set(
      outcomes.flatMap((outcome) =>
        seriesInYear(outcome.result.series, year).map((point) => point.b_date_calculation),
      ),
    ),
  ].sort()
  // Today as well, so the value shown for today is today's and not that of the week before
  const dates = allDates.filter(
    (date, index) =>
      index % MINERALIZATION_SERIES_STEP === 0 || index === allDates.length - 1 || date === today,
  )

  const keys = [...shown, ...(outcomes.some((o) => !shown.has(groupOf(o))) ? ["other"] : [])]
  const crops = keys.map((key) => {
    const members = outcomes.filter((outcome) => groupOf(outcome) === key)
    const byDate = members.map((outcome) => ({
      area: outcome.b_area ?? 0,
      values: new Map(
        outcome.result.series.map((point) => [point.b_date_calculation, point.b_n_available]),
      ),
    }))
    const mean = (pick: (outcome: FieldMineralizationOk) => number | null) =>
      weightedMean(
        members.flatMap((outcome) => {
          const value = pick(outcome)
          return value === null ? [] : [{ value, area: outcome.b_area ?? 0 }]
        }),
      )
    return {
      key,
      fields: members.length,
      available: dates.map((date) =>
        weightedMean(
          byDate.flatMap(({ area, values }) => {
            const value = values.get(date)
            return value === undefined ? [] : [{ value, area }]
          }),
        ),
      ),
      uptake: mean((outcome) => outcome.insights.kpis.uptakeToDate),
      leaching: mean((outcome) => outcome.insights.kpis.leachingToDate),
    }
  })
  return { dates, crops }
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
      signals: [],
      dates: [],
      crops: [],
      today: null,
    }
    // A field counts once per kind of signal, however often that kind occurs on it
    const fieldsPerKind = new Map<MineralizationSignalKind, number>()
    const calculated: FieldMineralizationOk[] = []
    for (const outcome of outcomes) {
      if (outcome.status === "ok") {
        calculated.push(outcome)
        data.calculated++
        const items = getMineralizationAttentionItems(outcome)
        if (items.length > 0) data.needingAttention++
        for (const kind of getSignalKinds(items)) {
          fieldsPerKind.set(kind, (fieldsPerKind.get(kind) ?? 0) + 1)
        }
      } else if (outcome.status === "missing_harvest") data.waitingForHarvest++
      else if (outcome.status === "error") data.failed++
    }
    data.signals = SIGNAL_KIND_ORDER.flatMap((kind) => {
      const fields = fieldsPerKind.get(kind) ?? 0
      return fields > 0 ? [{ kind, fields }] : []
    })
    if (calculated.length > 0) {
      const today = toFdmDateString(context.today)
      data.today = today.startsWith(`${year}-`) ? today : null
      Object.assign(data, summarizeMineralizationPerCrop(calculated, year, data.today))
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
    case "fertilizers":
      return getFertilizersBlock(args)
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
