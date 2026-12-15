import type { GrazingActivity } from "../../../shared/grazing/types"
import type { NitrogenGrazingTerm, SoilAnalysisPicked } from "../../types"
import { sumGrazingTerm } from "../../../shared/grazing/balance"
import { EF_N2O_GRAZING, PEAT_SOIL_TYPES } from "./constants"
import { toEmission } from "./conversion"

/**
 * Calculates the direct nitrous oxide (N₂O) emission from the N excreted by grazing animals on the
 * field: N excreted × the emission factor for urine and dung on pasture (see `EF_N2O_GRAZING`),
 * 0.060 on peat and peaty soil (`veen`, `moerige_klei`) and 0.025 on other soils.
 *
 * @param grazingActivity - The grazing activity of the field.
 * @param soilAnalysis - The soil parameters of the field; `b_soiltype_agr` is used.
 * @returns The N₂O emission in total and per grazing (kg N / ha, as N₂O-N, negative).
 */
export function calculateNitrogenEmissionViaNitrousOxideByGrazing(
  grazingActivity: GrazingActivity[],
  soilAnalysis: Pick<SoilAnalysisPicked, "b_soiltype_agr">,
): NitrogenGrazingTerm {
  const ef = PEAT_SOIL_TYPES.has(soilAnalysis.b_soiltype_agr ?? "")
    ? EF_N2O_GRAZING.peat
    : EF_N2O_GRAZING.mineral
  return sumGrazingTerm(grazingActivity, (activity) => toEmission(activity.nExcreted.times(ef)))
}
