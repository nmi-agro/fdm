import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "../../shared/grazing/types"
import { calculateNitrogenRemovalByGrazing } from "./grazing"

function activity(l_id_grazing: string, grassIntake: number, defaultsYear = 2025): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field-a",
    l_id_category: "rvo_100",
    defaultsYear,
    grassIntake: new Decimal(grassIntake),
    nExcreted: new Decimal(0),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
  }
}

describe("calculateNitrogenRemovalByGrazing", () => {
  it("removes the N in the grass eaten, at the N content of fresh grass of the KringloopWijzer", () => {
    const removal = calculateNitrogenRemovalByGrazing([
      activity("g1", 1000, 2025),
      activity("g1", 500, 2026),
      activity("g2", 2000),
    ])
    // kg DM/ha × 213 / 6.25 g N/kg DM / 1000
    expect(removal.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["g1", expect.closeTo(-51.12, 6)],
      ["g2", expect.closeTo(-68.16, 6)],
    ])
    expect(removal.total.toNumber()).toBeCloseTo(-119.28, 6)
  })

  it("has no removal without grazing", () => {
    const removal = calculateNitrogenRemovalByGrazing([])
    expect(removal.total.toNumber()).toBe(0)
    expect(removal.grazings).toEqual([])
  })
})
