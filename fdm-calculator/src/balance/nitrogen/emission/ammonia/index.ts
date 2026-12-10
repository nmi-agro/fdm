import type { GrazingActivity } from "../../../shared/grazing/types"
import type {
  CultivationDetail,
  FertilizerDetail,
  FieldInput,
  NitrogenEmissionAmmonia,
} from "../../types"
import { calculateNitrogenEmissionViaAmmoniaByFertilizers } from "./fertilizers"
import { calculateNitrogenEmissionViaAmmoniaByGrazing } from "./grazing"
import { calculateNitrogenEmissionViaAmmoniaByResidues } from "./residues"

/**
 * Calculates the total nitrogen volatilization from a field, through ammonia emissions from fertilizer appplications,
 * crop residues and the urine and dung of grazing animals.
 *
 * This function orchestrates the calculation of ammonia emission by calling separate functions for fertilizer applications,
 * residue volatilization and grazing, then aggregates the results.
 * @param cultivations - A list of cultivations on the field.
 * @param harvests - A list of harvests from the field.
 * @param cultivationDetailsMap - A map containing details for each cultivation, including its nitrogen content and residue management practices.
 * @param grazingActivity - The grazing activity of the field (see `calculateGrazingActivity`); none by default.
 * @returns The NitrogenEmmissionAmmonia object containing the total amount of Nitrogen volatilized and the individual ammonia values.
 */
export function calculateNitrogenEmissionViaAmmonia(
  cultivations: FieldInput["cultivations"],
  harvests: FieldInput["harvests"],
  fertilizerApplications: FieldInput["fertilizerApplications"],
  cultivationDetailsMap: Map<string, CultivationDetail>,
  fertilizerDetailsMap: Map<string, FertilizerDetail>,
  grazingActivity: GrazingActivity[] = [],
): NitrogenEmissionAmmonia {
  /** Calculate the total amount of Nitrogen volatilized as Ammonia by fertilizer application */
  const fertilizers = calculateNitrogenEmissionViaAmmoniaByFertilizers(
    cultivations,
    fertilizerApplications,
    cultivationDetailsMap,
    fertilizerDetailsMap,
  )

  /** Calculate the total amount of Nitrogen volatilized as Ammonia by crop residues */
  const residues = calculateNitrogenEmissionViaAmmoniaByResidues(
    cultivations,
    harvests,
    cultivationDetailsMap,
  )

  /** Calculate the total amount of Nitrogen volatilized as Ammonia from urine and dung on pasture */
  const grazing = calculateNitrogenEmissionViaAmmoniaByGrazing(grazingActivity)

  const ammonia = {
    total: fertilizers.total.add(residues.total).add(grazing.total),
    fertilizers: fertilizers,
    residues: residues,
    grazing: grazing,
  }

  return ammonia
}
