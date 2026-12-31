/**
 * The fields of the crop protection catalogue: names, types, units, meaning and source.
 *
 * "Ctgb" in the descriptions is the public API of the Dutch Board for the Authorisation of Plant
 * Protection Products and Biocides (https://public.mst.ctgb.nl/public-api/1.0). Texts and units are
 * kept in Dutch, exactly as Ctgb publishes them. A few values that differ from the label are
 * corrected, see `label-corrections.json`.
 *
 * `null` means that the source gives no value, unless the field says otherwise, as for
 * `g_auth_expiry`, `g_organic` and `g_rule_substances`. It never means zero: 0 is a real value for the
 * growth stage, the pre-harvest interval and the water volume.
 */

/** Name of a crop protection catalogue. */
export type CatalogueCropProtectionName = "ctgb"

/**
 * A crop on the label, or a crop group.
 *
 * The name of a group does not mean that every crop in it is allowed: for "Ui-achtigen m.u.v.
 * zaaiui" the list has the group and its crops, except "Zaaiui". So look for the crop itself.
 */
export interface CatalogueCropProtectionUseCrop {
  /** Dutch name of the crop, e.g. "Consumptieaardappel" */
  name: string
  /**
   * Groups the crop belongs to on the label, from large to small, e.g. ["Akkerbouwgewassen",
   * "Aardappelen"]. Needed to know what the name means: "Appel" is a crop in the group
   * "Fruitgewassen" and a tree in a nursery in the group "Boomkwekerijgewassen".
   */
  groups: string[]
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
   * restriction, to be read in `sentence`. Derived from the sentence.
   */
  type: "ban" | "condition"
  /**
   * First day of the period in each year, as `MM-DD`; `null` when the period from Ctgb is not the one
   * in the sentence, which then has to be read. A `ban` always applies all year.
   */
  start: string | null
  /**
   * Last day of the period in each year, as `MM-DD`; before `start` when it runs over New Year. "Tot
   * 1 maart" on the label ends the day before: "02-29", also in years without that day. `null`: see
   * `start`.
   */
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
  /**
   * Whether it is a priority hazardous substance under Directive 2008/105/EC, Annex I, Part A.
   * `null`: not known, because Ctgb gives no CAS number to compare. So do not read it as "no".
   */
  g_substance_priority_hazardous: boolean | null
  /**
   * Whether Annex I of Regulation (EU) 2021/1165 allows the substance in organic farming, for the
   * function of this product. `null`: the regulation is not clear about it, so tell the user to
   * check it before use.
   */
  g_substance_organic: boolean | null
}

/**
 * What the crop on the label is grown for, when that is not the normal product: seed for sowing, or
 * young plants (propagation).
 */
export type CropProtectionCropPurpose = "seed" | "propagation"

/** Purpose of a use: one purpose, or the normal crop and its young plants together */
export type CropProtectionUsePurpose = CropProtectionCropPurpose | "production_and_propagation"

