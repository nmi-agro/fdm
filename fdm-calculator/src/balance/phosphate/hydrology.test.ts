import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import {
  DZ,
  LAYER_1,
  calculateDischargeShape,
  groundwaterDepthAtPercentile,
  scaleDischarge,
} from "./hydrology"

const d = (x: number) => new Decimal(x)
const sum = (values: Decimal[]) => values.reduce((a, v) => a.add(v), d(0)).toNumber()

describe("groundwaterDepthAtPercentile", () => {
  it("should equal the form of the duration line in months", () => {
    // Coefficients per month of duration D (Schoumans et al. 2013, Eq. 13)
    for (const months of [1, 3, 6, 9, 11]) {
      const b0 = 8.9 + 1.025 * months - 1.189 * months ** 2 + 0.08882 * months ** 3
      const b1 = 0.97 + 0.01333 * months - 0.01583 * months ** 2 + 0.00059 * months ** 3
      const b2 = -0.23 + 0.1228 * months
      const expected = b0 + b1 * 40 + b2 * 130
      const depth = groundwaterDepthAtPercentile(d((months / 12) * 100), d(40), d(130))
      expect(Math.abs(depth.toNumber() - expected)).toBeLessThan(0.5)
    }
  })

  it("should run from about GHG in the wettest part of the year to about GLG in the driest", () => {
    const wet = groundwaterDepthAtPercentile(d(5), d(40), d(130)).toNumber()
    const dry = groundwaterDepthAtPercentile(d(95), d(40), d(130)).toNumber()
    expect(wet).toBeLessThan(45)
    expect(dry).toBeGreaterThan(125)
  })
})

describe("calculateDischargeShape and scaleDischarge", () => {
  const discharge = (ghg: number, glg: number, psp: number) =>
    scaleDischarge(calculateDischargeShape({ b_gwl_ghg: d(ghg), b_gwl_glg: d(glg) }), d(psp))

  it.each([
    { ghg: 20, glg: 130, psp: 209.5 },
    { ghg: 40, glg: 120, psp: 430.5 },
    { ghg: 80, glg: 180, psp: 375.5 },
  ])("should discharge the whole precipitation surplus: GHG $ghg, GLG $glg", (c) => {
    expect(sum(discharge(c.ghg, c.glg, c.psp).flux)).toBeCloseTo(c.psp, 8)
  })

  it("should end 1 m below GLG, the ditches", () => {
    const { z_bottom, flux } = discharge(40, 122, 300)
    expect(z_bottom).toBe(225)
    expect(flux).toHaveLength(225 / DZ)
  })

  it("should put the wettest half month only in the topsoil (0–20 cm)", () => {
    // A surplus below the wettest half month (5 + 45 · e^(−0.6) = 29.7 mm at a GHG of 40 cm)
    const { flux } = discharge(40, 130, 20)
    const topsoil = LAYER_1 / DZ
    expect(sum(flux.slice(0, topsoil))).toBeCloseTo(20, 8)
    expect(sum(flux.slice(topsoil))).toBe(0)
  })

  it("should give no water to 20–45 cm when the groundwater stays below it (GHG 60 cm)", () => {
    // 0–20 cm only gets the wettest half month (5 + 45 · e^(−0.9) = 23.3 mm)
    const { flux } = discharge(60, 115, 300)
    expect(sum(flux.slice(0, LAYER_1 / DZ))).toBeCloseTo(23.3, 1)
    for (const v of flux.slice(LAYER_1 / DZ, 45 / DZ)) expect(v.toNumber()).toBe(0)
  })

  it("should count a negative precipitation surplus as no discharge", () => {
    expect(sum(discharge(40, 130, -50).flux)).toBe(0)
  })
})
