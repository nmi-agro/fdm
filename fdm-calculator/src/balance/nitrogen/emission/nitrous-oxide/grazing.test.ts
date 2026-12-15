import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "../../../shared/grazing/types"
import { calculateNitrogenEmissionViaNitrousOxideByGrazing } from "./grazing"

function activity(l_id_grazing: string, nExcreted: number): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field-a",
    l_id_category: "rvo_100",
    defaultsYear: 2025,
    grassIntake: new Decimal(0),
    nExcreted: new Decimal(nExcreted),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
  }
}

describe("calculateNitrogenEmissionViaNitrousOxideByGrazing", () => {
  it("emits 2,5 % of the N excreted on mineral soils", () => {
    const n2o = calculateNitrogenEmissionViaNitrousOxideByGrazing([activity("g1", 100)], {
      b_soiltype_agr: "dekzand",
    })
    expect(n2o.total.toNumber()).toBe(-2.5)
    expect(n2o.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([["g1", -2.5]])
  })

  it("emits 6,0 % of the N excreted on peat", () => {
    const n2o = calculateNitrogenEmissionViaNitrousOxideByGrazing([activity("g1", 100)], {
      b_soiltype_agr: "veen",
    })
    expect(n2o.total.toNumber()).toBe(-6)
  })

  it("emits 6,0 % of the N excreted on peaty soil", () => {
    const n2o = calculateNitrogenEmissionViaNitrousOxideByGrazing([activity("g1", 100)], {
      b_soiltype_agr: "moerige_klei",
    })
    expect(n2o.total.toNumber()).toBe(-6)
  })

  it("has no emission without grazing", () => {
    const n2o = calculateNitrogenEmissionViaNitrousOxideByGrazing([], { b_soiltype_agr: "veen" })
    expect(n2o.total.isZero()).toBe(true)
    expect(n2o.grazings).toEqual([])
  })
})
