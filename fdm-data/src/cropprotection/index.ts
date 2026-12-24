import type { CtgbFile } from "./catalogues/ctgb-file"
import type { CtgbItem } from "./catalogues/ctgb-map"
import type {
  CatalogueCropProtection,
  CatalogueCropProtectionItem,
  CatalogueCropProtectionName,
} from "./cropprotection.types"
import { unpackCatalogue } from "./catalogues/ctgb-file"
import { hashContent } from "./hash"
import { addReferenceData } from "./reference-data"

/**
 * Gives the products of a crop protection catalogue, with their active substances and legal uses.
 *
 * The `"ctgb"` catalogue has the plant protection products and basic substances with a professional
 * use in the open field that could be used at some moment in the 18 months before the download. It
 * is a stored copy of the public data of Ctgb, the Dutch Board for the Authorisation of Plant
 * Protection Products and Biocides; see {@link getCropProtectionCatalogueDate} for its date. The
 * label of the product (`g_label_url`) stays the binding text.
 *
 * Uses can share the same list of crops, targets or restrictions, so do not change these lists.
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
  return await Promise.all(unpackCatalogue(file).map(completeItem))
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

/** Loads the file only when it is needed, because it is large. */
async function loadCatalogue(catalogueName: CatalogueCropProtectionName): Promise<CtgbFile> {
  // eslint-disable-next-line typescript/no-unnecessary-condition -- the name can come from outside
  if (catalogueName !== "ctgb") {
    throw new Error(`catalogue ${String(catalogueName)} is not recognized`)
  }
  return (await import("./catalogues/ctgb.json")).default as unknown as CtgbFile
}

/** Adds the reference data and the hashes to a product. */
async function completeItem(ctgbItem: CtgbItem): Promise<CatalogueCropProtectionItem> {
  const { uses, ...product } = addReferenceData(ctgbItem)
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
