/**
 * Updates the Ctgb data in this folder. Run by hand, from `fdm-data`:
 *
 *   pnpm exec tsx src/cropprotection/update-ctgb.ts --fixtures
 *
 * `--fixtures` downloads the products in `catalogues/fixtures/products.ts` again. Nothing is
 * written when one download fails. Afterwards, set `fixturesDate` and run the tests: they check
 * that every product still shows the case it is in the list for.
 */
import { writeFile } from "node:fs/promises"
import { parseArgs } from "node:util"
import { fetchCtgbAuthorisation } from "./catalogues/ctgb"
import { fixtureProducts } from "./catalogues/fixtures/products"

const { values } = parseArgs({ options: { fixtures: { type: "boolean" } } })
if (!values.fixtures) throw new Error("Nothing to do: add --fixtures")

const files: { url: URL; text: string }[] = []
for (const { id, file, uses: names } of fixtureProducts) {
  const product = await fetchCtgbAuthorisation(id)
  const missing = names?.filter((name) => !product.uses?.some((use) => use.nameOfUse.name === name))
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
