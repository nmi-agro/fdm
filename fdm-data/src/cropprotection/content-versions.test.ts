import { expect, it } from "vitest"
import {
  getCropProtectionAreaRules,
  getCropProtectionCatalogue,
  getCropProtectionCropLinks,
  getCropProtectionVersion,
} from "."
import contentVersions from "./content-versions.json"
import { hashContent } from "./hash"

it("has a new version when the crop protection data changed", async () => {
  const products = await getCropProtectionCatalogue("ctgb")
  const content = [
    products.map(({ g_id_catalogue, hash, uses }) => [
      g_id_catalogue,
      hash,
      uses.map((use) => [use.g_use_key, use.g_use_valid_from, use.hash]),
    ]),
    getCropProtectionCropLinks(),
    getCropProtectionAreaRules(),
  ]
  expect(
    contentVersions.at(-1),
    "The data changed: add the received hash at the end of content-versions.json. Never remove a hash that is already on development or main.",
  ).toBe(await hashContent(content))
  expect(getCropProtectionVersion()).toBe(contentVersions.length)
})
