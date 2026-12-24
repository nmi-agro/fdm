/**
 * The fields of the crop protection catalogue: names, types, units, meaning and source.
 *
 * "Ctgb" in the descriptions is the public API of the Dutch Board for the Authorisation of Plant
 * Protection Products and Biocides (https://public.mst.ctgb.nl/public-api/1.0). Texts and units are
 * kept in Dutch, exactly as Ctgb publishes them.
 *
 * `null` means that the source gives no value, unless the field says otherwise, as for
 * `g_auth_expiry`, `g_organic` and `g_rule_substances`. It never means zero: 0 is a real value for the
 * growth stage, the pre-harvest interval and the water volume.
 */

/** Name of a crop protection catalogue. */
export type CatalogueCropProtectionName = "ctgb"

/** A crop on the label. */
export interface CatalogueCropProtectionUseCrop {
  /** Dutch name of the crop, e.g. "Consumptieaardappel" */
  name: string
  /** EPPO codes of the crop, e.g. ["SOLTU"]; empty when Ctgb gives none, several for a crop group */
  eppo: string[]
}

/** A pest, disease, weed or other target on the label. */
export interface CatalogueCropProtectionUseTarget {
  /** Name of the target, e.g. "Alternaria solani" */
  name: string
  /** EPPO code of the target, e.g. "ALTESO" */
  eppo: string | null
}

/** A restriction sentence on the label, split into its parts. Source: Ctgb `restrictions`. */
export interface CatalogueCropProtectionUseRestriction {
  /** Category given by Ctgb, e.g. "Grondwater". It does not always describe the sentence. */
  category: string
  /** Where the restriction applies: "in grondwaterbeschermingsgebieden" or "in Nederland" */
  location: string
  /**
   * `ban`: the use is not allowed at that location at any time of the year. `condition`: any other
   * restriction, to be read in `sentence`. Derived from the period and the sentence.
   */
  type: "ban" | "condition"
  /**
   * First day of the period in each year, as `MM-DD`; `null` when the period from Ctgb does not agree
   * with the sentence, which then has to be read. A `ban` without a period applies all year.
   */
  start: string | null
  /** Last day of the period in each year, as `MM-DD`; before `start` when it runs over New Year. `null`: see `start` */
  end: string | null
  /** The full sentence on the label */
  sentence: string
}

/** An active substance in a product. Safeners and other co-formulants are not included. */
export interface CatalogueCropProtectionSubstance {
  /** Ctgb id of the substance, the same in every product. Source: `substance.id`. */
  g_id_substance: string
  /** Dutch name. Source: `substance.nameNL`. */
  g_substance_name: string
  /** CAS number, e.g. "119446-68-3". Source: `substance.casNumber`. */
  g_substance_cas: string | null
  /**
   * Content in the product, in `g_substance_content_unit`; `null` when Ctgb gives a range,
   * which is then in `g_substance_content_text`. Source: `concentration`.
   */
  g_substance_content: number | null
  /**
   * Content as Ctgb writes it when it is not one number, e.g. the range "1x10^9-1x10^10", which is
   * common for micro-organisms; `null` when `g_substance_content` has the number.
   * Source: `concentration`.
   */
  g_substance_content_text: string | null
  /**
   * Unit of the content, e.g. "G/L", "G/KG" or "%w/w". Micro-organisms have a number of living units,
   * e.g. "CFU/G", which cannot be converted to kg. Source: `concentrationUnit.unitNL`.
   */
  g_substance_content_unit: string | null
  /** Whether it is a priority hazardous substance under Directive 2008/105/EC, Annex I, Part A */
  g_substance_priority_hazardous: boolean
  /**
   * Whether Annex I of Regulation (EU) 2021/1165 allows the substance in organic farming, for the
   * function of this product. `null`: the regulation is not clear about it, so tell the user to
   * check it before use.
   */
  g_substance_organic: boolean | null
}

/** One legal use of a product: on which crops, against what, how much and when. */
export interface CatalogueCropProtectionUse {
  /** Unique key of the use, e.g. "ctgb_14709_WG 01" */
  g_use_key: string
  /** Crops the product may be used on. Source: selected `targetCrops`. */
  g_use_crops: CatalogueCropProtectionUseCrop[]
  /** Targets the product may be used against. Source: selected `targetOrganisms`. */
  g_use_targets: CatalogueCropProtectionUseTarget[]
  /** First growth stage of the crop (BBCH, 0-99). Source: `growthStage.from`. */
  g_use_bbch_min: number | null
  /**
   * Last growth stage of the crop (BBCH, 0-99). Lower than `g_use_bbch_min` when the period runs
   * over the winter, e.g. 89 to 69. Source: `growthStage.to`.
   */
  g_use_bbch_max: number | null
  /**
   * Months in which the use is allowed (1-12), in order of the season, e.g. [11, 12, 1].
   * Source: `applicationTiming`.
   */
  g_use_months: number[] | null
  /** Maximum dose per application, in `g_use_dose_unit`. Source: `maximumProductDose`. */
  g_use_dose_max: number | null
  /** Unit of the dose, e.g. "L/ha", "kg/ha" or "%" */
  g_use_dose_unit: string | null
  /** Maximum number of applications per crop cycle. Source: `amountOfApplications.perUse`. */
  g_use_applications_max_cultivation: number | null
  /**
   * Maximum number of applications per 12 months. Source: `amountOfApplications.perCropSeason`,
   * which holds the number per 12 months on the label, despite its name.
   */
  g_use_applications_max_12_months: number | null
  /**
   * Maximum total dose, in `g_use_dose_max_season_unit`. It applies per crop cycle when
   * `g_use_applications_max_cultivation` is given, and otherwise per 12 months.
   * Source: `maximumProductDosePerCropSeason`.
   */
  g_use_dose_max_season: number | null
  /** Unit of the maximum total dose, e.g. "L/ha" */
  g_use_dose_max_season_unit: string | null
  /** Minimum number of days between applications. Source: `minimumIntervalBetweenApplications`. */
  g_use_interval_min: number | null
  /** Lowest water volume (L/ha). Source: `watervolumeScale.min`. */
  g_use_water_min: number | null
  /** Highest water volume (L/ha). Source: `watervolumeScale.max`. */
  g_use_water_max: number | null
  /**
   * Minimum number of days between the last application and the harvest. Ctgb leaves it out for some
   * uses that have it on the label, so `null` does not mean that there is none. Source: `phiDays`.
   */
  g_use_pre_harvest_interval: number | null
  /** Remarks on the label. Source: `remarks`. */
  g_use_remarks: string | null
  /** Restrictions on the label; empty when there are none */
  g_use_restrictions: CatalogueCropProtectionUseRestriction[]
  /**
   * Maximum amount of active substance per 12 months (kg/ha), for all products with the same
   * substance together. Read by hand from the labels; `null` when the label has no such maximum.
   * Only given for products with one active substance, so it is clear which substance it is about.
   */
  g_use_substance_max: number | null
  /** Start date of the label the use comes from, as `YYYY-MM-DD` */
  g_use_valid_from: string | null
  /** Hash of the content of the use; changes when the label changes */
  hash?: string | null
}

