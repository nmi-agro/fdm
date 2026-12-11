import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "../../shared/grazing/types"
import { calculateNitrogenSupplyByGrazing } from "./grazing"

function activity(l_id_grazing: string, l_id_category: string, nExcreted: number): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field-a",
    l_id_category,
    defaultsYear: 2025,
    grassIntake: new Decimal(0),
    nExcreted: new Decimal(nExcreted),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
  }
}

describe("calculateNitrogenSupplyByGrazing", () => {
  const grazingActivity = [activity("g-cows", "rvo_100", 100), activity("g-sheep", "rvo_550", 50)]

  it("supplies the N excreted", () => {
    const supply = calculateNitrogenSupplyByGrazing(grazingActivity)
    expect(supply.total.toNumber()).toBe(150)
    expect(supply.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["g-cows", 100],
      ["g-sheep", 50],
    ])
  })

  it("applies the N working coefficient of pasture manure with effective nitrogen", () => {
    const supply = calculateNitrogenSupplyByGrazing(grazingActivity, true)
    // 0,15 for every animal category
    expect(supply.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["g-cows", 15],
      ["g-sheep", 7.5],
    ])
    expect(supply.total.toNumber()).toBe(22.5)
  })

  it("has no supply without grazing", () => {
    const supply = calculateNitrogenSupplyByGrazing([])
    expect(supply.total.toNumber()).toBe(0)
    expect(supply.grazings).toEqual([])
  })
})
