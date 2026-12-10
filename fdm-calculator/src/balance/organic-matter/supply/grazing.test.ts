import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "../../shared/grazing/types"
import { calculateOrganicMatterSupplyByGrazing } from "./grazing"

function activity(
  l_id_grazing: string,
  group: GrazingActivity["group"],
  volatileSolids: number,
): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field1",
    l_grazing_start: new Date("2025-05-01T00:00:00+02:00"),
    group,
    defaultsYear: 2025,
    grassIntake: new Decimal(0),
    nExcreted: new Decimal(0),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
    volatileSolids: new Decimal(volatileSolids),
  }
}

describe("calculateOrganicMatterSupplyByGrazing", () => {
  it("should give the EOM of the volatile solids per grazing, with the coefficient of the group", () => {
    const supply = calculateOrganicMatterSupplyByGrazing([
      activity("cows", "dairy_cow", 1000),
      activity("sheep", "sheep", 100),
    ])
    // Cattle slurry 0,45 and sheep manure 0,7
    expect(supply.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["cows", 450],
      ["sheep", 70],
    ])
    expect(supply.total.toNumber()).toBe(520)
  })

  it("should give no supply without grazing", () => {
    const supply = calculateOrganicMatterSupplyByGrazing([])
    expect(supply.total.toNumber()).toBe(0)
    expect(supply.grazings).toEqual([])
  })
})