/** One legal use of a product: on which crops, against what, how much and when. */
export interface CatalogueCropProtectionUse {
  /** Unique key of the use, e.g. "ctgb_14709_WG 01" */
  g_use_key: string
  /** Crops the product may be used on. Source: selected and complete `targetCrops`. */
  g_use_crops: CatalogueCropProtectionUseCrop[]
  /**
   * Set when the remarks limit the use to the crop grown for seed or for young plants, e.g.
   * "pastinaak voor zaadteelt". The use is then not allowed on the normal crop, except with
   * `production_and_propagation`: that is for both. `null` when the remarks do not name a purpose, so
   * the use is for the normal crop only, or when the names in `g_use_crops` already show it, e.g. "Groentenzaadteelt".
   * Derived from `remarks`, because Ctgb has no field for it.
   */
  g_use_crop_purpose: CropProtectionUsePurpose | null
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
  /**
   * Maximum dose per application, in `g_use_dose_unit`; `null` also when Ctgb gives a dose above
   * `g_use_dose_max_season`, which is then `null` too. For a treatment of spots, strips or paths it
   * is the maximum per hectare of the whole field; the label can give a higher dose for the treated
   * area only. Source: `maximumProductDose`.
   */
  g_use_dose_max: number | null
  /** Unit of the dose, e.g. "L/ha", "kg/ha" or "%" */
  g_use_dose_unit: string | null
  /**
   * Maximum number of applications per crop cycle; `null` when the label does not give it, which
   * does not mean zero. Source: `amountOfApplications.perUse`.
   */
  g_use_applications_max_cultivation: number | null
  /**
   * Maximum number of applications per 12 months; `null` when the label does not give it, which does
   * not mean zero. Source: `amountOfApplications.perCropSeason`, which holds the number per 12 months
   * on the label, despite its name.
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
  /**
   * Minimum number of days between applications. A few uses have 0, as Ctgb gives it. That can also
   * mean that the value is missing, so read the label then. Source:
   * `minimumIntervalBetweenApplications`.
   */
  g_use_interval_min: number | null
  /** Lowest water volume (L/ha). Source: `watervolumeScale.min`. */
  g_use_water_min: number | null
  /** Highest water volume (L/ha). Source: `watervolumeScale.max`. */
  g_use_water_max: number | null
  /**
   * Minimum number of days between the last application and the harvest. `null` does not mean that
   * there is no limit: the label can give a last growth stage instead of days, see
   * `g_use_bbch_max`, and Ctgb leaves out some values. Source: `phiDays`.
   */
  g_use_pre_harvest_interval: number | null
  /** Remarks on the label. Source: `remarks`. */
  g_use_remarks: string | null
  /** Restrictions on the label; empty when there are none */
  g_use_restrictions: CatalogueCropProtectionUseRestriction[]
  /**
   * Maximum amount of active substance per 12 months (kg/ha), for all products with the same
   * substance together. Read from the labels; `null` when the label has no such maximum or when nobody
   * has read it for this. Only given for products with one active substance, so it is clear which
   * substance it is about.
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
  /**
   * Link to the PDF of the label, which is the binding text. When Ctgb gives no current label, this is
   * an earlier one, also for some products whose end date has not passed: check those at Ctgb.
   */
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
 * Link between a cultivation in FDM and a crop on the labels.
 *
 * A use applies to the cultivation when one of its `g_use_crops` has the name `g_crop_label_term`
 * and has `g_crop_label_group` in its `groups`, and when `g_use_crop_purpose` is the same as
 * `g_crop_label_purpose`, with two exceptions:
 * - a use for `production_and_propagation` applies to links with the purpose `null` or `propagation`;
 * - in a use for `seed`, a crop whose name or groups already show it, such as "Groentenzaadteelt",
 *   applies to links with the purpose `null`.
 *
 * A cultivation can have several links: "Asperges" is both "Groene asperge" and "Witte asperge" on
 * the labels.
 *
 * A cultivation that stands for many crops, such as "bos- en haagplanten", has no link: a label can
 * exclude some of those crops, so the user has to read the label. Exceptions are other pome and stone
 * fruit and other small fruit, linked to the group: Ctgb leaves out these groups when a label
 * excludes one of the fruits.
 */
export interface CropProtectionCropLinkItem {
  /** Code of the cultivation in FDM, e.g. "nl_233" */
  b_lu_catalogue: string
  /**
   * Name of the crop on the labels, e.g. "Wintertarwe". Null when no label has the
   * crop: then no use applies, and the link only gives the EPPO code.
   */
  g_crop_label_term: string | null
  /**
   * Group on the labels in which the name has the right meaning, e.g. "Wintergraan". Null when
   * `g_crop_label_term` is null.
   */
  g_crop_label_group: string | null
  /** Purpose of the crop, for a cultivation for seed or young plants; null for the normal product */
  g_crop_label_purpose: CropProtectionCropPurpose | null
  /** EPPO code of the crop, e.g. "TRZAW"; null when there is none */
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
  /** Link to the text of the rule, or for a `notice` to an explanation */
  g_rule_url: string
  /** First day on which the current text of the rule applies, as `YYYY-MM-DD` */
  g_rule_valid_from: string
  /** Last day of the rule, as `YYYY-MM-DD`; `null` when it still applies */
  g_rule_valid_to: string | null
}
