import type { GrazingActivity, GrazingBalanceInfo } from "../../shared/grazing/types"
import type { PhosphateCultivationDetail, PhosphateFieldInput } from "../types"
import { calculatePhosphateRemovalByGrazing } from "./grazing"
import { calculatePhosphateRemovalByHarvests } from "./harvest"
import { calculatePhosphateRemovalByResidues } from "./residue"

/**
 * Calculates the phosphate removal of a field (kg P2O5 / ha for the timeframe, negative): harvests,
 * removed crop residues and the grass eaten by grazing animals.
 *
 * @param fieldInput - The field input (cultivations and harvests).
 * @param cultivationDetailsMap - The cultivation details by `b_lu_catalogue`.
 * @param timeFrame - The timeframe of the balance.
 * @param warnings - Receives the missing data that set a removal to 0 (Dutch, for display).
 * @param grazingActivity - The grazing activity of the field (see `calculateGrazingActivity`); none by default.
 * @param grazingFlags - Receives the grazings without a P₂O₅ content of the grass.
 * @returns The total removal and the removal by harvests, residues and grazing.
 */
export function calculatePhosphateRemoval(
  fieldInput: PhosphateFieldInput,
  cultivationDetailsMap: Map<string, PhosphateCultivationDetail>,
  timeFrame: { start: Date; end: Date },
  warnings: string[],
  grazingActivity: GrazingActivity[] = [],
  grazingFlags: GrazingBalanceInfo["flags"] = [],
) {
  const harvests = calculatePhosphateRemovalByHarvests(
    fieldInput,
    cultivationDetailsMap,
    timeFrame,
    warnings,
  )
  const residues = calculatePhosphateRemovalByResidues(fieldInput, cultivationDetailsMap)
  const grazing = calculatePhosphateRemovalByGrazing(
    grazingActivity,
    fieldInput.cultivations,
    cultivationDetailsMap,
    grazingFlags,
  )
  return {
    total: harvests.total.add(residues.total).add(grazing.total),
    harvests,
    residues,
    grazing,
  }
}
