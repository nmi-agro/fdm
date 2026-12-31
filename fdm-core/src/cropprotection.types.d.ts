import type * as schema from "./db/schema"

/** Columns for the administration of the catalogue itself */
type Internal = "hash" | "created" | "updated"

/** An active substance of a crop protection product. */
export type CropProtectionSubstance = Omit<
  schema.cropProtectionCatalogueSubstancesTypeSelect,
  "g_id_product_substance" | "g_id_catalogue" | "created" | "updated"
>

/** A restriction on the label of a use, such as a ban in groundwater protection areas. */
export type CropProtectionUseRestriction = Omit<
  schema.cropProtectionCatalogueUseRestrictionsTypeSelect,
  "g_id_use_restriction" | "g_id_use" | "created" | "updated"
>

/** A pest, disease, weed or other target on the label. */
export type CropProtectionTarget = Pick<
  schema.cropProtectionLabelTargetsTypeSelect,
  "g_label_target_name" | "g_label_target_eppo"
>

/**
 * A legal use of a product, in the version for the requested date. When `g_use_valid_from` is later
 * than that date, FDM does not know the label of that date and gives the first label it knows.
 */
export type CropProtectionUse = Omit<
  schema.cropProtectionCatalogueUsesTypeSelect,
  "g_id_use_crops" | "g_id_use_targets" | Internal
> & {
  /** Whether the use is only for bare land before the crop, and not for the crop itself */
  g_use_bare_land: boolean
  restrictions: CropProtectionUseRestriction[]
}

/** A legal use of a product with its targets, in the order of the label. */
export type CropProtectionUseWithTargets = CropProtectionUse & {
  targets: CropProtectionTarget[]
}

/** A crop protection product with its active substances and its legal uses on a cultivation. */
export type CropProtectionProduct = Omit<schema.cropProtectionCatalogueTypeSelect, Internal> & {
  substances: CropProtectionSubstance[]
  uses: CropProtectionUse[]
}

/** A public rule on crop protection in the zones around drinking water wells. */
export type CropProtectionAreaRule = Omit<
  schema.cropProtectionAreaRulesTypeSelect,
  "created" | "updated"
>
