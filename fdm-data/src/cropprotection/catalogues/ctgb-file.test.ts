import { describe, expect, it } from "vitest"
import type { CtgbItem } from "./ctgb-map"
import { packCatalogue, stringifyCatalogue, unpackCatalogue } from "./ctgb-file"
import { mapAuthorisation } from "./ctgb-map"
import { loadFixture } from "./fixtures/load"

const loadItem = async (file: string) => (await mapAuthorisation(loadFixture(file))).item
const dagonis = await loadItem("dagonis")
const luna = await loadItem("luna-sensation")

const byId = (a: CtgbItem, b: CtgbItem) => (a.g_id_catalogue < b.g_id_catalogue ? -1 : 1)

describe("the stored file", () => {
  it("gives the same products back", async () => {
    const text = stringifyCatalogue(await packCatalogue([dagonis, luna], "2026-12-24"))
    const file = JSON.parse(text)
    expect(file.downloaded).toBe("2026-12-24")
    expect(unpackCatalogue(file)).toEqual([dagonis, luna].sort(byId))
  })

  it("does not depend on the order of the products", async () => {
    const text = stringifyCatalogue(await packCatalogue([dagonis, luna], "2026-12-24"))
    expect(stringifyCatalogue(await packCatalogue([luna, dagonis], "2026-12-24"))).toBe(text)
  })

  it("has every shared value once, and one line per value and product", async () => {
    const copy = { ...dagonis, g_id_catalogue: "ctgb_0" }
    const single = await packCatalogue([dagonis], "2026-12-24")
    const double = await packCatalogue([dagonis, copy], "2026-12-24")
    expect(double.shared).toEqual(single.shared)
    const countLines = (text: string) => text.split("\n").length
    expect(countLines(stringifyCatalogue(double))).toBe(countLines(stringifyCatalogue(single)) + 1)
  })

  it("keeps the lines of other products the same when a product is added", async () => {
    const before = stringifyCatalogue(await packCatalogue([dagonis], "2026-12-24"))
    const after = stringifyCatalogue(await packCatalogue([dagonis, luna], "2026-12-24"))
    const line = before.split("\n").find((text) => text.includes('"g_name":"Dagonis"'))
    expect(line).toBeDefined()
    expect(after).toContain(line)
  })

  it("can be empty", async () => {
    const text = stringifyCatalogue(await packCatalogue([], "2026-12-24"))
    expect(unpackCatalogue(JSON.parse(text))).toEqual([])
  })

  it("throws when a use has other fields than the others", async () => {
    const { g_use_remarks: _, ...use } = luna.uses[0]
    const other = { ...luna, uses: [use as CtgbItem["uses"][number]] }
    await expect(packCatalogue([dagonis, other], "2026-12-24")).rejects.toThrow("has other fields")
  })

  it("throws when a shared value is missing", async () => {
    const file = await packCatalogue([dagonis], "2026-12-24")
    expect(() => unpackCatalogue({ ...file, shared: {} })).toThrow("No value with the code")
  })
})
