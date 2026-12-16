import type { GrazingActivity, GrazingBalanceTerm } from "../../shared/grazing/types"
import { sumGrassRemoval } from "../../shared/grazing/balance"

/**
 * Calculates the phosphate removal by grazing: the P₂O₅ in the grass that grazing animals ate on
 * the field, grass eaten (kg DM / ha) × P₂O₅ content (g P2O5 / kg DM) / 1000.
 *
 * The P₂O₅ content is that of fresh production grass in the KringloopWijzer, 4.4 g P per kg DM,
 * so 10.08 g P₂O₅ per kg DM (`b_lu_p_grazed` of the grazing defaults of the year, see
 * `getGrazingDefaults`). The removal counts on every grazing day, also on a day with a cut of the
 * grassland.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @returns The P₂O₅ removal in total and per grazing (kg P2O5 / ha, negative).
 */
export function calculatePhosphateRemovalByGrazing(
  grazingActivity: GrazingActivity[],
): GrazingBalanceTerm {
  return sumGrassRemoval(grazingActivity, "b_lu_p_grazed")
}