/** A crop protection product or basic substance, with its active substances and legal uses. */
export interface CatalogueCropProtectionItem {
  /** Unique id: the catalogue and the Ctgb id, e.g. "ctgb_14709" */
  g_id_catalogue: string
  /** Catalogue the product comes from */
  g_source: CatalogueCropProtectionName
  /** Name of the product */
  g_name: string
  /**
   * Authorisation number, e.g. "15862". Not unique. `null` for basic substances and some temporary
   * exemptions. Source: `registrationNumber.nl`.
   */
  g_auth_number: string | null
  /**
   * Type of authorisation: "Regulier", "RegulierLowRisk", "Vrijstelling" (temporary exemption) or
   * "Basisstof" (basic substance, needs no authorisation). Source: `authorisationType.type`.
   */
  g_auth_type: string
  /** What the product does, e.g. ["Schimmelbestrijdingsmiddel"]. Source: `outcomeTypes`. */
  g_outcome_types: string[]
  /** First day of the authorisation, as `YYYY-MM-DD`. Source: `authorisationStartDate`. */
  g_auth_start: string | null
  /** Last day of the authorisation, as `YYYY-MM-DD`; `null` = no end. Source: `expirationDate`. */
  g_auth_expiry: string | null
  /**
   * Last day on which stocks may still be used after the authorisation ended, as `YYYY-MM-DD`.
   * `null` when the product is still authorised or has no such period. Source: `graceUsageDate`.
   */
  g_auth_use_up_end: string | null
  /** Link to the PDF of the label, which is the binding text */
  g_label_url: string | null
  /**
   * Whether the product may be used in organic farming, derived from its active substances: `true`
   * when all are allowed, `false` when one is not, otherwise `null`: the regulation is not clear, so
   * tell the user to check it before use. A basic substance (`g_auth_type` "Basisstof") that is
   * allowed may still not be used against weeds.
   */
  g_organic: boolean | null
  /** Active substances in the product */
  substances: CatalogueCropProtectionSubstance[]
  /** Professional uses in the open field */
  uses: CatalogueCropProtectionUse[]
  /** Hash of the product and its substances, without the uses */
  hash?: string | null
}

/** The products of a crop protection catalogue. */
export type CatalogueCropProtection = CatalogueCropProtectionItem[]

/**
 * Link between a cultivation in FDM and a crop on the labels. A cultivation can have several links:
 * permanent grassland is both "Weiland" and "Maaigrasland".
 */
export interface CropProtectionCropLinkItem {
  /** Cultivation in the BRP catalogue, e.g. "nl_233" */
  b_lu_catalogue: string
  /** Name of the crop on the Ctgb labels, e.g. "Wintertarwe" */
  g_crop_label_term: string
  /** EPPO code of the cultivation, e.g. "TRZAW" */
  g_crop_eppo: string | null
  /** Whether a person has checked the link */
  checked: boolean
}

/** Zone around a drinking water well, designated by the province. */
export type CropProtectionAreaType =
  | "water_extraction_area"
  | "groundwater_protection_area"
  | "borehole_free_zone"

/** A public rule on crop protection in a zone around a drinking water well. */
export interface CropProtectionAreaRuleItem {
  /** Who set the rule: "national" or the code of the province */
  g_rule_source: string
  /** Zone in which the rule applies */
  g_area_type: CropProtectionAreaType
  /**
   * `ban_all`: no product may be used. `ban_substances`: products with a listed substance may not be
   * used. `allow_only`: only products with the listed substances may be used. `notice`: other rules
   * may apply, which the user has to check.
   */
  g_rule_type: "ban_all" | "ban_substances" | "allow_only" | "notice"
  /**
   * Substances the rule is about, as `g_id_substance`. `null` for `ban_all` and `notice`, and for a
   * `ban_substances` rule on all substances with `g_substance_priority_hazardous`.
   */
  g_rule_substances: string[] | null
  /** Link to the text of the rule */
  g_rule_url: string
  /** First day of the rule, as `YYYY-MM-DD` */
  g_rule_valid_from: string
  /** Last day of the rule, as `YYYY-MM-DD`; `null` when it still applies */
  g_rule_valid_to: string | null
}
