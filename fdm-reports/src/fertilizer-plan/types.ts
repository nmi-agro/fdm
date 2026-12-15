import type { AppAmountUnit } from "@nmi-agro/fdm-core"
import type { FERTILIZER_PLAN_SCHEMA_VERSION } from "./schema"

/**
 * Name and images shown in a report. Images are data URIs (for example
 * `data:image/png;base64,...`), so rendering needs no file or network access.
 */
export interface ReportBranding {
  /** Name of the application, shown on the cover and in the footer. */
  name: string
  /** Logo shown on light backgrounds. */
  logo?: string
  /** Logo shown on dark backgrounds, such as the cover. */
  logoInverted?: string
  /** Image on the cover page. */
  coverImage?: string
}

/**
 * The content of a fertilizer plan as rendered in its PDF: the report itself plus the branding.
 */
export type FertilizerPlanData = FertilizerPlanReport & { config: ReportBranding }

/**
 * The content of a fertilizer plan, as calculated by `computeFertilizerPlanData`. This is the
 * JSON rendition of the report; its schema is `fertilizerPlanReportSchema`.
 */
export interface FertilizerPlanReport {
  /** Version of the JSON schema this content follows, so a downloaded file names its schema. */
  schemaVersion: typeof FERTILIZER_PLAN_SCHEMA_VERSION
  /** ISO timestamp of when this PDF's data was computed, shown as the "generated on" date. */
  generatedAt: string
  /**
   * Set when the plan holds only the fields that match the target group of a data request. The
   * farm totals stay those of the whole farm; `fields` holds only the matching fields.
   */
  scope?: {
    /** The data request the plan is made for. */
    b_id_request: string
    /** Number of fields that match, the fields in `fields`. */
    matching_fields: number
    /** Number of fields of the farm in the year. */
    total_fields: number
  }
  farm: {
    b_name_farm: string
    b_businessid_farm?: string
  }
  year: string
  totalArea: number
  productiveArea: number
  norms: {
    nitrogen: number
    manure: number
    phosphate: number
    renure?: number
  }
  normsFilling: {
    nitrogen: number
    manure: number
    phosphate: number
    renure?: number
  }
  totalAdvice: {
    d_n_req: number
    d_p_req: number
    d_k_req: number
    d_c_req: number
  }
  plannedUsage: {
    p_dose_n: number
    p_dose_nw: number
    p_dose_p: number
    p_dose_k: number
    p_dose_eoc: number
  }
  omBalance?: {
    balance: number
    supply: number
    degradation: number
  }
  fields: Array<{
    b_id: string
    b_name: string
    b_area: number // ha
    b_bufferstrip: boolean
    mainCrop: string
    catchCrop?: string
    soil: {
      b_sampling_date?: string
      a_p_al?: number
      a_p_cc?: number
      a_k_cc?: number
      a_ph_cc?: number
      a_som_loi?: number
      b_soiltype_agr?: string
      a_clay_mi?: number
      a_sand_mi?: number
      a_silt_mi?: number
    }
    norms: {
      nitrogen: number
      manure: number
      phosphate: number
      renure?: number
    }
    normsFilling: {
      nitrogen: number
      manure: number
      phosphate: number
      renure?: number
    }
    advice: {
      d_n_req: number
      d_p_req: number
      d_k_req: number
      d_c_req: number
      d_mg_req: number
      d_s_req: number
      d_ca_req: number
      d_na_req: number
      d_cu_req: number
      d_zn_req: number
      d_co_req: number
      d_mn_req: number
      d_mo_req: number
      d_b_req: number
    }
    planned: {
      p_dose_n: number
      p_dose_nw: number
      p_dose_p: number
      p_dose_k: number
      p_dose_eoc: number
      p_dose_mg: number
      p_dose_s: number
      p_dose_ca: number
      p_dose_na: number
      p_dose_cu: number
      p_dose_zn: number
      p_dose_co: number
      p_dose_mn: number
      p_dose_mo: number
      p_dose_b: number
    }
    omBalance?: {
      balance: number
      supply: number
      supplyManure: number
      supplyCompost: number
      supplyCultivations: number
      supplyResidues: number
      degradation: number
    }
    applications: Array<{
      date: string
      product: string
      quantity: number | null
      quantity_display: number | null
      quantity_unit: AppAmountUnit
      p_dose_n: number
      p_dose_nw: number
      p_dose_p: number
      p_dose_k: number
    }>
  }>
}
