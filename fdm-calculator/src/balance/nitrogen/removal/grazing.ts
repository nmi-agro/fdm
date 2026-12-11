import type { GrazingActivity } from "../../shared/grazing/types"
import type { NitrogenGrazingTerm } from "../types"
import { sumGrazingTerm } from "../../shared/grazing/balance"
import { getGrazingDefaults } from "../../shared/grazing/constants"

/**
 * Calculates the nitrogen removal by grazing: the N in the grass that grazing animals ate on the
 * field, grass eaten (kg DM / ha) × N content (g N / kg DM) / 1000.
 *
 * The N content is that of fresh production grass in the KringloopWijzer, 34.08 g N per kg DM
 * (`b_lu_n_grazed` of the grazing defaults of the year, see `getGrazingDefaults`). The removal
 * counts on every grazing day, also on a day with a cut of the grassland.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @returns The N removal in total and per grazing (kg N / ha, negative).
 */
export function calculateNitrogenRemovalByGrazing(
  grazingActivity: GrazingActivity[],
): NitrogenGrazingTerm {
  return sumGrazingTerm(grazingActivity, (activity) =>
    activity.grassIntake
      .times(getGrazingDefaults(activity.defaultsYear).b_lu_n_grazed)
      .dividedBy(1000)
      .times(-1),
  )
}
