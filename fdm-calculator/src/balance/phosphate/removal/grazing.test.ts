import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity, GrazingBalanceInfo } from "../../shared/grazing/types"
import type { PhosphateCultivationDetail, PhosphateFieldInput } from "../types"
import { calculatePhosphateRemovalByGrazing } from "./grazing"

function activity(l_id_grazing: string, grassIntake: number): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "f1",
    l_grazing_start: new Date("2025-05-01T00:00:00+02:00"),
    group: "dairy_cow",
    defaultsYear: 2025,
    grassIntake: new Decimal(grassIntake),
    nExcreted: new Decimal(0),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
    volatileSolids: new Decimal(0),
  }
}

const cultivations = [
  { b_lu: "lu1", b_lu_catalogue: "nl_265", b_lu_start: new Date("2020-01-01"), b_lu_end: null },
] as PhosphateFieldInput["cultivations"]

const details = (b_lu_p_harvestable: number | null) =>
  new Map([
    ["nl_265", { b_lu_catalogue: "nl_265", b_lu_croprotation: "grass", b_lu_p_harvestable }] as [
      string,
      PhosphateCultivationDetail,
    ],
  ])

describe("calculatePhosphateRemovalByGrazing", () => {
  it("should remove the P2O5 in the grass eaten", () => {
    const flags: GrazingBalanceInfo["flags"] = []
    const removal = calculatePhosphateRemovalByGrazing(
      [activity("g1", 2000)],
      cultivations,
      details(6),
      flags,
    )
    // 2000 kg DM/ha × 6 g P2O5/kg DM / 1000
    expect(removal.total.toNumber()).toBe(-12)
    expect(removal.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([["g1", -12]])
    expect(flags).toEqual([])
  })

  it("should remove nothing and flag the grazing without a P2O5 content", () => {
    const flags: GrazingBalanceInfo["flags"] = []
    const removal = calculatePhosphateRemovalByGrazing(
      [activity("g1", 2000)],
      cultivations,
      details(null),
      flags,
    )
    expect(removal.total.toNumber()).toBe(0)
    expect(flags).toEqual([{ l_id_grazing: "g1", b_id: "f1", code: "p_content_missing" }])
  })
})
