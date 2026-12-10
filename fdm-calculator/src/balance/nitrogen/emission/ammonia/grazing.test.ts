import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "../../../shared/grazing/types"
import { getGrazingDefaults } from "../../../shared/grazing/constants"
import { calculateNitrogenEmissionViaAmmoniaByGrazing } from "./grazing"

function activity(l_id_grazing: string, tan: number): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field-a",
    l_grazing_start: new Date("2025-05-01T00:00:00+02:00"),
    group: "dairy_cow",
    defaultsYear: 2025,
    grassIntake: new Decimal(0),
    nExcreted: new Decimal(0),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(tan),
    volatileSolids: new Decimal(0),
  }
}

describe("calculateNitrogenEmissionViaAmmoniaByGrazing", () => {
  it("emits the national share of the TAN excreted", () => {
    const ef = getGrazingDefaults(2025).efNh3National
    const ammonia = calculateNitrogenEmissionViaAmmoniaByGrazing([
      activity("g1", 50),
      activity("g2", 25),
    ])
    expect(ammonia.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["g1", -50 * ef],
      ["g2", -25 * ef],
    ])
    expect(ammonia.total.toNumber()).toBeCloseTo(-75 * ef, 10)
  })

  it("has no emission without grazing", () => {
    expect(calculateNitrogenEmissionViaAmmoniaByGrazing([]).total.toNumber()).toBe(0)
  })
})
