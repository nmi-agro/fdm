import type { GrazingBalanceInfo, GrazingBalanceTerm } from "../shared/grazing/types"
import type { PhosphateCultivationDetail, PhosphateFieldInput } from "./types"
import {
  createEmptyGrazingBalanceTerm,
  toGrazingBalanceInfo,
  toGrazingBalanceTerm,
} from "../shared/grazing/balance"
import { calculateGrazingTerms } from "../shared/grazing/index"

/**
 * The grazing terms of the phosphate balance of a field, with the signs of the balance.
 */
export interface PhosphateGrazing {
  /** P₂O₅ excreted on the field (positive). */
  supply: GrazingBalanceTerm
  /** P₂O₅ removed with the grass eaten (negative). */
  removal: GrazingBalanceTerm
  /** Skipped grazings, missing P content, grass-check warnings and defaults used. */
  info: GrazingBalanceInfo
}

/**
 * Calculates the grazing terms of the phosphate balance of a field: the P₂O₅ excreted by grazing
 * animals on the field (supply) and the P₂O₅ removed with the grass they ate (removal), see
 * `calculateGrazingTerms`.
 *
 * The field is grassland when one of its cultivations has crop rotation `grass`. The P content of
 * the grass is the catalogue value of the grassland cultivation at the start of a grazing, as for a
 * harvest without its own analysis. The removal counts on every grazing day, also on a day with a
 * cut of the grassland.
 *
 * @param fieldInput - The field input, with `grazing` collected by the input collection.
 * @param cultivationDetails - Cultivation details by catalogue identifier.
 * @param timeFrame - The timeframe; only the grazing days inside it count.
 * @returns The grazing terms, or `null` for a field without grazing input.
 */
export function calculatePhosphateGrazing(
  fieldInput: PhosphateFieldInput,
  cultivationDetails: Map<string, PhosphateCultivationDetail>,
  timeFrame: { start: Date; end: Date },
): PhosphateGrazing | null {
  const { field, cultivations, grazing } = fieldInput
  if (!grazing || grazing.grazings.length === 0) return null

  const grassCultivations = cultivations.filter(
    (c) =>
      (c.b_lu_croprotation ?? cultivationDetails.get(c.b_lu_catalogue)?.b_lu_croprotation) ===
      "grass",
  )

  const result = calculateGrazingTerms({
    fields: [
      {
        b_id: field.b_id,
        b_area: field.b_area ?? 0,
        isGrassland: grassCultivations.length > 0,
        // Fallback for a grazing outside the period of every grassland cultivation
        b_lu_p_harvestable:
          grassCultivations
            .map((c) => cultivationDetails.get(c.b_lu_catalogue)?.b_lu_p_harvestable)
            .find((value) => value != null) ?? null,
        grassCultivations: grassCultivations.map((c) => ({
          start: c.b_lu_start ? new Date(c.b_lu_start) : null,
          end: c.b_lu_end ? new Date(c.b_lu_end) : null,
          b_lu_p_harvestable: cultivationDetails.get(c.b_lu_catalogue)?.b_lu_p_harvestable ?? null,
        })),
      },
    ],
    herds: grazing.herds,
    grazings: grazing.grazings,
    timeFrame,
  })

  const terms = result.fields[field.b_id]
  return {
    supply: toGrazingBalanceTerm(terms?.p2o5Supply, 1),
    removal: toGrazingBalanceTerm(terms?.p2o5Removal, -1),
    // P balance: the N content of the grass is not relevant
    info: toGrazingBalanceInfo(result, ["p_content_missing"], true),
  }
}

/** The grazing terms of a field without grazing: zero, no information. */
export function createEmptyPhosphateGrazing(): Omit<PhosphateGrazing, "info"> {
  return { supply: createEmptyGrazingBalanceTerm(), removal: createEmptyGrazingBalanceTerm() }
}
