import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import { calculateLangmuirAffinity } from "./saturation"
import {
  P_CACL2_TO_SOIL_SOLUTION,
  calculateTotalDissolvedP,
  concentrationAt,
  concentrationFromOxalate,
  sorbedAt,
} from "./sorption"

// Topsoil of a sandy field: P-ox 16.58, Fe-ox + Al-ox 76.2 mmol / kg, P-CaCl2 1.65 mg P / kg
const alpha = new Decimal(0.5)
const beta = new Decimal(0.167)
const fe_al = new Decimal(76.2)
const a_p_ox = new Decimal(16.58)
const psd = a_p_ox.dividedBy(alpha.times(fe_al)).times(100)
const c = P_CACL2_TO_SOIL_SOLUTION.times(1.65)
const k_l = new Decimal(calculateLangmuirAffinity(psd.toNumber(), c.toNumber(), 0.5, 0.167))

describe("sorbedAt and concentrationAt", () => {
  it("should return the concentration it started from", () => {
    const qm = beta.times(fe_al)
    const q = sorbedAt(qm, k_l, c)
    expect(concentrationAt(q, qm, k_l).toNumber()).toBeCloseTo(c.toNumber(), 10)
  })

  it("should give a finite concentration at the sorption maximum", () => {
    const qm = beta.times(fe_al)
    expect(concentrationAt(qm, qm, k_l).isFinite()).toBe(true)
  })
})

describe("concentrationFromOxalate", () => {
  it("should return the topsoil DRP of 0.26 × P-CaCl2 from the topsoil oxalate data", () => {
    // 0.26 × 1.65 = 0.429 mg P / L
    expect(c.toNumber()).toBeCloseTo(0.429, 10)
    expect(concentrationFromOxalate(a_p_ox, fe_al, k_l, alpha, beta).toNumber()).toBeCloseTo(
      0.429,
      10,
    )
  })

  it("should give a K_L of 0.1 / 0.26 times the K_L on the 1:10 extract basis", () => {
    const k_l_extract = calculateLangmuirAffinity(psd.toNumber(), 1.65 * 0.1, 0.5, 0.167)
    expect(k_l.toNumber()).toBeCloseTo((k_l_extract * 0.1) / 0.26, 10)
  })
})

describe("calculateTotalDissolvedP", () => {
  it("should be 0.1 mg P / L at an ortho-P of 0", () => {
    expect(calculateTotalDissolvedP(new Decimal(0)).toNumber()).toBeCloseTo(0.1, 10)
  })

  it("should be 1.1 × ortho-P plus the organic part", () => {
    // 1.1 × 1.15 + 0.1 × e^(−1.15) = 1.265 + 0.0317 (Schoumans et al. 2013, Eq. 8)
    expect(calculateTotalDissolvedP(new Decimal(1.15)).toNumber()).toBeCloseTo(1.2967, 4)
  })
})
