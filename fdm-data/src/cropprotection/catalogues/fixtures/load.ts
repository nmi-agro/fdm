import { readFileSync } from "node:fs"
import type { CtgbAuthorisation } from "../ctgb-api.types"

/**
 * Reads one product from the test data.
 *
 * @param file - Name of the file, without `.json`; see `products.ts`
 */
export function loadFixture(file: string): CtgbAuthorisation {
  return JSON.parse(readFileSync(new URL(`${file}.json`, import.meta.url), "utf8"))
}
