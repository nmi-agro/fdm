import { describe, expect, it } from "vitest"
import { hashContent } from "./hash"

describe("hashContent", () => {
  it("does not depend on the order of the fields or on fields without a value", async () => {
    const hash = await hashContent({ dose: 0.75, crops: [{ name: "Ui", eppo: ["ALLCE"] }] })
    expect(await hashContent({ crops: [{ eppo: ["ALLCE"], name: "Ui" }], dose: 0.75 })).toBe(hash)
    expect(
      await hashContent({
        dose: 0.75,
        unit: null,
        crops: [{ name: "Ui", eppo: ["ALLCE"], group: undefined }],
      }),
    ).toBe(hash)
  })

  it("changes when a value changes, also inside a list", async () => {
    const hash = await hashContent({ dose: 1, crops: [{ name: "Ui" }] })
    expect(await hashContent({ dose: 2, crops: [{ name: "Ui" }] })).not.toBe(hash)
    expect(await hashContent({ dose: 1, crops: [{ name: "Prei" }] })).not.toBe(hash)
  })

  it("sees zero and an empty list as a value", async () => {
    expect(await hashContent({ days: 0 })).not.toBe(await hashContent({ days: null }))
    expect(await hashContent({ crops: [] })).not.toBe(await hashContent({}))
  })
})
