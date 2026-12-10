import Decimal from "decimal.js"
import type {
  GrazingActivity,
  GrazingActivityResult,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
  GrazingBalanceInfo,
  GrazingBalanceTerm,
  GrazingFlagCode,
} from "./types"
import { calculateGrazingActivity, farmDay } from "./index"

/** A cultivation of a field, as the balances have it, for the grassland check and grass content. */
interface GrazedCultivation {
  b_lu_catalogue: string
  b_lu_croprotation?: string | null
  b_lu_start?: Date | string | null
  b_lu_end?: Date | string | null
}

/** The catalogue details of a cultivation that the grazing terms use. */
interface GrazedCultivationDetail {
  b_lu_croprotation?: string | null
  b_lu_n_harvestable?: number | null
  b_lu_p_harvestable?: number | null
}

/**
 * Sums a grazing term over the grazing activity of a field: the total and the contribution per
 * grazing (the days of a grazing that use the defaults of different years are added up).
 *
 * @param activity - The grazing activity of the field (see `calculateGrazingActivity`).
 * @param value - The value of an activity item in the balance (kg per ha, with its sign).
 * @returns The grazing term.
 */
export function sumGrazingTerm(
  activity: GrazingActivity[],
  value: (item: GrazingActivity) => Decimal,
): GrazingBalanceTerm {
  const byGrazing = new Map<string, Decimal>()
  for (const item of activity) {
    byGrazing.set(
      item.l_id_grazing,
      (byGrazing.get(item.l_id_grazing) ?? new Decimal(0)).add(value(item)),
    )
  }
  const grazings = [...byGrazing].map(([id, total]) => ({ id, value: total }))
  return {
    total: grazings.reduce((sum, item) => sum.add(item.value), new Decimal(0)),
    grazings,
  }
}

/**
 * Whether a cultivation is grassland: its own crop rotation, else that of the catalogue, is `grass`.
 */
function isGrassCultivation(
  cultivation: GrazedCultivation,
  details: Map<string, GrazedCultivationDetail>,
): boolean {
  return (
    (cultivation.b_lu_croprotation ??
      details.get(cultivation.b_lu_catalogue)?.b_lu_croprotation) === "grass"
  )
}

/**
 * The catalogue N or P₂O₅ content of the grass eaten during a grazing, as for a harvest without its
 * own analysis. Only grassland cultivations with a value count, chosen by date so that their order
 * does not matter: the one that applies at the start of the grazing (the latest started one), else
 * the one that ended last before it, else the one that starts first after it.
 *
 * @param cultivations - The cultivations of the field.
 * @param details - The cultivation details by `b_lu_catalogue`.
 * @param grazingStart - The first day of the grazing.
 * @param key - The content: N (`b_lu_n_harvestable`) or P₂O₅ (`b_lu_p_harvestable`).
 * @returns The content (g per kg DM), or `null` when no grassland cultivation has one.
 */
export function selectGrassContent(
  cultivations: GrazedCultivation[],
  details: Map<string, GrazedCultivationDetail>,
  grazingStart: Date,
  key: "b_lu_n_harvestable" | "b_lu_p_harvestable",
): number | null {
  const day = farmDay(grazingStart)
  const grass = cultivations
    .filter((c) => isGrassCultivation(c, details))
    .map((c) => ({
      start: c.b_lu_start ? farmDay(new Date(c.b_lu_start)) : Number.NEGATIVE_INFINITY,
      end: c.b_lu_end ? farmDay(new Date(c.b_lu_end)) : Number.POSITIVE_INFINITY,
      content: details.get(c.b_lu_catalogue)?.[key] ?? null,
    }))
    .filter((c): c is { start: number; end: number; content: number } => c.content != null)
  const atStart = grass.filter((c) => c.start <= day && day <= c.end)
  if (atStart.length > 0) return maxBy(atStart, (c) => c.start).content
  // Fallback for a grazing outside the period of every grassland cultivation
  const before = grass.filter((c) => c.end < day)
  if (before.length > 0) return maxBy(before, (c) => c.end).content
  const after = grass.filter((c) => c.start > day)
  return after.length > 0 ? maxBy(after, (c) => -c.start).content : null
}

