import type { GrazingActivity, GrazingBalanceInfo } from "../../shared/grazing/types"
import type { CultivationDetail, FieldInput, NitrogenRemoval } from "../types"
import { calculateNitrogenRemovalByGrazing } from "./grazing"
import { calculateNitrogenRemovalByHarvests } from "./harvest"
import { calculateNitrogenRemovalByResidue } from "./residue"

/**
 * Calculates the total nitrogen removal from a field, considering harvests, crop residues and the
 * grass eaten by grazing animals.
 *
 * This function orchestrates the calculation of nitrogen removal by calling separate functions
 * for harvest, residue and grazing removal, then aggregates the results.
 * @param cultivations - A list of cultivations on the field.
 * @param harvests - A list of harvests from the field.
 * @param cultivationDetailsMap - A map containing details for each cultivation.
 * @param grazingActivity - The grazing activity of the field (see `calculateGrazingActivity`); none by default.
 * @param grazingFlags - Receives the grazings without an N content of the grass.
 * @returns The NitrogenRemoval object containing the total amount of Nitrogen removed and the individual harvest, residue and grazing values.
 */
export function calculateNitrogenRemoval(
  cultivations: FieldInput["cultivations"],
  harvests: FieldInput["harvests"],
  cultivationDetailsMap: Map<string, CultivationDetail>,
  grazingActivity: GrazingActivity[] = [],
  grazingFlags: GrazingBalanceInfo["flags"] = [],
): NitrogenRemoval {
  // Calculate the amount of Nitrogen removed by harvests
  const harvestsRemoval = calculateNitrogenRemovalByHarvests(
    cultivations,
    harvests,
    cultivationDetailsMap,
  )

  // Calculate the amount of Nitrogen removed by crop residues
  const residuesRemoval = calculateNitrogenRemovalByResidue(
    cultivations,
    harvests,
    cultivationDetailsMap,
  )

  // Calculate the amount of Nitrogen removed with the grass eaten by grazing animals
  const grazingRemoval = calculateNitrogenRemovalByGrazing(
    grazingActivity,
    cultivations,
    cultivationDetailsMap,
    grazingFlags,
  )

  // Calculate the total amount of Nitrogen removed
  const totalValue = harvestsRemoval.total.add(residuesRemoval.total).add(grazingRemoval.total)

  const removal = {
    total: totalValue,
    harvests: harvestsRemoval,
    residues: residuesRemoval,
    grazing: grazingRemoval,
  }

  return removal
}
