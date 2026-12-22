import Decimal from "decimal.js"
import type { Bln3Score } from "./types"

/**
 * Score of one eligible field together with its area, as input for farm-level aggregation.
 */
export type FieldScoreWithArea = {
  /** Field identifier */
  b_id: string
  /** Field area in hectares. Fields without a positive area carry no weight. */
  b_area: number | null
  /** indicator score of the field */
  score: Bln3Score
}

/**
 * Area-weighted farm-level scores on the normalized indicator scale (0..1).
 */
export type FarmScores = {
  indicators: {
    indicator_id: string
    /** Area-weighted score with the adopted measures (0..1). */
    score: number
    /**
     * Area-weighted index (0..1): the score without measures, over the same fields as `score`.
     * Left out when any of those fields has no finite index, so `score` and `index` always
     * compare.
     */
    index?: number
  }[]
  /** Area-weighted aggregation scores (0..1). The NMI API gives these only with measures. */
  aggregations: { aggregation_id: string; score: number }[]
}

/** Traffic-light tier of a score. */
export type ScoreTier = "green" | "yellow" | "red"

/**
 * Converts a normalized score (0..1) to the 0..100 display scale.
 *
 * @param score01 - Score between 0 and 1.
 * @returns The rounded score between 0 and 100, or 0 for missing or non-finite input.
 */
export function scoreToDisplay(score01: number | null | undefined): number {
  if (typeof score01 !== "number" || !Number.isFinite(score01)) return 0
  return new Decimal(score01).times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
}

/**
 * Classifies a display score (0..100) into a traffic-light tier.
 *
 * @param score100 - Score on the 0..100 display scale.
 * @returns `"green"` from 70, `"yellow"` from 40, otherwise `"red"`.
 */
export function getScoreTier(score100: number): ScoreTier {
  if (score100 >= 70) return "green"
  if (score100 >= 40) return "yellow"
  return "red"
}

function weightedMean(entries: { value: number; area: number }[]): number | null {
  let weighted = new Decimal(0)
  let totalArea = new Decimal(0)
  for (const { value, area } of entries) {
    weighted = weighted.plus(new Decimal(value).times(area))
    totalArea = totalArea.plus(area)
  }
  return totalArea.gt(0) ? weighted.div(totalArea).toNumber() : null
}

/**
 * Extracts one aggregation score (0..1) from a indicator score.
 *
 * @param score - indicator score of a field.
 * @param aggId - Aggregation identifier, e.g. `S_BLN`.
 * @returns The score, or `null` when the aggregation is absent or not a number.
 */
export function getFieldAggregationScore(
  score: Bln3Score | null | undefined,
  aggId: string,
): number | null {
  if (!score?.aggregations) return null
  const found = score.aggregations.find((a) => a.aggregation_id === aggId)
  return found && typeof found.score === "number" && !Number.isNaN(found.score) ? found.score : null
}

/** The indicators per theme of the BBWP score; a theme is the mean of its indicators. */
const BBWP_THEMES = [
  ["GW_NLEA"],
  ["SW_NLEA"],
  ["SW_PLEA"],
  ["GW_WHC"],
  ["GW_GWR"],
  ["NUT_N", "NUT_P"],
] as const

/** Offset in the weight of a theme in the BBWP score (dimensionless). */
const BBWP_WEIGHT_OFFSET = 0.2

/**
 * The BBWP score of a field without the adopted measures (0..1).
 *
 * The NMI API gives the score without measures per indicator (`index`, where
 * `score = index + impact`), but the BBWP score only with measures. This function aggregates the
 * indexes in the way the API aggregates the scores:
 *
 * S_BBWP = Σ (w × theme) / Σ w, with w = 1 / (theme + 0.2)
 *
 * The six themes are nitrogen leaching to groundwater, nitrogen and phosphate runoff to surface
 * water, water storage, groundwater recharge and nutrient use efficiency (the mean of nitrogen
 * and phosphate). The weight makes a low theme count more than a high one. Drought and
 * waterlogging are BBWP indicators, but are not part of the BBWP score.
 *
 * The themes and the weight are derived from the results of the NMI API: applied to the scores
 * with measures, the formula gives the `S_BBWP` of the API in all four decimals.
 *
 * @param indicators - The indicators of the field, with their index (0..1).
 * @returns The score in four decimals, as the API gives it, or `null` when an index is missing.
 */
export function calculateBbwpIndex(
  indicators: { indicator_id: string; index?: number }[],
): number | null {
  const indexes = new Map(indicators.map(({ indicator_id, index }) => [indicator_id, index]))
  let weighted = new Decimal(0)
  let totalWeight = new Decimal(0)
  for (const theme of BBWP_THEMES) {
    let sum = new Decimal(0)
    for (const indicator_id of theme) {
      const index = indexes.get(indicator_id)
      if (typeof index !== "number" || !Number.isFinite(index)) return null
      sum = sum.plus(index)
    }
    const value = sum.div(theme.length)
    const weight = new Decimal(1).div(value.plus(BBWP_WEIGHT_OFFSET))
    weighted = weighted.plus(value.times(weight))
    totalWeight = totalWeight.plus(weight)
  }
  return weighted.div(totalWeight).toDecimalPlaces(4).toNumber()
}

/**
 * Area-weighted average of one aggregation across fields.
 *
 * Fields without a score for the aggregation or without a positive area are skipped.
 *
 * @param fieldScores - Field scores keyed by field ID.
 * @param fields - Field areas in hectares.
 * @param aggId - Aggregation identifier.
 * @returns The average on the 0..1 scale, or `null` when no field contributes.
 */