/** The first item with the highest value of `score`. */
function maxBy<T>(items: T[], score: (item: T) => number): T {
  return items.reduce((best, item) => (score(item) > score(best) ? item : best))
}

/**
 * Sums the N or P₂O₅ removed with the grass that grazing animals ate on a field: grass eaten
 * (kg DM / ha) × content (g / kg DM) / 1000, with the content of `selectGrassContent`. A grazing
 * without a content removes nothing and is flagged once.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @param cultivations - The cultivations of the field.
 * @param details - The cultivation details by `b_lu_catalogue`.
 * @param key - The content: N (`b_lu_n_harvestable`) or P₂O₅ (`b_lu_p_harvestable`).
 * @param code - The flag for a grazing without the content.
 * @param flags - Receives the grazings without the content.
 * @returns The removal in total and per grazing (kg per ha, negative).
 */
export function sumGrassRemoval(
  grazingActivity: GrazingActivity[],
  cultivations: GrazedCultivation[],
  details: Map<string, GrazedCultivationDetail>,
  key: "b_lu_n_harvestable" | "b_lu_p_harvestable",
  code: GrazingFlagCode,
  flags: GrazingBalanceInfo["flags"],
): GrazingBalanceTerm {
  const flagged = new Set<string>()
  return sumGrazingTerm(grazingActivity, (activity) => {
    const content = selectGrassContent(cultivations, details, activity.l_grazing_start, key)
    if (content == null && !flagged.has(activity.l_id_grazing)) {
      flagged.add(activity.l_id_grazing)
      flags.push({ l_id_grazing: activity.l_id_grazing, b_id: activity.b_id, code })
    }
    return activity.grassIntake
      .times(content ?? 0)
      .dividedBy(1000)
      .times(-1)
  })
}

/**
 * Calculates the grazing activity of a field from its balance input (see
 * `calculateGrazingActivity`). The field is grassland when one of its cultivations is grassland:
 * its own crop rotation, else that of the catalogue, is `grass`.
 *
 * @param fieldInput - The field, its cultivations and the grazing collected by the input collection.
 * @param details - The cultivation details by `b_lu_catalogue`.
 * @param timeFrame - The period of the field in the timeframe. When its end is on a day before its
 *   start (no overlap), no grazing day counts.
 * @returns The grazing activity, or `null` for a field without grazing input or without a day in
 *   the period, so that its balance has no grazing information.
 */
export function calculateGrazingActivityOfField(
  fieldInput: {
    field: { b_id: string; b_area?: number | null }
    cultivations: GrazedCultivation[]
    grazing?: { grazings: GrazingBalanceGrazing[]; herds: GrazingBalanceHerd[] }
  },
  details: Map<string, GrazedCultivationDetail>,
  timeFrame: { start: Date; end: Date },
): GrazingActivityResult | null {
  const { field, cultivations, grazing } = fieldInput
  if (!grazing || grazing.grazings.length === 0) return null
  if (farmDay(timeFrame.end) < farmDay(timeFrame.start)) return null
  return calculateGrazingActivity({
    field: {
      b_id: field.b_id,
      b_area: field.b_area ?? 0,
      isGrassland: cultivations.some((c) => isGrassCultivation(c, details)),
    },
    herds: grazing.herds,
    grazings: grazing.grazings,
    timeFrame,
  })
}

/**
 * The grazing information of a field in a balance: the skipped grazings, grass-check warnings and
 * defaults used of the activity, with the flags of the balance's own terms.
 *
 * @param result - The grazing activity of the field.
 * @param flags - The missing data of the balance's grazing terms.
 * @returns The grazing information.
 */
export function toGrazingBalanceInfo(
  result: GrazingActivityResult,
  flags: GrazingBalanceInfo["flags"],
): GrazingBalanceInfo {
  return {
    incompleteRecords: result.incompleteRecords,
    flags,
    grassCheckWarnings: result.grassCheckWarnings,
    defaultsUsed: result.defaultsUsed,
  }
}
