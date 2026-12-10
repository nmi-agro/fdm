import type Decimal from "decimal.js"
import type { GrazingAnimalGroup } from "./constants"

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
}

/**
 * A grazing of a herd on a field.
 */
export interface GrazingBalanceGrazing {
  /** Unique identifier of the grazing. */
  l_id_grazing: string
  /** The herd that grazed. */
  l_id_herd: string
  /**
   * The field that was grazed. Grazings on another field are ignored; grazings without a field are
   * skipped (`no_field`).
   */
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
 * A field with the data the grazing activity needs.
 */
export interface GrazingBalanceField {
  /** Unique identifier of the field. */
  b_id: string
  /** Area of the field (ha). The activity is per hectare of the whole field. */
  b_area: number
  /** Whether the field has grassland (a cultivation with `b_lu_croprotation === "grass"`). */
  isGrassland: boolean
}

/**
 * Input of {@link calculateGrazingActivity}.
 */
export interface GrazingActivityInput {
  /** The grazed field. */
  field: GrazingBalanceField
  /** The herds of the grazings. */
  herds: GrazingBalanceHerd[]
  /** The grazings on the field. */
  grazings: GrazingBalanceGrazing[]
  /**
   * Timeframe of the balance; only the days of a grazing inside it count. When the end is on a
   * Dutch day before the start, no day counts.
   */
  timeFrame: { start: Date; end: Date }
}

/**
 * What the animals of one grazing ate and excreted on the field, summed over the days of the
 * grazing that use the defaults of one year, per hectare of the whole field. The balances turn
 * these amounts into their terms with their own factors, as they do for the amount of an applied
 * fertilizer.
 */
export interface GrazingActivity {
  /** The grazing. */
  l_id_grazing: string
  /** The grazed field. */
  b_id: string
  /** First day of the grazing, to select the grass content of the cultivation at its start. */
  l_grazing_start: Date
  /** The group of grazing animals of the herd. */
  group: GrazingAnimalGroup
  /** The year of the defaults used for these days (see `getGrazingDefaults`). */
  defaultsYear: number
  /** Fresh grass eaten (kg DM/ha). */
  grassIntake: Decimal
  /** N excreted in urine and dung (kg N/ha). */
  nExcreted: Decimal
  /** P₂O₅ excreted in urine and dung (kg P₂O₅/ha). */
  p2o5Excreted: Decimal
  /** Total ammoniacal nitrogen (TAN) excreted (kg N/ha). */
  tan: Decimal
  /** Volatile solids (excreted organic matter) in urine and dung (kg/ha). */
  volatileSolids: Decimal
}

/**
 * Why a grazing gets no activity, and so no balance terms: no field, a field
 * without a positive area, no hours on pasture, a field without grassland, an unknown herd, or an
 * animal category without defaults.
 */
export type GrazingSkipReason =
  | "no_field"
  | "no_area"
  | "no_hours"
  | "no_grassland"
  | "no_herd"
  | "no_defaults"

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
 * Result of {@link calculateGrazingActivity}.
 */
export interface GrazingActivityResult {
  /**
   * What the animals ate and excreted, per grazing and year of the defaults used (only grazings with
   * at least one day with animals inside the timeframe).
   */
  activity: GrazingActivity[]
  /** Grazings without activity, with the reason. */
  incompleteRecords: { l_id_grazing: string; reason: GrazingSkipReason }[]
  /** Grazings where the grass eaten exceeds the estimated grass on offer. */
  grassCheckWarnings: GrazingGrassCheck[]
  /** Which defaults were used. */
  defaultsUsed: {
    /** Years of the default tables that were used. */
    years: number[]
  }
}

/**
 * Data that a grazing term of a balance was calculated without.
 *
 * - `n_content_missing`, `p_content_missing`: no N or P content of the grass; that removal is 0,
 *   as for a harvest without N or P content, while the excreta still count.
 */
export type GrazingFlagCode = "n_content_missing" | "p_content_missing"

/**
 * A grazing term in a balance (kg per ha, with the sign of the balance): the total of the field and
 * the contribution per grazing (`id` is the grazing).
 */
export interface GrazingBalanceTerm {
  total: Decimal
  grazings: { id: string; value: Decimal }[]
}

/** Numeric version of {@link GrazingBalanceTerm}. */
export interface GrazingBalanceTermNumeric {
  total: number
  grazings: { id: string; value: number }[]
}

/**
 * What the grazing terms of a field in a balance were calculated without: skipped grazings, missing
 * data that matters for that balance, grass-check warnings and the defaults used.
 */
export interface GrazingBalanceInfo {
  incompleteRecords: { l_id_grazing: string; reason: GrazingSkipReason }[]
  flags: { l_id_grazing: string; b_id: string; code: GrazingFlagCode }[]
  grassCheckWarnings: GrazingGrassCheck[]
  defaultsUsed: { years: number[] }
}
