import type Decimal from "decimal.js"
import type { GrazingAmmoniaFlag } from "./ammonia"

/**
 * Farm data of a herd that replaces the default WUM factors. All values are per animal; leave a
 * value out to use the default of the animal category.
 */
export interface HerdOverrides {
  /** Fresh grass eaten (kg DM per animal per hour on pasture). */
  intake_kg_dm_h?: number | null
  /** N excreted (g N per animal per hour on pasture). */
  n_excretion_g_h?: number | null
  /** P₂O₅ excreted (g P₂O₅ per animal per hour on pasture). */
  p2o5_excretion_g_h?: number | null
  /** Average N content of the ration in the grazing season (g N/kg DM), for the NH₃ factor. */
  n_ration_g_kg_dm?: number | null
}

/**
 * A herd that grazes, with its animal category and the number of animals over time.
 */
export interface GrazingBalanceHerd {
  /** Unique identifier of the herd. */
  l_id_herd: string
  /** RVO animal category of the herd (e.g. `rvo_100`). */
  l_id_category?: string | null
  /**
   * Number of animals in the herd over time. The count on a day is the sum of the counts of the
   * periods that include that day. A period runs from its `start` day up to, but not including,
   * its `end` day (the day the animals left); a period without `end` continues. One period per
   * animal assignment with `count` 1 also works: an animal that moves on a day counts once.
   */
  animalCounts: { start: Date; end?: Date | null; count: number }[]
  /** Farm data that replaces the defaults of the category. */
  overrides?: HerdOverrides
}

/**
 * A grazing of a herd on a field.
 */
export interface GrazingBalanceGrazing {
  /** Unique identifier of the grazing. */
  l_id_grazing: string
  /** The herd that grazed. */
  l_id_herd: string
  /** The field that was grazed. Grazings without a field are skipped. */
  b_id?: string | null
  /** First day of the grazing. */
  l_grazing_start: Date
  /** Last day of the grazing; without an end, it continues until the end of the timeframe. */
  l_grazing_end?: Date | null
  /** Hours on pasture per day (at most 24 count). Grazings without hours are skipped. */
  l_grazing_hours?: number | null
  /** Grazed area (ha) for the grass check; without it, or when it is not positive, the whole field. */
  l_grazing_area_grazed?: number | null
}

/**
 * An analysis of the harvested grass of the field's cultivation.
 */
export interface GrazingGrassAnalysis {
  /** Date of the sampling or harvest of the analysed grass. */
  date: Date
  /** N content (g N/kg DM). */
  b_lu_n_harvestable?: number | null
  /** P content (g P₂O₅/kg DM). */
  b_lu_p_harvestable?: number | null
}

/**
 * A grassland cultivation of the field with the catalogue content of its grass.
 */
export interface GrazingGrassCultivation {
  /** Start of the cultivation; `null` when unknown, then it applies from the earliest grazing. */
  start?: Date | null
  /** End of the cultivation; `null` while it lasts. */
  end?: Date | null
  /** Catalogue N content of the grass (g N/kg DM). */
  b_lu_n_harvestable?: number | null
  /** Catalogue P content of the grass (g P₂O₅/kg DM). */
  b_lu_p_harvestable?: number | null
}

/**
 * A field with the data the grazing terms need.
 */
export interface GrazingBalanceField {
  /** Unique identifier of the field. */
  b_id: string
  /** Area of the field (ha). The terms are per hectare of the whole field. */
  b_area: number
  /** Whether the main cultivation is grassland (`b_lu_croprotation === "grass"`). */
  isGrassland: boolean
  /** Agricultural soil type; `veen` (peat) gets the N₂O emission factor of organic soils. */
  b_soiltype_agr?: string | null
  /** Cation exchange capacity (mmol+/kg) for the NH₃ emission factor. */
  a_cec_co?: number | null
  /** Catalogue N content of the grass (g N/kg DM). */
  b_lu_n_harvestable?: number | null
  /** Catalogue P content of the grass (g P₂O₅/kg DM). */
  b_lu_p_harvestable?: number | null
  /**
   * Grassland cultivations of the field. Without an analysis, a grazing uses the catalogue content
   * of the cultivation that applies at its start, before the field-level catalogue content.
   */
  grassCultivations?: GrazingGrassCultivation[]
  /** Analyses of the grass of the cultivation; the most recent one before a grazing is used. */
  grassAnalyses?: GrazingGrassAnalysis[]
  /**
   * Dates of the harvests of the cultivation; on the day of a harvest the grazing removal is
   * skipped, the other days of the grazing still count.
   */
  harvestDates?: Date[]
}

/**
 * Input of {@link calculateGrazingTerms}.
 */
export interface GrazingTermsInput {
  fields: GrazingBalanceField[]
  herds: GrazingBalanceHerd[]
  grazings: GrazingBalanceGrazing[]
  /** Timeframe of the balance; only the days of a grazing inside it count. */
  timeFrame: { start: Date; end: Date }
  /** Days after this date count as planned. Defaults to the current date. */
  today?: Date
}

