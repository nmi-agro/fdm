import type { GrazingBalanceInfo, GrazingBalanceTerm } from "../shared/grazing/types"
import type { PhosphateCultivationDetail, PhosphateFieldInput } from "./types"
import {
  collectGrassAnalyses,
  collectGrassCutDates,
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
 * the grass is the most recent analysis of a harvest of a grassland cultivation on or before the
 * start of a grazing, also from the years before the timeframe (`grazing.grassAnalyses`), else the
 * catalogue value of the grassland cultivation at the start of that grazing. Only harvests in the
 * timeframe are checked for double counting: a harvest of a grassland cultivation during a grazing skips the removal of that grazing,
 * so the grass is not counted twice.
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
  const { field, cultivations, harvests, grazing } = fieldInput
  if (!grazing || grazing.grazings.length === 0) return null

  const grassCultivations = cultivations.filter(
    (c) =>
      (c.b_lu_croprotation ?? cultivationDetails.get(c.b_lu_catalogue)?.b_lu_croprotation) ===
      "grass",
  )
  const grassCultivationIds = new Set(grassCultivations.map((c) => c.b_lu))
  // Harvests without a date can be placed neither before a grazing nor within it
  const grassHarvests = harvests.filter(
    (h): h is typeof h & { b_lu_harvest_date: Date } =>
      grassCultivationIds.has(h.b_lu) && h.b_lu_harvest_date != null,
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
        // Analyses of the timeframe and, from the grazing input, of the years before it
        grassAnalyses: collectGrassAnalyses(grassHarvests, grazing),
        // Also the cuts on the last Dutch day of the timeframe, from the grazing input
        harvestDates: collectGrassCutDates(grassHarvests, grazing),
      },
    ],
    herds: grazing.herds,
    grazings: grazing.grazings,
    timeFrame,
    today: grazing.today,
  })

  const terms = result.fields[field.b_id]
  return {
    supply: toGrazingBalanceTerm(terms?.p2o5Supply, 1),
    removal: toGrazingBalanceTerm(terms?.p2o5Removal, -1),
    // P balance: the CEC and the N content of the grass are not relevant
    info: toGrazingBalanceInfo(result, ["p_content_missing", "removal_skipped_harvest"], true),
  }
}

/** The grazing terms of a field without grazing: zero, no information. */
export function createEmptyPhosphateGrazing(): Omit<PhosphateGrazing, "info"> {
  return { supply: createEmptyGrazingBalanceTerm(), removal: createEmptyGrazingBalanceTerm() }
}
