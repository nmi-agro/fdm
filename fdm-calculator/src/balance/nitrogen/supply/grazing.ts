import type { GrazingActivity } from "../../shared/grazing/types"
import type { NitrogenGrazingTerm } from "../types"
import { sumGrazingTerm } from "../../shared/grazing/balance"
import { GRAZING_MANURE_COEFFICIENTS_BY_GROUP } from "../../shared/grazing/constants"

/**
 * Calculates the nitrogen supply by grazing animals: the N they excreted in urine and dung on the
 * field (see `calculateGrazingActivity`).
 *
 * With effective nitrogen, the N excreted is multiplied by the agronomic N working coefficient
 * (`p_n_wc`) of the matching manure of the animal group in the BAAT catalogue (see
 * `GRAZING_MANURE_COEFFICIENTS_BY_GROUP`), as the supply by applied manure is.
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
      ? activity.nExcreted.times(
          GRAZING_MANURE_COEFFICIENTS_BY_GROUP[activity.group].nWorkingCoefficient,
        )
      : activity.nExcreted,
  )
}
