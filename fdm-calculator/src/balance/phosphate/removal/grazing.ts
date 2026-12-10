import type {
  GrazingActivity,
  GrazingBalanceInfo,
  GrazingBalanceTerm,
} from "../../shared/grazing/types"
import type { PhosphateCultivationDetail, PhosphateFieldInput } from "../types"
import { sumGrassRemoval } from "../../shared/grazing/balance"

/**
 * Calculates the phosphate removal by grazing: the P₂O₅ in the grass that grazing animals ate on
 * the field, grass eaten (kg DM / ha) × P₂O₅ content (g P2O5 / kg DM) / 1000.
 *
 * The P₂O₅ content is the catalogue value of the grassland cultivation at the start of the
 * grazing, as for a harvest without its own analysis (see `selectGrassContent`). Without it, the
 * removal of that grazing is 0 and the grazing is flagged with `p_content_missing`. The removal
 * counts on every grazing day, also on a day with a cut of the grassland.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @param cultivations - The cultivations of the field.
 * @param cultivationDetailsMap - The cultivation details by `b_lu_catalogue`.
 * @param flags - Receives the grazings without a P₂O₅ content of the grass.
 * @returns The P₂O₅ removal in total and per grazing (kg P2O5 / ha, negative).
 */
export function calculatePhosphateRemovalByGrazing(
  grazingActivity: GrazingActivity[],
  cultivations: PhosphateFieldInput["cultivations"],
  cultivationDetailsMap: Map<string, PhosphateCultivationDetail>,
  flags: GrazingBalanceInfo["flags"] = [],
): GrazingBalanceTerm {
  return sumGrassRemoval(
    grazingActivity,
    cultivations,
    cultivationDetailsMap,
    "b_lu_p_harvestable",
    "p_content_missing",
    flags,
  )
}
