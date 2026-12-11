import type { GrazingActivity, GrazingBalanceTerm } from "../../shared/grazing/types"
import { sumGrazingTerm } from "../../shared/grazing/balance"

/**
 * Calculates the phosphate supply by grazing animals: the P₂O₅ they excreted in urine and dung on
 * the field (see `calculateGrazingActivity`).
 *
 * @param grazingActivity - The grazing activity of the field.
 * @returns The P₂O₅ supply in total and per grazing (kg P2O5 / ha, positive).
 */
export function calculatePhosphateSupplyByGrazing(
  grazingActivity: GrazingActivity[],
): GrazingBalanceTerm {
  return sumGrazingTerm(grazingActivity, (activity) => activity.p2o5Excreted)
}
