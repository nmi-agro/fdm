import { describe, expect, it } from "vitest"
import { compareByAnimalCategory } from "./animal-category-order"

describe("compareByAnimalCategory", () => {
  it("orders by RVO code, low to high, not as text", () => {
    const sorted = [
      { l_id_category: "rvo_550" },
      { l_id_category: "rvo_102" },
      { l_id_category: "rvo_100" },
      { l_id_category: "rvo_1000" },
    ].sort(compareByAnimalCategory)
    expect(sorted.map((c) => c.l_id_category)).toEqual([
      "rvo_100",
      "rvo_102",
      "rvo_550",
      "rvo_1000",
    ])
  })

  it("puts other or missing categories after the RVO ones", () => {
    const sorted = [
      { l_id_category: null },
      { l_id_category: "own_1" },
      { l_id_category: "rvo_101" },
    ].sort(compareByAnimalCategory)
    expect(sorted[0].l_id_category).toBe("rvo_101")
  })

  it("orders by name within a category", () => {
    const sorted = [
      { l_id_category: "rvo_100", name: "Koppel 10" },
      { l_id_category: "rvo_100", name: "Koppel 2" },
    ].sort(compareByAnimalCategory)
    expect(sorted.map((c) => c.name)).toEqual(["Koppel 2", "Koppel 10"])
  })
})