/** The contribution of one grazing to a term. */
export interface GrazingTermItem {
  /** The grazing. */
  l_id_grazing: string
  /** Total of the grazing, per hectare of field. */
  value: Decimal
  /** Part of `value` that comes from planned days. */
  planned: Decimal
}

/** One grazing term of a field. */
export interface GrazingTerm {
  /** Total of the field, per hectare. */
  total: Decimal
  /** Part of `total` that comes from planned days. */
  planned: Decimal
  /** Contribution per grazing. */
  grazings: GrazingTermItem[]
}

/**
 * The grazing terms of a field, all per hectare of the field and positive.
 */
export interface GrazingFieldTerms {
  b_id: string
  /** Fresh grass eaten (kg DM/ha). */
  grassIntake: GrazingTerm
  /** N excreted on the field (kg N/ha). */
  nSupply: GrazingTerm
  /** P₂O₅ excreted on the field (kg P₂O₅/ha). */
  p2o5Supply: GrazingTerm
  /** Total ammoniacal nitrogen excreted on the field (kg N/ha). */
  tan: GrazingTerm
  /** NH₃ emission (kg NH₃-N/ha). */
  ammoniaN: GrazingTerm
  /** N₂O emission (kg N₂O-N/ha). */
  nitrousOxideN: GrazingTerm
  /** Effective organic matter from dung (kg EOM/ha). */
  eom: GrazingTerm
  /** N removed with the grass eaten (kg N/ha). */
  nRemoval: GrazingTerm
  /** P₂O₅ removed with the grass eaten (kg P₂O₅/ha). */
  p2o5Removal: GrazingTerm
}

/**
 * Why a grazing gets no grazing terms: no field (or an unknown one), a field without a positive
 * area, no hours on pasture, a field without grassland, an unknown herd, or an animal category
 * without defaults.
 */
export type GrazingSkipReason =
  | "no_field"
  | "no_area"
  | "no_hours"
  | "no_grassland"
  | "no_herd"
  | "no_defaults"

/**
 * Data that a field or grazing result was calculated without.
 *
 * - `cec_missing`, `cec_above_zero_point`: see {@link GrazingAmmoniaFlag}.
 * - `n_content_missing`, `p_content_missing`: no N or P content of the grass; that removal is 0.
 * - `removal_skipped_harvest`: a harvest was recorded on a day of the grazing; the grazing removal
 *   of that day is skipped to avoid double counting.
 */
export type GrazingFlagCode =
  | GrazingAmmoniaFlag
  | "n_content_missing"
  | "p_content_missing"
  | "removal_skipped_harvest"

/** A grass check that failed: the herd ate more than the estimated grass on offer. */
export interface GrazingGrassCheck {
  l_id_grazing: string
  b_id: string
  /** Grass eaten during the grazing (kg DM). */
  grassIntakeKgDm: number
  /** Estimated grass on offer on the grazed area (kg DM). */
  grassOnOfferKgDm: number
}

/**
 * A grazing term in a balance (kg per ha, with the sign of the balance): the total of the field,
 * its planned part, and the contribution per grazing (`id` is the grazing).
 */
export interface GrazingBalanceTerm {
  total: Decimal
  planned: Decimal
  grazings: { id: string; value: Decimal; planned: Decimal }[]
}

/** Numeric version of {@link GrazingBalanceTerm}. */
export interface GrazingBalanceTermNumeric {
  total: number
  planned: number
  grazings: { id: string; value: number; planned: number }[]
}

/**
 * What the grazing terms of a field in a balance were calculated without: skipped grazings, missing
 * data that matters for that balance, grass-check warnings and the defaults used.
 */
export interface GrazingBalanceInfo {
  incompleteRecords: { l_id_grazing: string; reason: GrazingSkipReason }[]
  flags: { l_id_grazing: string; b_id: string; code: GrazingFlagCode }[]
  grassCheckWarnings: GrazingGrassCheck[]
  defaultsUsed: { years: number[]; herds: string[] }
}

/**
 * Result of {@link calculateGrazingTerms}.
 */
export interface GrazingTermsResult {
  /** Grazing terms per field (only fields with at least one counted grazing). */
  fields: Record<string, GrazingFieldTerms>
  /** Grazings without terms, with the reason. */
  incompleteRecords: { l_id_grazing: string; reason: GrazingSkipReason }[]
  /** Data that some results were calculated without. */
  flags: { l_id_grazing: string; b_id: string; code: GrazingFlagCode }[]
  /** Grazings where the grass eaten exceeds the estimated grass on offer. */
  grassCheckWarnings: GrazingGrassCheck[]
  /** Which defaults were used. */
  defaultsUsed: {
    /** Years of the default tables that were used. */
    years: number[]
    /** Herds for which at least one default replaced missing farm data. */
    herds: string[]
  }
}
