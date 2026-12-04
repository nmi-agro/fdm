import Decimal from "decimal.js"
import type { FieldGrazingInput } from "./input"
import type {
  GrazingBalanceInfo,
  GrazingBalanceTerm,
  GrazingFlagCode,
  GrazingTerm,
  GrazingTermsResult,
} from "./types"

/**
 * Creates a grazing term with all values set to zero, for a field without grazing.
 *
 * @returns A grazing term with total 0 and no grazings.
 */
export function createEmptyGrazingBalanceTerm(): GrazingBalanceTerm {
  return { total: new Decimal(0), planned: new Decimal(0), grazings: [] }
}

/**
 * Converts a term of {@link calculateGrazingTerms} (positive) into a balance term, multiplied by
 * `factor` (for example -1 for a removal).
 *
 * @param term - The grazing term, or `undefined` for a field without counted grazing.
 * @param factor - The factor for all values.
 * @returns The balance term.
 */
export function toGrazingBalanceTerm(
  term: GrazingTerm | undefined,
  factor: Decimal.Value,
): GrazingBalanceTerm {
  if (!term) return createEmptyGrazingBalanceTerm()
  return {
    total: term.total.times(factor),
    planned: term.planned.times(factor),
    grazings: term.grazings.map((item) => ({
      id: item.l_id_grazing,
      value: item.value.times(factor),
      planned: item.planned.times(factor),
    })),
  }
}

/**
 * The grass analyses of a field for the grazing terms: the analyses of its grassland harvests in the
 * field input (the timeframe of the balance), together with those of the grazing input, which also
 * covers the years before the timeframe. The grazing calculation picks the most recent one on or
 * before the start of each grazing.
 *
 * @param harvests - The harvests of the grassland cultivations of the field in the timeframe.
 * @param grazing - The grazing input of the field.
 * @returns The analysed grass contents with their dates.
 */
export function collectGrassAnalyses(
  harvests: {
    b_lu_harvest_date: Date
    harvestable: {
      harvestable_analyses: {
        b_lu_n_harvestable?: number | null
        b_lu_p_harvestable?: number | null
      }[]
    }
  }[],
  grazing: FieldGrazingInput | undefined,
): { date: Date; b_lu_n_harvestable: number | null; b_lu_p_harvestable: number | null }[] {
  return [
    ...harvests.flatMap((harvest) =>
      harvest.harvestable.harvestable_analyses.map((analysis) => ({
        date: new Date(harvest.b_lu_harvest_date),
        b_lu_n_harvestable: analysis.b_lu_n_harvestable ?? null,
        b_lu_p_harvestable: analysis.b_lu_p_harvestable ?? null,
      })),
    ),
    ...(grazing?.grassAnalyses ?? []).map((analysis) => ({
      date: new Date(analysis.date),
      b_lu_n_harvestable: analysis.b_lu_n_harvestable,
      b_lu_p_harvestable: analysis.b_lu_p_harvestable,
    })),
  ]
}

/**
 * The dates of the grassland cuts of a field for the grazing terms: the harvests in the field input
 * together with the cuts of the grazing input. The grazing input reads cuts through the end of the
 * last Dutch day of the timeframe, as the grazing calculation counts whole days, so a cut later on
 * the last day also skips the grazing removal of that day when the timeframe ends at its midnight.
 *
 * @param harvests - The harvests of the grassland cultivations of the field in the timeframe.
 * @param grazing - The grazing input of the field.
 * @returns The dates of the cuts.
 */
export function collectGrassCutDates(
  harvests: { b_lu_harvest_date: Date }[],
  grazing: FieldGrazingInput | undefined,
): Date[] {
  return [
    ...harvests.map((harvest) => new Date(harvest.b_lu_harvest_date)),
    ...(grazing?.grassCutDates ?? []).map((cut) => new Date(cut.date)),
  ]
}

/**
 * The information of a grazing result that matters for one balance: the flags are limited to
 * `flagCodes`, and the grass-check warnings are left out when `withGrassCheck` is `false`.
 *
 * @param result - The result of {@link calculateGrazingTerms}.
 * @param flagCodes - The flags that matter for the balance.
 * @param withGrassCheck - Whether the grass-check warnings matter for the balance.
 * @returns The grazing information of the field.
 */
export function toGrazingBalanceInfo(
  result: GrazingTermsResult,
  flagCodes: GrazingFlagCode[],
  withGrassCheck: boolean,
): GrazingBalanceInfo {
  return {
    incompleteRecords: result.incompleteRecords,
    flags: result.flags.filter((flag) => flagCodes.includes(flag.code)),
    grassCheckWarnings: withGrassCheck ? result.grassCheckWarnings : [],
    defaultsUsed: result.defaultsUsed,
  }
}
