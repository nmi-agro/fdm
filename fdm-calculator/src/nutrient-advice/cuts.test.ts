import { describe, expect, it } from "vitest"
import type { NutrientAdviceCut } from "./types"
import { classifyYieldClass, selectCutAdviceForYield } from "./cuts"

describe("classifyYieldClass", () => {
  it("should classify the dry matter yield of a cut", () => {
    expect(classifyYieldClass(800)).toBe("VLG")
    expect(classifyYieldClass(1000)).toBe("VLG")
    expect(classifyYieldClass(1200)).toBe("LG")
    expect(classifyYieldClass(1500)).toBe("G")
    expect(classifyYieldClass(2000)).toBe("LM")
    expect(classifyYieldClass(2500)).toBe("M")
    expect(classifyYieldClass(3000)).toBe("M")
    expect(classifyYieldClass(3100)).toBe("HM")
  })
})

describe("selectCutAdviceForYield", () => {
  const cut = (
    number: NutrientAdviceCut["cut"],
    yieldclass: NutrientAdviceCut["yieldclass"],
    d_n_req: number,
  ): NutrientAdviceCut => ({ cut: number, yieldclass, d_n_req, d_p_req: 0, d_k_req: 0, d_s_req: 0 })
  const cuts = [
    cut(1, "G", 80),
    cut(1, "M", 100),
    cut(2, "G", 50),
    cut(2, "M", 60),
    cut(3, "M", 40),
  ]

  it("should pick the variant of each cut that matches its yield, in date order", () => {
    const result = selectCutAdviceForYield(cuts, [
      { date: new Date("2025-06-20"), dmYield: 1800 },
      { date: new Date("2025-05-10"), dmYield: 2800 },
    ])
    expect(result).toEqual([
      { ...cut(1, "M", 100), date: new Date("2025-05-10") },
      { ...cut(2, "G", 50), date: new Date("2025-06-20") },
    ])
  })

  it("should skip cuts without a yield or without a matching variant", () => {
    const result = selectCutAdviceForYield(cuts, [
      { date: new Date("2025-05-10"), dmYield: null },
      { date: new Date("2025-06-20"), dmYield: 3500 },
      { date: new Date("2025-08-01"), dmYield: 2600 },
    ])
    expect(result).toEqual([{ ...cut(3, "M", 40), date: new Date("2025-08-01") }])
  })

  it("should return nothing without harvests", () => {
    expect(selectCutAdviceForYield(cuts, [])).toEqual([])
  })
})
