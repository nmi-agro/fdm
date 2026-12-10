import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "../../shared/grazing/types"
import { calculateNitrogenSupplyByGrazing } from "./grazing"

function activity(
  l_id_grazing: string,
  group: GrazingActivity["group"],
  nExcreted: number,
): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field-a",
    l_grazing_start: new Date("2025-05-01T00:00:00+02:00"),
    group,
    defaultsYear: 2025,
    grassIntake: new Decimal(0),
    nExcreted: new Decimal(nExcreted),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
    volatileSolids: new Decimal(0),
  }
}

describe("calculateNitrogenSupplyByGrazing", () => {
  const grazingActivity = [activity("g-cows", "dairy_cow", 100), activity("g-sheep", "sheep", 50)]

  it("supplies the N excreted", () => {
    const supply = calculateNitrogenSupplyByGrazing(grazingActivity)
    expect(supply.total.toNumber()).toBe(150)
    expect(supply.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["g-cows", 100],
      ["g-sheep", 50],
    ])
  })

  it("applies the N working coefficient of the animal group with effective nitrogen", () => {
    const supply = calculateNitrogenSupplyByGrazing(grazingActivity, true)
    // Cattle 0,6 and sheep 0,4
    expect(supply.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["g-cows", 60],
      ["g-sheep", 20],
    ])
    expect(supply.total.toNumber()).toBe(80)
  })

  it("has no supply without grazing", () => {
    const supply = calculateNitrogenSupplyByGrazing([])
    expect(supply.total.toNumber()).toBe(0)
    expect(supply.grazings).toEqual([])
  })
})
