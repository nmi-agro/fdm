import { describe, expect, it } from "vitest"
import { formatNumber } from "./layout"

describe("formatNumber", () => {
  it("writes a decimal comma", () => {
    expect(formatNumber(18.5, 1)).toBe("18,5")
    expect(formatNumber(0, 2)).toBe("0,00")
  })

  it("rounds a sum with rounding noise like the number it stands for", () => {
    // Without the correction, toFixed(1) gives "19.3" here, while 19.35 gives "19.4"
    expect(formatNumber(19.349999999999998, 1)).toBe("19,4")
    expect(formatNumber(19.35, 1)).toBe("19,4")
  })
})
