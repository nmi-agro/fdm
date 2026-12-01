import Decimal from "decimal.js"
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
