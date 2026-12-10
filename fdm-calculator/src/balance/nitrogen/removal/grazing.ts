import type { GrazingActivity, GrazingBalanceInfo } from "../../shared/grazing/types"
import type { CultivationDetail, FieldInput, NitrogenGrazingTerm } from "../types"
import { selectGrassContent, sumGrazingTerm } from "../../shared/grazing/balance"

/**
 * Calculates the nitrogen removal by grazing: the N in the grass that grazing animals ate on the
 * field, grass eaten (kg DM / ha) × N content (g N / kg DM) / 1000.
 *
 * The N content is the catalogue value of the grassland cultivation at the start of the grazing,
 * as for a harvest without its own analysis (see `selectGrassContent`). Without it, the removal of
 * that grazing is 0 and the grazing is flagged with `n_content_missing`. The removal counts on
 * every grazing day, also on a day with a cut of the grassland.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @param cultivations - The cultivations of the field.
 * @param cultivationDetailsMap - The cultivation details by `b_lu_catalogue`.
 * @param flags - Receives the grazings without an N content of the grass.
 * @returns The N removal in total and per grazing (kg N / ha, negative).
 */
export function calculateNitrogenRemovalByGrazing(
  grazingActivity: GrazingActivity[],
  cultivations: FieldInput["cultivations"],
  cultivationDetailsMap: Map<string, CultivationDetail>,
  flags: GrazingBalanceInfo["flags"] = [],
): NitrogenGrazingTerm {
  const flagged = new Set<string>()
  return sumGrazingTerm(grazingActivity, (activity) => {
    const content = selectGrassContent(
      cultivations,
      cultivationDetailsMap,
      activity.l_grazing_start,
      "b_lu_n_harvestable",
    )
    if (content == null && !flagged.has(activity.l_id_grazing)) {
      flagged.add(activity.l_id_grazing)
      flags.push({
        l_id_grazing: activity.l_id_grazing,
        b_id: activity.b_id,
        code: "n_content_missing",
      })
    }
    return activity.grassIntake
      .times(content ?? 0)
      .dividedBy(1000)
      .times(-1)
  })
}
