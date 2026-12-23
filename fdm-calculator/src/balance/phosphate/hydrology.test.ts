import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import { DZ, calculateDischargeProfile, groundwaterDepthAtPercentile } from "./hydrology"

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

describe("calculateDischargeProfile", () => {
  it.each([
    { ghg: 20, glg: 130, drain: null, psp: 209.5 },
    { ghg: 40, glg: 120, drain: 100, psp: 430.5 },
    { ghg: 80, glg: 180, drain: null, psp: 375.5 },
  ])("should discharge the whole precipitation surplus: GHG $ghg, GLG $glg, drains $drain", (c) => {
    const { flux } = calculateDischargeProfile({
      b_gwl_ghg: d(c.ghg),
      b_gwl_glg: d(c.glg),
      b_drain_depth: c.drain === null ? null : d(c.drain),
      d_psp: d(c.psp),
    })
    expect(sum(flux)).toBeCloseTo(c.psp, 8)
  })

  it("should end 1 m below the deepest drainage base", () => {
    const ditch = calculateDischargeProfile({
      b_gwl_ghg: d(40),
      b_gwl_glg: d(122),
      b_drain_depth: null,
      d_psp: d(300),
    })
    expect(ditch.z_bottom).toBe(225)
    expect(ditch.flux).toHaveLength(225 / DZ)
    const drains = calculateDischargeProfile({
      b_gwl_ghg: d(40),
      b_gwl_glg: d(122),
      b_drain_depth: d(140),
      d_psp: d(300),
    })
    expect(drains.z_bottom).toBe(240)
  })

  it("should take a drain level above GHG as the shallow system", () => {
    // A raised outlet at 20 cm under a GHG of 40 cm: GHG is the deep base, so the profile ends 1 m
    // below GHG, and the water still sums to the surplus
    const raised = calculateDischargeProfile({
      b_gwl_ghg: d(40),
      b_gwl_glg: d(122),
      b_drain_depth: d(20),
      d_psp: d(300),
    })
    expect(raised.z_bottom).toBe(140)
    expect(sum(raised.flux)).toBeCloseTo(300, 8)
  })

  it("should take the drains, not the ditches at GLG, as the deep drainage base", () => {
    // Drains at 80 cm on a field with a GLG of 122 cm: the profile ends 1 m below the drains
    const drains = calculateDischargeProfile({
      b_gwl_ghg: d(40),
      b_gwl_glg: d(122),
      b_drain_depth: d(80),
      d_psp: d(300),
    })
    expect(drains.z_bottom).toBe(180)
    expect(sum(drains.flux)).toBeCloseTo(300, 8)
  })

  it("should put the wettest half month only above GHG", () => {
    // A surplus below the wettest half month (5 + 45 · e^(−0.6) = 29.7 mm at a GHG of 40 cm)
    const { flux } = calculateDischargeProfile({
      b_gwl_ghg: d(40),
      b_gwl_glg: d(130),
      b_drain_depth: null,
      d_psp: d(20),
    })
    const aboveGhg = 40 / DZ
    expect(sum(flux.slice(0, aboveGhg))).toBeCloseTo(20, 8)
    expect(sum(flux.slice(aboveGhg))).toBe(0)
  })

  it("should count a negative precipitation surplus as no discharge", () => {
    const { flux } = calculateDischargeProfile({
      b_gwl_ghg: d(40),
      b_gwl_glg: d(130),
      b_drain_depth: null,
      d_psp: d(-50),
    })
    expect(sum(flux)).toBe(0)
  })
})
