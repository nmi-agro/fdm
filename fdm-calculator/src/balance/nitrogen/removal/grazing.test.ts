import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity, GrazingBalanceInfo } from "../../shared/grazing/types"
import type { CultivationDetail, FieldInput } from "../types"
import { calculateNitrogenRemovalByGrazing } from "./grazing"

function activity(l_id_grazing: string, grassIntake: number, defaultsYear = 2025): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field-a",
    l_grazing_start: new Date("2025-05-01T00:00:00+02:00"),
    group: "dairy_cow",
    defaultsYear,
    grassIntake: new Decimal(grassIntake),
    nExcreted: new Decimal(0),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
    volatileSolids: new Decimal(0),
  }
}

const cultivations = [
  { b_lu: "lu-a", b_lu_catalogue: "grass", b_lu_start: new Date("2020-01-01") },
] as FieldInput["cultivations"]

describe("calculateNitrogenRemovalByGrazing", () => {
  it("removes the N in the grass eaten", () => {
    const details = new Map([
      ["grass", { b_lu_croprotation: "grass", b_lu_n_harvestable: 30 } as CultivationDetail],
    ])
    const flags: GrazingBalanceInfo["flags"] = []
    const removal = calculateNitrogenRemovalByGrazing(
      [activity("g1", 2000)],
      cultivations,
      details,
      flags,
    )
    // 2000 kg DM/ha × 30 g N/kg DM / 1000
    expect(removal.total.toNumber()).toBe(-60)
    expect(removal.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([["g1", -60]])
    expect(flags).toEqual([])
  })

  it("removes nothing and flags the grazing once without an N content", () => {
    const details = new Map([
      ["grass", { b_lu_croprotation: "grass", b_lu_n_harvestable: null } as CultivationDetail],
    ])
    const flags: GrazingBalanceInfo["flags"] = []
    const removal = calculateNitrogenRemovalByGrazing(
      [activity("g1", 1000, 2025), activity("g1", 500, 2026)],
      cultivations,
      details,
      flags,
    )
    expect(removal.total.toNumber()).toBe(0)
    expect(flags).toEqual([{ l_id_grazing: "g1", b_id: "field-a", code: "n_content_missing" }])
  })
})
