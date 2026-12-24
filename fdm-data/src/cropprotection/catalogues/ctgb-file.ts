import type { CtgbItem, CtgbItemUse } from "./ctgb-map"
import { hashContent } from "../hash"

const CROPS = "g_use_crops" satisfies keyof CtgbItemUse

/** Fields of a use that often have the same value in many uses */
const SHARED_FIELDS: ReadonlySet<string> = new Set<keyof CtgbItemUse>([
  CROPS,
  "g_use_targets",
  "g_use_remarks",
  "g_use_restrictions",
])

/**
 * The content of `ctgb.json`: the products from Ctgb, written in a short way. Without it the file
 * would be many times as large.
 */
export interface CtgbFile {
  /** Day the data was downloaded from Ctgb, as `YYYY-MM-DD` */
  downloaded: string
  /** Names of the fields of a use, in the order of the values in `uses` */
  useFields: string[]
  /**
   * Values of the shared fields, by the code that is used for them in `uses`. A list of crops has
   * the codes of its crops, because the same crops are in many lists.
   */
  shared: Record<string, unknown>
  /** Products, with the values of every use in the order of `useFields` */
  products: (Omit<CtgbItem, "uses"> & { uses: unknown[][] })[]
}

/**
 * Prepares products for the file: the names of the fields and the values that many uses share are
 * stored once.
 *
 * The code of a shared value depends only on its content. So a new value does not change the other
 * products in the file, which it would do when the values were numbered.
 *
 * @param items - Products with only the data from Ctgb
 * @param downloaded - Day the data was downloaded, as `YYYY-MM-DD`
 */
export async function packCatalogue(items: CtgbItem[], downloaded: string): Promise<CtgbFile> {
  const useFields = Object.keys(items.find(({ uses }) => uses.length)?.uses[0] ?? {})
  const shared: CtgbFile["shared"] = {}
  const share = async (value: unknown): Promise<string> => {
    const code = await hashContent([value])
    if (code in shared && JSON.stringify(shared[code]) !== JSON.stringify(value)) {
      throw new Error(`Two different values have the code ${code}`)
    }
    shared[code] = value
    return code
  }

  const shareField = async (field: string, value: unknown): Promise<unknown> => {
    if (!SHARED_FIELDS.has(field) || value === null) return value
    return await share(field === CROPS ? await Promise.all((value as unknown[]).map(share)) : value)
  }

  const products: CtgbFile["products"] = []
  for (const item of items) {
    const uses: unknown[][] = []
    for (const use of item.uses) {
      const values = Object.entries(use)
      if (values.map(([field]) => field).join() !== useFields.join()) {
        throw new Error(`${use.g_use_key} has other fields than the first use`)
      }
      uses.push(await Promise.all(values.map(([field, value]) => shareField(field, value))))
    }
    products.push({ ...item, uses })
  }
  return {
    downloaded,
    useFields,
    shared: Object.fromEntries(Object.entries(shared).sort(([a], [b]) => (a < b ? -1 : 1))),
    products: products.sort((a, b) => (a.g_id_catalogue < b.g_id_catalogue ? -1 : 1)),
  }
}

/**
 * Gives the products in the file, with all fields of their uses.
 *
 * @param file - Content of `ctgb.json`
 */
export function unpackCatalogue({ useFields, shared, products }: CtgbFile): CtgbItem[] {
  const getShared = (code: unknown): unknown => {
    if (typeof code !== "string" || !(code in shared)) {
      throw new Error(`No value with the code ${JSON.stringify(code)}`)
    }
    return shared[code]
  }
  const cropLists = new Map<unknown, unknown[]>()
  const getCrops = (code: unknown): unknown[] => {
    const crops = cropLists.get(code) ?? (getShared(code) as unknown[]).map(getShared)
    cropLists.set(code, crops)
    return crops
  }
  const getValue = (field: string, value: unknown) => {
    if (!SHARED_FIELDS.has(field) || value === null) return value
    return field === CROPS ? getCrops(value) : getShared(value)
  }
  return products.map((product) => ({
    ...product,
    uses: product.uses.map(
      (values) =>
        Object.fromEntries(
          useFields.map((field, index) => [field, getValue(field, values[index])]),
        ) as unknown as CtgbItemUse,
    ),
  }))
}

/**
 * Turns the file into text, with one shared value or product per line. A Git diff then shows only
 * the products that changed.
 *
 * @param file - Content of `ctgb.json`
 */
export function stringifyCatalogue({ downloaded, useFields, shared, products }: CtgbFile): string {
  const values = Object.entries(shared).map(([code, value]) => `"${code}":${JSON.stringify(value)}`)
  return `{
"downloaded":${JSON.stringify(downloaded)},
"useFields":${JSON.stringify(useFields)},
"shared":{
${values.join(",\n")}
},
"products":[
${products.map((product) => JSON.stringify(product)).join(",\n")}
]
}
`
}