export function computeAreaWeightedAggregation(
  fieldScores: { b_id: string; score: Bln3Score | null }[],
  fields: { b_id: string; b_area: number | null }[],
  aggId: string,
): number | null {
  const areaByBid = new Map<string, number>()
  for (const f of fields) {
    if (f.b_area !== null && f.b_area > 0) areaByBid.set(f.b_id, f.b_area)
  }
  const entries: { value: number; area: number }[] = []
  for (const fs of fieldScores) {
    const value = getFieldAggregationScore(fs.score, aggId)
    const area = areaByBid.get(fs.b_id)
    if (value === null || area === undefined) continue
    entries.push({ value, area })
  }
  return weightedMean(entries)
}

/**
 * Aggregates field scores to farm-level scores, weighted by field area.
 *
 * Each indicator and aggregation is averaged over only those fields that have a finite
 * score for it and a positive area. A metric without any contributing field is omitted:
 * no score is invented when the denominator is zero.
 *
 * score_farm = Σ (score_field × b_area) / Σ b_area
 *
 * Per indicator, the index (the score without measures) is averaged the same way and over the
 * same fields as the score, so the difference between the two is the effect of the measures.
 * When one of those fields has no finite index, the farm has no index for that indicator.
 *
 * Callers must pass only eligible fields (not buffer strips or nature fields).
 *
 * @param fields - Eligible fields with their indicator scores and areas.
 * @returns Area-weighted indicator and aggregation scores, sorted by identifier.
 */
export function aggregateFarmScores(fields: FieldScoreWithArea[]): FarmScores {
  const indicators = new Map<string, { value: number; area: number }[]>()
  const indexes = new Map<string, { value: number; area: number }[]>()
  // Indicators with a field that counts for the score but has no valid index
  const incompleteIndexes = new Set<string>()
  const aggregations = new Map<string, { value: number; area: number }[]>()

  for (const field of fields) {
    const area = field.b_area
    if (area === null || !Number.isFinite(area) || area <= 0) continue
    for (const indicator of field.score.indicators) {
      if (!Number.isFinite(indicator.score)) continue
      const list = indicators.get(indicator.indicator_id) ?? []
      list.push({ value: indicator.score, area })
      indicators.set(indicator.indicator_id, list)
      // The index is the score without measures. It is averaged over the same fields as the
      // score, so the two farm values compare; without a valid index on every such field, the
      // farm has no index for the indicator
      if (Number.isFinite(indicator.index)) {
        const indexList = indexes.get(indicator.indicator_id) ?? []
        indexList.push({ value: indicator.index, area })
        indexes.set(indicator.indicator_id, indexList)
      } else {
        incompleteIndexes.add(indicator.indicator_id)
      }
    }
    for (const aggregation of field.score.aggregations ?? []) {
      if (!Number.isFinite(aggregation.score)) continue
      const list = aggregations.get(aggregation.aggregation_id) ?? []
      list.push({ value: aggregation.score, area })
      aggregations.set(aggregation.aggregation_id, list)
    }
  }

  const reduce = (source: Map<string, { value: number; area: number }[]>) =>
    [...source.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([id, entries]) => {
        const score = weightedMean(entries)
        return score === null ? [] : [{ id, score }]
      })

  return {
    indicators: reduce(indicators).map(({ id, score }) => {
      const index = incompleteIndexes.has(id) ? null : weightedMean(indexes.get(id) ?? [])
      return index === null ? { indicator_id: id, score } : { indicator_id: id, score, index }
    }),
    aggregations: reduce(aggregations).map(({ id, score }) => ({ aggregation_id: id, score })),
  }
}

/**
 * Returns the lowest score of every indicator and aggregation across several scores, for example
 * the weakest field of a farm or the weakest farm of a group. For each indicator, the index of the
 * field with the lowest score is kept with it.
 *
 * Indicator results other than `score` and `index` (`status`, `target`, `impact`) have no meaning
 * for a minimum and are set to `0`.
 *
 * @param scores - The scores to combine. `null` entries (no score available) are skipped.
 * @returns The minimum scores.
 */
export function computeMinimumScores(scores: (Bln3Score | null | undefined)[]): Bln3Score {
  const aggregations = new Map<string, number>()
  const indicators = new Map<string, { score: number; index: number }>()

  for (const score of scores) {
    if (!score) continue
    for (const aggregation of score.aggregations ?? []) {
      const value = getFieldAggregationScore(score, aggregation.aggregation_id)
      if (value === null) continue
      const current = aggregations.get(aggregation.aggregation_id)
      if (current === undefined || value < current) {
        aggregations.set(aggregation.aggregation_id, value)
      }
    }
    for (const indicator of score.indicators) {
      if (indicator.score == null || Number.isNaN(indicator.score)) continue
      const current = indicators.get(indicator.indicator_id)
      if (current === undefined || indicator.score < current.score) {
        indicators.set(indicator.indicator_id, {
          score: indicator.score,
          index: indicator.index ?? indicator.score,
        })
      }
    }
  }

  return {
    aggregations: [...aggregations].map(([aggregation_id, score]) => ({ aggregation_id, score })),
    indicators: [...indicators].map(([indicator_id, { score, index }]) => ({
      indicator_id,
      score,
      index,
      status: 0,
      target: 0,
      impact: 0,
    })),
  }
}
