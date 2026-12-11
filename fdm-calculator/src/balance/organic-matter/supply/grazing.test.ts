import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "../../shared/grazing/types"
import { calculateOrganicMatterSupplyByGrazing } from "./grazing"

function activity(l_id_grazing: string, l_id_category: string, nExcreted: number): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field1",
    l_id_category,
    defaultsYear: 2025,
    grassIntake: new Decimal(0),
    nExcreted: new Decimal(nExcreted),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
  }
}

describe("calculateOrganicMatterSupplyByGrazing", () => {
  it("should give the EOM of pasture manure per grazing from the N excreted, as the KringloopWijzer", () => {
    const supply = calculateOrganicMatterSupplyByGrazing([
      activity("cows", "rvo_100", 10),
      activity("sheep", "rvo_550", 5),
    ])
    // 17,8 kg organic matter per kg N × HC 0,70 for every animal category
    expect(supply.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["cows", 124.6],
      ["sheep", 62.3],
    ])
    expect(supply.total.toNumber()).toBe(186.9)
  })

  it("should give no supply without grazing", () => {
    const supply = calculateOrganicMatterSupplyByGrazing([])
    expect(supply.total.toNumber()).toBe(0)
    expect(supply.grazings).toEqual([])
  })
})
