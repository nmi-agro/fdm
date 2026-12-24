import { readFile, writeFile } from "node:fs/promises"
/**
 * Adds the crops that are missing in `crops.json`. Run by hand, from `fdm-data`, after an update of
 * the BRP list or of `ctgb.json`:
 *
 *   pnpm exec tsx src/cropprotection/match-crops.ts
 *
 * The script only adds crops for which it finds a name on the labels, with `checked: false`. It
 * never changes a row that is already there. It prints the crops without a link, the rows with only an
 * EPPO code whose crop is on a label now, and the rows that no longer fit the labels. Fill in and
 * check those by hand in `crops.json`.
 */
import type { CropProtectionCropLinkItem } from "./cropprotection.types"
import { getCropProtectionCatalogue } from "."
import brp from "../cultivations/catalogues/brp.json"
import { isUseForCropLink, matchCrop } from "./crop-link"

/** Cultivations that stand for many crops, so they get no link although their name is on a label */
const MANY_CROPS = new Set([
  "nl_661", // overige granen
  "nl_1876", // snijgroen
  "nl_2298", // groenbemesters, vlinderbloemige
])

const url = new URL("./crops.json", import.meta.url)
const links: CropProtectionCropLinkItem[] = JSON.parse(await readFile(url, "utf8"))
const products = await getCropProtectionCatalogue("ctgb")
const uses = products.flatMap((product) => product.uses)
const labelCrops = uses.flatMap((use) => use.g_use_crops)

const linked = new Set(links.map((link) => link.b_lu_catalogue))
const missing = brp.filter((crop) => !linked.has(crop.b_lu_catalogue))
const added: CropProtectionCropLinkItem[] = []
const unmatched: string[] = []
for (const { b_lu_catalogue, b_lu_name } of missing) {
  const target = MANY_CROPS.has(b_lu_catalogue) ? null : matchCrop(b_lu_name, labelCrops)
  if (target) added.push({ b_lu_catalogue, ...target, checked: false })
  else unmatched.push(`${b_lu_catalogue} ${b_lu_name}`)
}

const names = new Map(brp.map((crop) => [crop.b_lu_catalogue, crop.b_lu_name]))
const nowOnLabel = links.flatMap(({ b_lu_catalogue, g_crop_label_term }) => {
  if (g_crop_label_term !== null) return []
  const name = names.get(b_lu_catalogue) ?? ""
  const target = matchCrop(name, labelCrops)
  return target ? [`${b_lu_catalogue} ${name}: ${JSON.stringify(target)}`] : []
})

const outdated = links.filter(
  (link) => link.g_crop_label_term !== null && !uses.some((use) => isUseForCropLink(use, link)),
)

const rows = [...links, ...added].sort((a, b) =>
  a.b_lu_catalogue.localeCompare(b.b_lu_catalogue, "en", { numeric: true }),
)
await writeFile(url, `[\n${rows.map((row) => `  ${JSON.stringify(row)}`).join(",\n")}\n]\n`)

console.log(`Without a link (${unmatched.length}):`)
for (const crop of unmatched) console.log(`- ${crop}`)
console.log(`\nOnly an EPPO code, but on a label now (${nowOnLabel.length}):`)
for (const crop of nowOnLabel) console.log(`- ${crop}`)
console.log(`\nNo longer on a label (${outdated.length}):`)
for (const row of outdated) console.log(`- ${JSON.stringify(row)}`)
console.log(`\nAdded ${added.length} crops`)
