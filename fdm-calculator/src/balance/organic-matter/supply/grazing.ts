import type { GrazingBalanceInfo, GrazingBalanceTerm } from "../../shared/grazing/types"
import type { CultivationDetail, FieldInput } from "../types"
import { toGrazingBalanceInfo, toGrazingBalanceTerm } from "../../shared/grazing/balance"
import { calculateGrazingTerms, farmDay } from "../../shared/grazing/index"

/**
 * Calculates the supply of effective organic matter (EOM) by the dung of grazing animals on a field
 * (kg EOM / ha for the timeframe), see `calculateGrazingTerms`: volatile solids excreted × the share
 * of the day on pasture × the humification coefficient of dung. The grass left on the field after
 * grazing is not counted, as it is not after mowing.
 *
 * The field is grassland when one of its cultivations has crop rotation `grass`: its own
 * `b_lu_croprotation`, else that of the catalogue.
 *
 * @param fieldInput - The field input, with `grazing` collected by the input collection.
 * @param cultivationDetailsMap - Cultivation details by catalogue identifier.
 * @param timeFrame - The timeframe; only the grazing days inside it and inside the period of the
 *   field (`b_start`, `b_end`) count.
 * @returns The supply with the part per grazing and what it was calculated without, or `null` for a
 *   field without grazing input or without overlap with the timeframe.
 */
export function calculateOrganicMatterSupplyByGrazing(
  fieldInput: FieldInput,
  cultivationDetailsMap: Map<string, CultivationDetail>,
  timeFrame: { start: Date; end: Date },
): { supply: GrazingBalanceTerm; info: GrazingBalanceInfo } | null {
  const { field, cultivations, grazing } = fieldInput
  if (!grazing || grazing.grazings.length === 0) return null

  // Only the days the field exists within the timeframe, as in the nitrogen balance. The grazing
  // calculation counts whole calendar days in the Netherlands, so the overlap is checked per Dutch
  // day: bounds on the same day overlap (one grazing day), only disjoint days give none
  const fieldTimeFrame = {
    start: new Date(
      Math.max(timeFrame.start.getTime(), field.b_start?.getTime() ?? Number.NEGATIVE_INFINITY),
    ),
    end: new Date(
      Math.min(timeFrame.end.getTime(), field.b_end?.getTime() ?? Number.POSITIVE_INFINITY),
    ),
  }
  if (farmDay(fieldTimeFrame.end) < farmDay(fieldTimeFrame.start)) return null

  // The cultivation's own crop rotation first, then the catalogue, as in the N and P balances
  const isGrassland = cultivations.some(
    (c) =>
      (c.b_lu_croprotation ?? cultivationDetailsMap.get(c.b_lu_catalogue)?.b_lu_croprotation) ===
      "grass",
  )
  const result = calculateGrazingTerms({
    fields: [{ b_id: field.b_id, b_area: field.b_area ?? 0, isGrassland }],
    herds: grazing.herds,
    grazings: grazing.grazings,
    timeFrame: fieldTimeFrame,
  })
  return {
    supply: toGrazingBalanceTerm(result.fields[field.b_id]?.eom, 1),
    // OM balance: the grass contents are not relevant; the grass check is, as an overestimated
    // number of animals, hours or area also overestimates the excreta
    info: toGrazingBalanceInfo(result, []),
  }
}
