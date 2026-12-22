import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "../../shared/grazing/types"
import { calculatePhosphateRemovalByGrazing } from "./grazing"

function activity(l_id_grazing: string, grassIntake: number): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "f1",
    l_id_category: "rvo_100",
    defaultsYear: 2025,
    grassIntake: new Decimal(grassIntake),
    nExcreted: new Decimal(0),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
  }
}

describe("calculatePhosphateRemovalByGrazing", () => {
  it("should remove the P2O5 in the grass eaten, at the content of fresh grass of the KringloopWijzer", () => {
    const removal = calculatePhosphateRemovalByGrazing([activity("g1", 2000), activity("g2", 500)])
    // kg DM/ha × 4.4 g P × 2.291 = 10.08 g P2O5/kg DM / 1000
    expect(removal.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["g1", expect.closeTo(-20.16, 2)],
      ["g2", expect.closeTo(-5.04, 2)],
    ])
    expect(removal.total.toNumber()).toBeCloseTo(-25.2, 2)
  })

  it("should have no removal without grazing", () => {
    expect(calculatePhosphateRemovalByGrazing([]).total.toNumber()).toBe(0)
  })
})
