import type { GrazingActivity, GrazingBalanceTerm } from "../../shared/grazing/types"
import { sumGrazingTerm } from "../../shared/grazing/balance"
import { PASTURE_MANURE_COEFFICIENTS } from "../../shared/grazing/constants"

/**
 * Calculates the supply of effective organic matter (EOM) by the urine and dung of grazing animals
 * on a field (kg EOM / ha for the timeframe), as the KringloopWijzer counts pasture manure: the N
 * excreted on the field (see `calculateGrazingActivity`) × the organic matter per kg N of pasture
 * manure × its humification coefficient (see `PASTURE_MANURE_COEFFICIENTS`), the same for all
 * animal groups. The grass left on the field after grazing is not counted, as it is not after
 * mowing.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @returns The EOM supply in total and per grazing (kg EOM / ha, positive).
 */
export function calculateOrganicMatterSupplyByGrazing(
  grazingActivity: GrazingActivity[],
): GrazingBalanceTerm {
  return sumGrazingTerm(grazingActivity, (activity) =>
    activity.nExcreted
      .times(PASTURE_MANURE_COEFFICIENTS.organicMatterPerN)
      .times(PASTURE_MANURE_COEFFICIENTS.humificationCoefficient),
  )
}
