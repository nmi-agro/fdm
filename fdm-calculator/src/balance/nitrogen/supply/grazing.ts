import type { GrazingActivity } from "../../shared/grazing/types"
import type { NitrogenGrazingTerm } from "../types"
import { sumGrazingTerm } from "../../shared/grazing/balance"
import { PASTURE_MANURE_COEFFICIENTS } from "../../shared/grazing/constants"

/**
 * Calculates the nitrogen supply by grazing animals: the N they excreted in urine and dung on the
 * field (see `calculateGrazingActivity`).
 *
 * With total nitrogen, all N excreted counts. With effective nitrogen, it is multiplied by the
 * agronomic N working coefficient of pasture manure, 0.15 for all animal categories (see
 * `PASTURE_MANURE_COEFFICIENTS`), as the supply by applied manure is multiplied by its `p_n_wc`.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @param useEffectiveNitrogen - When `true`, the effective nitrogen is used. Defaults to `false`.
 * @returns The N supply in total and per grazing (kg N / ha, positive).
 */
export function calculateNitrogenSupplyByGrazing(
  grazingActivity: GrazingActivity[],
  useEffectiveNitrogen = false,
): NitrogenGrazingTerm {
  return sumGrazingTerm(grazingActivity, (activity) =>
    useEffectiveNitrogen
      ? activity.nExcreted.times(PASTURE_MANURE_COEFFICIENTS.nWorkingCoefficient)
      : activity.nExcreted,
  )
}
