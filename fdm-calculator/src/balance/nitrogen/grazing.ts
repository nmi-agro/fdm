import type Decimal from "decimal.js"
import type { GrazingGrassAnalysis } from "../shared/grazing/types"
import type {
  CultivationDetail,
  FieldInput,
  NitrogenGrazingInfo,
  NitrogenGrazingTerm,
} from "./types"
import {
  collectGrassAnalyses,
  collectGrassCutDates,
  createEmptyGrazingBalanceTerm,
  toGrazingBalanceInfo,
  toGrazingBalanceTerm,
} from "../shared/grazing/balance"
import { calculateGrazingTerms } from "../shared/grazing/index"

/**
 * Working coefficient of the nitrogen in manure of grazing animals, produced on the own farm, on a
 * farm with grazing: 45 % (RVO, Tabel 9 "Werkzame stikstof landbouwgrond", 2026). Used for the
 * supply by grazing in the balance with effective nitrogen. The table has no separate row for the
 * urine and dung dropped during grazing; this is the coefficient of the manure of grazing animals
 * of the own farm.
 */
export const GRAZING_N_WORKING_COEFFICIENT = 0.45

/**
 * Creates a grazing term with all values set to zero, for a field without grazing.
 *
 * @returns A grazing term with total 0 and no grazings.
 */
export function createEmptyNitrogenGrazingTerm(): NitrogenGrazingTerm {
  return createEmptyGrazingBalanceTerm()
}

/**
 * The grazing terms of the nitrogen balance of a field, with the signs of the balance.
 */
export interface NitrogenGrazing {
  /** N excreted on the field (positive); with effective nitrogen × the working coefficient. */
  supply: NitrogenGrazingTerm
  /** N excreted on the field as total nitrogen (positive), for the nitrate leaching. */
  supplyTotalNitrogen: Decimal
  /** N removed with the grass eaten (negative). */
  removal: NitrogenGrazingTerm
  /** NH₃ emission from urine and dung on pasture (negative). */
  ammonia: NitrogenGrazingTerm
  /** N₂O emission from the N excreted on pasture (negative). */
  nitrousOxide: NitrogenGrazingTerm
  /** Skipped grazings, missing data, grass-check warnings and defaults used. */
  info: NitrogenGrazingInfo
}

/**
 * Calculates the grazing terms of the nitrogen balance of a field: the N excreted by grazing
 * animals on the field (supply), the N removed with the grass they ate (removal) and the NH₃ and
 * N₂O emission from their urine and dung (see `calculateGrazingTerms`).
 *
 * The field is grassland when one of its cultivations has crop rotation `grass`. The N content of
 * the grass is the most recent analysis of a harvest of a grassland cultivation on or before the
 * start of a grazing, also from the years before the timeframe (`grazing.grassAnalyses`), else the
 * catalogue value of the grassland cultivation at the start of that grazing. The CEC
 * (`a_cec_co`) and soil type come from the current soil data. Harvest dates of the grassland
 * cultivations prevent double counting of removal.
 *
 * @param fieldInput - The field input, with `grazing` collected by the input collection.
 * @param cultivationDetailsMap - Cultivation details by catalogue identifier.
 * @param timeFrame - The timeframe of the field.
 * @param useEffectiveNitrogen - When `true`, the supply is multiplied by the working coefficient
 *   {@link GRAZING_N_WORKING_COEFFICIENT}.
 * @returns The grazing terms, or `null` for a field without grazing input.
 */
export function calculateNitrogenGrazing(
  fieldInput: FieldInput,
  cultivationDetailsMap: Map<string, CultivationDetail>,
  timeFrame: { start: Date; end: Date },
  useEffectiveNitrogen = false,
): NitrogenGrazing | null {
  const { field, cultivations, harvests, currentSoilData, grazing } = fieldInput
  if (!grazing || grazing.grazings.length === 0) return null

  const grassCultivations = cultivations.filter(
    (c) =>
      (c.b_lu_croprotation ?? cultivationDetailsMap.get(c.b_lu_catalogue)?.b_lu_croprotation) ===
      "grass",
  )
  // Catalogue N content per grassland cultivation, so that each grazing uses the cultivation at its start
  const grassCultivationContents = grassCultivations.map((c) => ({
    start: c.b_lu_start,
    end: c.b_lu_end ?? null,
    b_lu_n_harvestable: cultivationDetailsMap.get(c.b_lu_catalogue)?.b_lu_n_harvestable ?? null,
  }))
  const grassDetail = grassCultivations
    .map((c) => cultivationDetailsMap.get(c.b_lu_catalogue))
    .find((detail) => detail !== undefined)
  const grassCultivationIds = new Set(grassCultivations.map((c) => c.b_lu))
  // Harvests without a date can be placed neither before a grazing nor within it
  const grassHarvests = harvests.filter(
    (h): h is typeof h & { b_lu_harvest_date: Date } =>
      grassCultivationIds.has(h.b_lu) && h.b_lu_harvest_date != null,
  )
  // Analyses of the timeframe and, from the grazing input, of the years before it
  const grassAnalyses: GrazingGrassAnalysis[] = collectGrassAnalyses(grassHarvests, grazing)
  const soilValue = (parameter: string) =>
    currentSoilData.find((item) => item.parameter === parameter)?.value
  const a_cec_co = soilValue("a_cec_co")
  const b_soiltype_agr = soilValue("b_soiltype_agr")

  const result = calculateGrazingTerms({
    fields: [
      {
        b_id: field.b_id,
        b_area: field.b_area ?? 0,
        isGrassland: grassCultivations.length > 0,
        b_soiltype_agr: typeof b_soiltype_agr === "string" ? b_soiltype_agr : null,
        a_cec_co: typeof a_cec_co === "number" ? a_cec_co : null,
        // Fallback for a grazing outside the period of every grassland cultivation
        b_lu_n_harvestable: grassDetail?.b_lu_n_harvestable ?? null,
        grassCultivations: grassCultivationContents,
        grassAnalyses,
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
  const term = (key: "nSupply" | "nRemoval" | "ammoniaN" | "nitrousOxideN", factor: number) =>
    toGrazingBalanceTerm(terms?.[key], factor)

  const supplyTotalNitrogen = term("nSupply", 1)
  return {
    supply: useEffectiveNitrogen
      ? term("nSupply", GRAZING_N_WORKING_COEFFICIENT)
      : supplyTotalNitrogen,
    supplyTotalNitrogen: supplyTotalNitrogen.total,
    removal: term("nRemoval", -1),
    ammonia: term("ammoniaN", -1),
    nitrousOxide: term("nitrousOxideN", -1),
    // N balance: the missing P content of the grass is not relevant
    info: toGrazingBalanceInfo(
      result,
      ["cec_missing", "cec_above_zero_point", "n_content_missing", "removal_skipped_harvest"],
      true,
    ),
  }
}
