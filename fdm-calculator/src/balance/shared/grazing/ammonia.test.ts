import { describe, expect, it } from "vitest"
import {
  calculateAmmoniaCecCorrection,
  calculateAmmoniaFactorFromRation,
  getGrazingAmmoniaEmissionFactor,
} from "./ammonia"

const percent = (value: { toNumber(): number }) => value.toNumber() * 100

describe("calculateAmmoniaFactorFromRation (NEMA equation 10.9)", () => {
  it("is 4,0 % below 28 g N/kg DM", () => {
    expect(percent(calculateAmmoniaFactorFromRation(25))).toBeCloseTo(4.0, 2)
  })

  it("follows the power function from 28 g N/kg DM", () => {
    expect(percent(calculateAmmoniaFactorFromRation(28))).toBeCloseTo(3.97, 2)
    expect(percent(calculateAmmoniaFactorFromRation(30))).toBeCloseTo(5.12, 1)
    expect(percent(calculateAmmoniaFactorFromRation(35))).toBeCloseTo(9.0, 1)
  })
})

describe("calculateAmmoniaCecCorrection (NEMA equation 10.8)", () => {
  it("gives the NEMA factors for sand, clay and peat", () => {
    expect(calculateAmmoniaCecCorrection(70).toNumber()).toBeCloseTo(1.76, 2)
    expect(calculateAmmoniaCecCorrection(180).toNumber()).toBeCloseTo(1.36, 2)
    expect(calculateAmmoniaCecCorrection(300).toNumber()).toBeCloseTo(0.93, 2)
  })

  it("is 1 at the reference CEC and 2,01 at the lowest CEC of the soil analysis", () => {
    expect(calculateAmmoniaCecCorrection(280).toNumber()).toBeCloseTo(1, 6)
    expect(calculateAmmoniaCecCorrection(1).toNumber()).toBeCloseTo(2.01, 2)
  })
})

describe("getGrazingAmmoniaEmissionFactor", () => {
  it("replaces the national soil mix by the CEC of the field", () => {
    const factor = (a_cec_co: number) =>
      percent(getGrazingAmmoniaEmissionFactor({ year: 2025, a_cec_co }).factor)
    expect(factor(70)).toBeCloseTo(4.66, 1)
    expect(factor(180)).toBeCloseTo(3.6, 1)
    expect(factor(280)).toBeCloseTo(2.65, 2)
    expect(factor(300)).toBeCloseTo(2.46, 1)
  })

  it("returns the national factor within 3 % when averaged over NEMA's soil mix", () => {
    const factor = (a_cec_co: number) =>
      percent(getGrazingAmmoniaEmissionFactor({ year: 2025, a_cec_co }).factor)
    const mean = (0.47 * factor(70) + 0.39 * factor(180) + 0.15 * factor(300)) / 1.01
    expect(Math.abs(mean / 4.0 - 1)).toBeLessThan(0.03)
  })

  it("uses the national factor and flags the field when the CEC is missing", () => {
    const result = getGrazingAmmoniaEmissionFactor({ year: 2025, a_cec_co: null })
    expect(percent(result.factor)).toBeCloseTo(4.0, 6)
    expect(result.flag).toBe("cec_missing")
  })

  it("sets the emission to 0 and flags the field above the zero point of the correction", () => {
    const result = getGrazingAmmoniaEmissionFactor({ year: 2025, a_cec_co: 800 })
    expect(result.factor.toNumber()).toBe(0)
    expect(result.flag).toBe("cec_above_zero_point")
  })

  it("uses the farm's N content of the ration when it is known", () => {
    const national = getGrazingAmmoniaEmissionFactor({ year: 2025, a_cec_co: 280 }).factor
    const highRation = getGrazingAmmoniaEmissionFactor({
      year: 2025,
      a_cec_co: 280,
      n_ration_g_kg_dm: 35,
    }).factor
    expect(highRation.dividedBy(national).toNumber()).toBeCloseTo(9.0 / 4.0, 1)
  })
})
