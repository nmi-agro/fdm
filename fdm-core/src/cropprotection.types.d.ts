import type * as GeoJSON from "geojson"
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

/**
 * The treated part of a field as a geometry. A `Polygon` is stored as a `MultiPolygon`; `null` means
 * the whole field, or the part given by `g_app_area`.
 */
export type CropProtectionZoneInput = GeoJSON.Polygon | GeoJSON.MultiPolygon | null

/** One field and product of a treatment. */
export interface CropProtectionApplicationInput {
  b_id: string
  /** Cultivation that is treated. Without it: the one on the field, or else the next one */
  b_lu?: string
  g_id_catalogue: string
  /** Version of the legal use. Without it, the use is not on the label in FDM */
  g_id_use?: string | null
  /** Moment or day of the treatment */
  g_app_date: Date
  /** Local start time, such as "21:30", for labels that limit the time of day */
  g_app_start?: string | null
  /** Dose, in the unit of the label */
  g_app_dose?: number | null
  /** Only needed when the label gives no unit */
  g_app_dose_unit?: string | null
  /** Water volume (L/ha) */
  g_app_water?: number | null
  /** Treated part of the field without a known location (ha). Not together with a zone */
  g_app_area?: number | null
  g_app_geometry_zone?: CropProtectionZoneInput
  /** Growth stage of the crop (BBCH, 0-99) */
  g_app_bbch?: number | null
  /** Names of the targets, as on the label */
  g_app_target?: string[] | null
  /** Targets that are not on the label */
  g_app_target_note?: string | null
}

/** Changes of a record: a value that is not given stays the same, `null` makes it empty. */
export type CropProtectionApplicationChanges = Partial<CropProtectionApplicationInput>

/** A record of a crop protection treatment: one product on one field. */
export type CropProtectionApplication = Omit<
  schema.cropProtectionApplyingTypeSelect,
  "g_app_geometry_zone"
> &
  Pick<schema.cropProtectionCatalogueTypeSelect, "g_name" | "g_auth_number" | "g_auth_type"> & {
    b_name: schema.fieldsTypeSelect["b_name"]
    b_lu_catalogue: schema.cultivationsTypeSelect["b_lu_catalogue"]
    b_lu_name: schema.cultivationsCatalogueTypeSelect["b_lu_name"]
    /** Treated part of the field as it was drawn; `null` means no zone */
    g_app_geometry_zone: GeoJSON.MultiPolygon | null
    /**
     * Treated area (ha): the zone within the field, else `g_app_area` but at most the area of the
     * field, else the area of the field
     */
    g_app_area_treated: number | null
    substances: CropProtectionSubstance[]
    /** EPPO codes of the crop; normally one, and none when the code is not known */
    g_crop_eppo: string[]
  }

/** A zone that was drawn earlier for crop protection on a field. */
export interface CropProtectionZone {
  g_app_geometry_zone: GeoJSON.MultiPolygon
  /** Area of the zone within the field (ha) */
  g_app_area_treated: number
  /** Date of the last treatment of this zone */
  last_used: Date
  /** Number of records with this zone */
  usage_count: number
}
