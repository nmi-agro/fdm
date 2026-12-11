import type { GrazingActivity } from "../../../shared/grazing/types"
import type { NitrogenGrazingTerm } from "../../types"
import { sumGrazingTerm } from "../../../shared/grazing/balance"
import { getGrazingDefaults } from "../../../shared/grazing/constants"

/**
 * Calculates the ammonia (NH₃) emission from the urine and dung of grazing animals on the field:
 * total ammoniacal nitrogen excreted (TAN) × the national emission factor for grazing of the year
 * (`l_grazing_ef_nh3` of the grazing defaults, 4.0 % of TAN in 2025). The national factor is used on
 * every soil, as applied manure gets the national factor of its application method without a soil
 * correction.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @returns The NH₃ emission in total and per grazing (kg NH₃-N / ha, negative).
 */
export function calculateNitrogenEmissionViaAmmoniaByGrazing(
  grazingActivity: GrazingActivity[],
): NitrogenGrazingTerm {
  return sumGrazingTerm(grazingActivity, (activity) =>
    activity.tan.times(getGrazingDefaults(activity.defaultsYear).l_grazing_ef_nh3).times(-1),
  )
}
