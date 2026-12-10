import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "../../shared/grazing/types"
import { calculatePhosphateSupplyByGrazing } from "./grazing"

function activity(l_id_grazing: string, p2o5Excreted: number): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "f1",
    l_grazing_start: new Date("2025-05-01T00:00:00+02:00"),
    group: "dairy_cow",
    defaultsYear: 2025,
    grassIntake: new Decimal(0),
    nExcreted: new Decimal(0),
    p2o5Excreted: new Decimal(p2o5Excreted),
    tan: new Decimal(0),
    volatileSolids: new Decimal(0),
  }
}

describe("calculatePhosphateSupplyByGrazing", () => {
  it("should supply the P2O5 excreted per grazing", () => {
    const supply = calculatePhosphateSupplyByGrazing([activity("g1", 4), activity("g2", 1.5)])
    expect(supply.total.toNumber()).toBe(5.5)
    expect(supply.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["g1", 4],
      ["g2", 1.5],
    ])
  })

  it("should give no supply without grazing", () => {
    expect(calculatePhosphateSupplyByGrazing([])).toEqual({ total: new Decimal(0), grazings: [] })
  })
})
