import { differenceInCalendarDays } from "date-fns"
import Decimal from "decimal.js"
import type {
  GrazingActivity,
  GrazingActivityResult,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
  GrazingBalanceInfo,
  GrazingBalanceTerm,
  GrazingBalanceTermNumeric,
} from "./types"
import { convertDecimalToNumberRecursive } from "../conversion"
import { calculateGrazingActivity, DUTCH_DAYS } from "./index"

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
 * Calculates the grazing activity of a field from its balance input (see
 * `calculateGrazingActivity`).
 *
 * @param fieldInput - The field and the grazing collected by the input collection.
 * @param timeFrame - The period of the field in the timeframe. When its end is on a day before its
 *   start (no overlap), no grazing day counts.
 * @returns The grazing activity, or `null` for a field without grazing input or without a day in
 *   the period, so that its balance has no grazing information.
 */
export function calculateGrazingActivityOfField(
  fieldInput: {
    field: { b_id: string; b_area?: number | null }
    grazing?: { grazings: GrazingBalanceGrazing[]; herds: GrazingBalanceHerd[] }
  },
  timeFrame: { start: Date; end: Date },
): GrazingActivityResult | null {
  const { field, grazing } = fieldInput
  if (!grazing || grazing.grazings.length === 0) return null
  if (differenceInCalendarDays(timeFrame.end, timeFrame.start, DUTCH_DAYS) < 0) return null
  return calculateGrazingActivity({
    field: { b_id: field.b_id, b_area: field.b_area ?? 0 },
    herds: grazing.herds,
    grazings: grazing.grazings,
    timeFrame,
  })
}

/**
 * Decimals of the contribution per grazing in a numeric balance. A grazing of a few days often adds
 * well below 1 kg per ha, which a whole number would show as 0.
 */
export const GRAZING_ITEM_DECIMALS = 1

/**
 * Converts a grazing term to numbers: the total rounded to a whole number like the other terms of
 * the balance, the contribution per grazing with {@link GRAZING_ITEM_DECIMALS} decimals.
 *
 * @param term - The grazing term.
 * @returns The numeric grazing term.
 */
export function toGrazingTermNumeric(term: GrazingBalanceTerm): GrazingBalanceTermNumeric {
  return {
    total: convertDecimalToNumberRecursive(term.total) as number,
    grazings: term.grazings.map((item) => ({
      id: item.id,
      value: convertDecimalToNumberRecursive(item.value, GRAZING_ITEM_DECIMALS) as number,
    })),
  }
}

/**
 * The grazing information of a field in a balance: the skipped grazings, grass-check warnings and
 * defaults used of the activity.
 *
 * @param result - The grazing activity of the field.
 * @returns The grazing information.
 */
export function toGrazingBalanceInfo(result: GrazingActivityResult): GrazingBalanceInfo {
  return {
    incompleteRecords: result.incompleteRecords,
    grassCheckWarnings: result.grassCheckWarnings,
    defaultsUsed: result.defaultsUsed,
  }
}
