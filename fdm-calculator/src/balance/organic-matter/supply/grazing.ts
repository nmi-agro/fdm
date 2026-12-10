import type { GrazingActivity, GrazingBalanceTerm } from "../../shared/grazing/types"
import { sumGrazingTerm } from "../../shared/grazing/balance"
import { GRAZING_MANURE_COEFFICIENTS_BY_GROUP } from "../../shared/grazing/constants"

/**
 * Calculates the supply of effective organic matter (EOM) by the dung of grazing animals on a field
 * (kg EOM / ha for the timeframe): the volatile solids excreted on the field (see
 * `calculateGrazingActivity`) × the humification coefficient of the matching manure of the animal
 * group (see `GRAZING_MANURE_COEFFICIENTS_BY_GROUP`). The grass left on the field after grazing is
 * not counted, as it is not after mowing.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @returns The EOM supply in total and per grazing (kg EOM / ha, positive).
 */
export function calculateOrganicMatterSupplyByGrazing(
  grazingActivity: GrazingActivity[],
): GrazingBalanceTerm {
  return sumGrazingTerm(grazingActivity, (activity) =>
    activity.volatileSolids.times(
      GRAZING_MANURE_COEFFICIENTS_BY_GROUP[activity.group].humificationCoefficient,
    ),
  )
}
