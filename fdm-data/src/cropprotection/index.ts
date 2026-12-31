import type { CtgbFile } from "./catalogues/ctgb-file"
import type {
  CatalogueCropProtection,
  CatalogueCropProtectionItem,
  CatalogueCropProtectionName,
  CropProtectionAreaRuleItem,
  CropProtectionCropLinkItem,
} from "./cropprotection.types"
import areaRules from "./area-rules.json"
import { unpackCatalogue } from "./catalogues/ctgb-file"
import contentVersions from "./content-versions.json"
import cropLinks from "./crops.json"
import { hashContent } from "./hash"

/**
 * Gives the products of a crop protection catalogue, with their active substances and legal uses.
 *
 * The `"ctgb"` catalogue has the plant protection products and basic substances with a professional
 * use in the open field that could be used at some moment in the 18 months before the download. It
 * is a stored copy of the public data of Ctgb, the Dutch Board for the Authorisation of Plant
 * Protection Products and Biocides; see {@link getCropProtectionCatalogueDate} for its date. The
 * label of the product (`g_label_url`) stays the binding text.
 *
 * Products and uses can share the same lists, such as crops or targets, so do not change these lists.
 *
 * @param catalogueName - Name of the catalogue. Currently supported: `"ctgb"`
 * @returns The products, sorted by id, with a hash for every product and every use
 * @throws Error when the catalogue is not recognized
 *
 * @example
 * ```typescript
 * const products = await getCropProtectionCatalogue("ctgb")
 * const dagonis = products.find((product) => product.g_name === "Dagonis")
 * ```
 */
export async function getCropProtectionCatalogue(
  catalogueName: CatalogueCropProtectionName,
): Promise<CatalogueCropProtection> {
  const file = await loadCatalogue(catalogueName)
  // Loaded here, so that the reference files are not in a browser bundle that uses other functions
  const { addReferenceData } = await import("./reference-data")
  const items = unpackCatalogue(file)
    .map(addReferenceData)
    // Ctgb gives a few products uses in the open field that are not on the label
    .filter(({ uses }) => uses.length > 0)
  return await Promise.all(items.map(addHashes))
}

/**
 * Gives the day on which the data of a crop protection catalogue was downloaded from its source.
 * Later changes, such as a withdrawn product, are not in the catalogue.
 *
 * @param catalogueName - Name of the catalogue. Currently supported: `"ctgb"`
 * @returns Date as `YYYY-MM-DD`
 * @throws Error when the catalogue is not recognized
 */
export async function getCropProtectionCatalogueDate(
  catalogueName: CatalogueCropProtectionName,
): Promise<string> {
  return (await loadCatalogue(catalogueName)).downloaded
}

/**
 * Gives the version of the crop protection data: the catalogue, the crop links and the area rules
 * together. It goes up with every change of the content, also when the download date stays the same,
 * as with a correction. A database can use it to refuse older data.
 *
 * @returns Version number, starting at 1
 */
export function getCropProtectionVersion(): number {
  // One hash per version; a test fails when the content is not the same as the last one
  return contentVersions.length
}

/**
 * Gives the links between the cultivations in FDM and the crops on the labels. Use them to find the
 * uses that apply to a cultivation; {@link CropProtectionCropLinkItem} describes the rule.
 *
 * Cultivations without a crop on the labels, such as a pond, have no link. Neither have those that
 * stand for many crops, such as "bos- en haagplanten". The links with `checked: false` are a draft
 * that nobody has checked yet.
 *
 * EPPO codes: EPPO (https://gd.eppo.int), last download on 24 December 2026.
 *
 * All callers get the same list, so do not change it.
 *
 * @returns The links, sorted by the code of the cultivation
 */
export function getCropProtectionCropLinks(): CropProtectionCropLinkItem[] {
  return cropLinks as CropProtectionCropLinkItem[]
}

/**
 * Gives the national rules on crop protection in the zones around drinking water wells:
 *
 * - Groundwater protection areas: no products with a priority hazardous substance (article 27a of
 *   the Besluit gewasbeschermingsmiddelen en biociden). The article also bans these products near
 *   surface water, which is not a zone and therefore not in this list.
 * - Water extraction areas: a notice that the province can have its own rules, up to a ban on all
 *   products. Article 27a does not name these areas.
 *
 * The rules of the provinces are not included. The restrictions on the label of a product are in
 * `g_use_restrictions` of its uses. This is not legal advice: the text at `g_rule_url` is binding.
 *
 * All callers get the same list, so do not change it.
 *
 * @returns The rules
 */
export function getCropProtectionAreaRules(): CropProtectionAreaRuleItem[] {
  return areaRules as CropProtectionAreaRuleItem[]
}

/** Loads the file only when it is needed, because it is large. */
async function loadCatalogue(catalogueName: CatalogueCropProtectionName): Promise<CtgbFile> {
  // eslint-disable-next-line typescript/no-unnecessary-condition -- the name can come from outside
  if (catalogueName !== "ctgb") {
    throw new Error(`catalogue ${String(catalogueName)} is not recognized`)
  }
  return (await import("./catalogues/ctgb.json")).default as unknown as CtgbFile
}

/** Adds a hash to a product and to each of its uses. */
async function addHashes({
  uses,
  ...product
}: CatalogueCropProtectionItem): Promise<CatalogueCropProtectionItem> {
  return {
    ...product,
    uses: await Promise.all(
      uses.map(async (use) => {
        // The key identifies the use, and a new label changes the start date of every use
        const { g_use_key: _key, g_use_valid_from: _validFrom, ...content } = use
        return { ...use, hash: await hashContent(content) }
      }),
    ),
    hash: await hashContent(product),
  }
}
