import { existsSync } from "node:fs"
import { readFile, writeFile } from "node:fs/promises"
import { parseArgs } from "node:util"
/**
 * Updates the Ctgb data in this folder. Run by hand, from `fdm-data`:
 *
 *   pnpm exec tsx src/cropprotection/update-ctgb.ts
 *
 * This downloads all products, writes `catalogues/ctgb.json` and prints what changed and which
 * values could not be read. Check that list before you commit the file. Then run the tests and add the
 * new hash to `content-versions.json`: databases only take over data with a higher version.
 *
 * With `--fixtures` it downloads the products in `catalogues/fixtures/products.ts` again instead.
 * Afterwards, set `fixturesDate` and run the tests: they check that every product still shows the
 * case it is in the list for.
 *
 * Nothing is written when one download fails.
 */
import type { CtgbFile } from "./catalogues/ctgb-file"
import type { CtgbItem } from "./catalogues/ctgb-map"
import { fetchCtgbAuthorisation, fetchCtgbAuthorisations } from "./catalogues/ctgb"
import { assertFewRemoved, describeChanges } from "./catalogues/ctgb-changes"
import { packCatalogue, stringifyCatalogue, unpackCatalogue } from "./catalogues/ctgb-file"
import {
  getEarliestExpiry,
  getExclusionReason,
  getLabelWarning,
  mapAuthorisation,
  toDutchDate,
} from "./catalogues/ctgb-map"
import { fixtureProducts } from "./catalogues/fixtures/products"
import { findUnreadSubstanceMax } from "./reference-data"

const { values } = parseArgs({ options: { fixtures: { type: "boolean" } } })
await (values.fixtures ? updateFixtures() : updateCatalogue())

async function updateCatalogue(): Promise<void> {
  const url = new URL("./catalogues/ctgb.json", import.meta.url)
  const stored: CtgbFile | null = existsSync(url) ? JSON.parse(await readFile(url, "utf8")) : null
  const today = toDutchDate(new Date().toISOString())!

  const products = await fetchCtgbAuthorisations(getEarliestExpiry(today))
  const items: CtgbItem[] = []
  const warnings: string[] = []
  const excluded: Record<string, number> = {}
  for (const product of products) {
    const reason = getExclusionReason(product, today)
    if (reason) {
      excluded[reason] = (excluded[reason] ?? 0) + 1
      continue
    }
    const result = await mapAuthorisation(product)
    items.push(result.item)
    const labelWarning = getLabelWarning(product, today)
    if (labelWarning) result.warnings.push(labelWarning)
    warnings.push(...result.warnings.map((text) => `${result.item.g_name}: ${text}`))
  }
  for (const { g_name, g_auth_number } of findUnreadSubstanceMax(items)) {
    warnings.push(`${g_name} (${g_auth_number}): read the label, see substance-caps.json`)
  }

  console.log(`Values to check (${warnings.length}):`)
  for (const warning of warnings) console.log(`- ${warning}`)
  if (stored) {
    const before = unpackCatalogue(stored)
    assertFewRemoved(before, items)
    console.log(`\nChanges since ${stored.downloaded}:`)
    const changes = describeChanges(before, items)
    for (const change of changes.length ? changes : ["none"]) console.log(`- ${change}`)
  }
  await writeFile(url, stringifyCatalogue(await packCatalogue(items, today)))
  console.log(`\nStored ${items.length} of ${products.length} products. Left out:`, excluded)
}

async function updateFixtures(): Promise<void> {
  const files: { url: URL; text: string }[] = []
  for (const { id, file, uses: names } of fixtureProducts) {
    const product = await fetchCtgbAuthorisation(id)
    const missing = names?.filter(
      (name) => !product.uses?.some((use) => use.nameOfUse.name === name),
    )
    if (missing?.length) {
      const known = product.uses?.map((use) => use.nameOfUse.name)
      throw new Error(`${file}: no use named ${missing.join("; ")}. Known: ${known?.join("; ")}`)
    }
    const uses = product.uses?.filter((use) => !names || names.includes(use.nameOfUse.name))
    files.push({
      url: new URL(`./catalogues/fixtures/${file}.json`, import.meta.url),
      text: `${toJson({ ...product, uses })}\n`,
    })
  }
  await Promise.all(files.map(({ url, text }) => writeFile(url, text)))
  console.log(`Updated ${files.length} fixtures`)
}

/** Writes JSON with every object and list that fits on one line, to keep the files short. */
function toJson(value: unknown, indent = "", keyLength = 0): string {
  if (typeof value !== "object" || value === null) return JSON.stringify(value)
  const isList = Array.isArray(value)
  const [open, close] = isList ? "[]" : "{}"
  const entries = Object.entries(value).filter(([, item]) => item !== undefined)
  if (!entries.length) return open + close

  const next = indent + "  "
  const lines = entries.map(([key, item]) =>
    isList ? toJson(item, next) : `${JSON.stringify(key)}: ${toJson(item, next, key.length + 4)}`,
  )
  const space = isList ? "" : " "
  const oneLine = open + space + lines.join(", ") + space + close
  // The product itself (no indent) is always written out, one field per line
  if (indent && !oneLine.includes("\n") && indent.length + keyLength + oneLine.length < 100) {
    return oneLine
  }
  return `${open}\n${next}${lines.join(`,\n${next}`)}\n${indent}${close}`
}
