import type { Cultivation } from "@nmi-agro/fdm-core"
import type { RegionKey } from "../norms/nl/2025/value/types"

/** Crop rotation category of a crop in the cultivation catalogue (`b_lu_croprotation`). */
export type SeasonPlanCropRotation = NonNullable<Cultivation["b_lu_croprotation"]>

/** Minimal field shape used by the season plan. */
export interface SeasonPlanField {
  b_id: string
  b_name: string
  b_start: Date | null
  b_end: Date | null
  b_bufferstrip: boolean
}

/** Minimal cultivation shape used by the season plan. */
export interface SeasonPlanCultivation {
  b_lu: string
  b_id: string
  b_lu_catalogue: string
  b_lu_name: string
  b_lu_croprotation: SeasonPlanCropRotation | null
  b_lu_harvestable: "none" | "once" | "multiple"
  b_lu_start: Date | null
  b_lu_end: Date | null
}

/** Minimal fertilizer application shape used by the season plan. */
export interface SeasonPlanFertilizerApplication {
  p_app_id: string
  p_id: string
  p_app_date: Date
}

/** Minimal harvest shape used by the season plan. */
export interface SeasonPlanHarvest {
  b_id_harvesting: string
  b_lu: string
  b_lu_harvest_date: Date | null
}

/** Minimal measure shape used by the season plan. */
export interface SeasonPlanMeasure {
  b_id_measure: string
  b_id: string
  m_id: string
  m_name: string
  m_start: Date | null
  m_end: Date | null
}

/** The farm data that the season plan is derived from. */
export interface SeasonPlanData {
  fields: SeasonPlanField[]
  /** Cultivations per field (`b_id`). */
  cultivations: Map<string, SeasonPlanCultivation[]>
  /** Fertilizer applications per field (`b_id`). */
  fertilizerApplications: Map<string, SeasonPlanFertilizerApplication[]>
  /** Harvests per cultivation (`b_lu`). */
  harvests: Map<string, SeasonPlanHarvest[]>
  /** Measures per field (`b_id`). */
  measures: Map<string, SeasonPlanMeasure[]>
}

/** Status of a field in the planned year compared to the year before. */
export type SeasonPlanFieldStatus = "kept" | "new" | "dropped"

/** The main cultivation of a field in a year. */
export interface SeasonPlanHistoryEntry {
  year: number
  b_lu: string
  b_lu_catalogue: string
  b_lu_name: string
  b_lu_croprotation: SeasonPlanCropRotation | null
}

/**
 * The kind of field for planning purposes: `permanent` (the same crop continues), `sequence` (the
 * crop changes over the years) or `new` (no history).
 */
export type SeasonPlanFieldType = "permanent" | "sequence" | "new"

/** A warning for a main cultivation that comes back sooner than the crop sequence advice. */
export interface SeasonPlanSequenceWarning {
  b_lu_croprotation: SeasonPlanCropRotation
  /** The minimum number of years between two main cultivations of this category. */
  minYearsBetween: number
  /** The most recent year in which this category was the main cultivation. */
  lastYear: number
}

/** A fertilizer application proposed for the planned year. */
export interface SeasonPlanProposedApplication {
  /** The application that is copied. */
  p_app_id: string
  p_id: string
  /** The date in the planned year. */
  p_app_date: Date
}

/** The fertilizer applications proposed for a field. */
export interface SeasonPlanFertilizerTemplate {
  /** The field the applications are copied from. */
  b_id: string
  /** The year the applications are copied from. */
  year: number
  /** The catalogue code of the main cultivation the applications belong to. */
  b_lu_catalogue: string
  applications: SeasonPlanProposedApplication[]
}

/** The measures of a field, grouped for the planned year. */
export interface SeasonPlanMeasureGroups {
  /** Measures that continue into the planned year. */
  ongoing: SeasonPlanMeasure[]
  /** Measures that ended in the year before the planned year and were not renewed. */
  expiring: SeasonPlanMeasure[]
  /** Measures that ended earlier. */
  ended: SeasonPlanMeasure[]
}

/** The proposal for one field. */
export interface SeasonPlanFieldProposal {
  b_id: string
  b_name: string
  status: SeasonPlanFieldStatus
  fieldType: SeasonPlanFieldType
  /** Main cultivations in the history years, oldest first. Years without one are left out. */
  history: SeasonPlanHistoryEntry[]
  /** Detected cycle length of the crop sequence in years, or `null`. */
  sequenceCycle: number | null
  /** The year the proposal is based on, or `null` for a new field. */
  sourceYear: number | null
  /** The years that can be chosen as source year. */
  availableSourceYears: number[]
  /** The main cultivation already recorded for the planned year, if any. */
  current: SeasonPlanHistoryEntry | null
  /**
   * `true` when the main cultivation of the planned year is the same cultivation as in the year
   * before (for example grassland without an end date), so it continues rather than being chosen.
   */
  continuing: boolean
  /** The proposed main cultivation, or `null` when the user has to choose. */
  suggested: SeasonPlanHistoryEntry | null
  /** Crop sequence warnings for the proposed (or current) main cultivation. */
  sequenceWarnings: SeasonPlanSequenceWarning[]
  /** Fertilizer applications to copy, or `null` when there are none. */
  fertilizerTemplate: SeasonPlanFertilizerTemplate | null
  /** Number of fertilizer applications already recorded for the planned year. */
  existingApplications: number
  measures: SeasonPlanMeasureGroups
}

/** The proposal for the season plan of a farm. */
export interface SeasonPlanProposal {
  targetYear: number
  fields: SeasonPlanFieldProposal[]
  /** Fields in use in the year before that are not available in the planned year. */
  droppedFields: { b_id: string; b_name: string; measures: SeasonPlanMeasureGroups }[]
}

/** An arable field with its catch crops and the expected catch crop reduction. */
export interface SeasonPlanCatchCropField {
  b_id: string
  b_name: string
  main: SeasonPlanCultivation
  /** Cultivations recorded after the main cultivation in the planned year. */
  followCrops: SeasonPlanCultivation[]
  /** The soil region of the field, or `null` when it could not be determined. */
  region: RegionKey | null
  /** Whether the field lies on sand or loess, or `null` when the region could not be determined. */
  sandOrLoess: boolean | null
  /**
   * The expected reduction of the nitrogen usage norm of the next year (kg N/ha, article 28d
   * Urm), or `null` outside sand and loess, when the region is unknown, or when the next year has
   * no norms yet.
   */
  korting: number | null
  /** The explanation of the reduction. */
  kortingDescription: string | null
}
