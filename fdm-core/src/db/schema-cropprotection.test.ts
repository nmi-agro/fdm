import type {
  CatalogueCropProtectionItem,
  CatalogueCropProtectionSubstance,
  CatalogueCropProtectionUse,
  CatalogueCropProtectionUseCrop,
  CatalogueCropProtectionUseRestriction,
  CatalogueCropProtectionUseTarget,
  CropProtectionAreaRuleItem,
  CropProtectionCropLinkItem,
} from "@nmi-agro/fdm-data"
import { describe, expectTypeOf, it } from "vitest"
import type {
  cropProtectionAreaRulesTypeSelect,
  cropProtectionCatalogueSubstancesTypeSelect,
  cropProtectionCatalogueTypeSelect,
  cropProtectionCatalogueUseRestrictionsTypeSelect,
  cropProtectionCatalogueUsesTypeSelect,
  cropProtectionCropsTypeSelect,
  cropProtectionLabelCropsTypeSelect,
  cropProtectionLabelTargetsTypeSelect,
} from "./schema"

type Audit = "created" | "updated"
/** Lists the fields of a type one by one, so that an interface and a table type can be compared */
type Fields<T> = { [K in keyof T]: T[K] }
/** The fields of a type with a prefix, e.g. `name` becomes `g_label_crop_name` */
type Prefixed<T, P extends string> = { [K in keyof T & string as `${P}${K}`]: T[K] }

/**
 * The catalogue tables must have the same fields and types as fdm-data. A field that is added on one
 * side only gives an error in the type check. The omitted fields are the ones that differ on purpose.
 */
describe("crop protection tables and the types of fdm-data", () => {
  it("should have the fields of a product", () => {
    expectTypeOf<
      Fields<Omit<cropProtectionCatalogueTypeSelect, Audit | "hash" | "g_label_start">>
    >().toEqualTypeOf<Fields<Omit<CatalogueCropProtectionItem, "substances" | "uses" | "hash">>>()
  })

  it("should have the fields of a substance", () => {
    expectTypeOf<
      Fields<
        Omit<
          cropProtectionCatalogueSubstancesTypeSelect,
          Audit | "g_id_product_substance" | "g_id_catalogue"
        >
      >
    >().toEqualTypeOf<Fields<CatalogueCropProtectionSubstance>>()
  })

  it("should have the fields of a use", () => {
    // g_use_valid_from is never empty in the database
    expectTypeOf<
      Fields<
        Omit<
          cropProtectionCatalogueUsesTypeSelect,
          | Audit
          | "hash"
          | "g_id_use"
          | "g_id_catalogue"
          | "g_id_use_crops"
          | "g_id_use_targets"
          | "g_use_valid_from"
          | "g_use_valid_to"
        >
      >
    >().toEqualTypeOf<
      Fields<
        Omit<
          CatalogueCropProtectionUse,
          "hash" | "g_use_crops" | "g_use_targets" | "g_use_restrictions" | "g_use_valid_from"
        >
      >
    >()
  })

  it("should have the fields of a restriction", () => {
    expectTypeOf<
      Fields<
        Omit<
          cropProtectionCatalogueUseRestrictionsTypeSelect,
          Audit | "g_id_use_restriction" | "g_id_use"
        >
      >
    >().toEqualTypeOf<Prefixed<CatalogueCropProtectionUseRestriction, "g_use_restriction_">>()
  })

  it("should have the fields of a crop and a target on the label", () => {
    // The EPPO code of a crop is in cropprotection_crops
    expectTypeOf<
      Fields<Omit<cropProtectionLabelCropsTypeSelect, Audit | "g_id_label_crop">>
    >().toEqualTypeOf<Prefixed<Omit<CatalogueCropProtectionUseCrop, "eppo">, "g_label_crop_">>()
    expectTypeOf<
      Fields<Omit<cropProtectionLabelTargetsTypeSelect, Audit | "g_id_label_target">>
    >().toEqualTypeOf<Prefixed<CatalogueCropProtectionUseTarget, "g_label_target_">>()
  })

  it("should have the fields of a crop link and an area rule", () => {
    // `checked` is stored as g_crop_checked
    expectTypeOf<
      Fields<Omit<cropProtectionCropsTypeSelect, Audit | "g_id_crop_link" | "g_crop_checked">>
    >().toEqualTypeOf<Fields<Omit<CropProtectionCropLinkItem, "checked">>>()
    expectTypeOf<
      Fields<Omit<cropProtectionAreaRulesTypeSelect, Audit | "g_id_rule">>
    >().toEqualTypeOf<Fields<CropProtectionAreaRuleItem>>()
  })
})
