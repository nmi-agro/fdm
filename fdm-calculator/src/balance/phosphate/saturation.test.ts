import { describe, expect, it } from "vitest"
import {
  calculateLangmuirAffinity,
  calculatePhosphateSaturation,
  calculatePhosphateSaturationThreshold,
  P_CACL2_EXTRACT_RATIO,
} from "./saturation"

describe("calculatePhosphateSaturation sources", () => {
  it("should report the source of P-AL separately from the source of the PSD", () => {
    const result = calculatePhosphateSaturation([
      {
        a_p_al: 37,
        a_source: "nl-rva-l122",
        b_sampling_date: new Date("2025-03-01"),
        b_soiltype_agr: "dekzand",
      },
      {
        a_p_ox: 12,
        a_fe_ox: 29,
        a_al_ox: 36,
        a_source: "nl-other-nmi",
        b_sampling_date: new Date("2024-01-01"),
      },
    ])
    expect(result.analysis_sources).toEqual(["nl-other-nmi"])
    expect(result.a_p_al_source).toBe("nl-rva-l122")
  })
})

describe("calculatePhosphateSaturation", () => {
  it("should calculate the PSD from the oxalate data with alpha_max 0.5 and no range", () => {
    const result = calculatePhosphateSaturation([
      {
        a_source: "nl-other-nmi",
        b_sampling_date: new Date("2025-03-01"),
        a_p_ox: 12,
        a_fe_ox: 29,
        a_al_ox: 36,
        b_soiltype_agr: "dekzand",
      },
    ])
    expect(result.source).toBe("oxalate")
    expect(result.analysis_sources).toEqual(["nl-other-nmi"])
    expect(result.alpha_max).toBe(0.5)
    expect(result.psc).toBeCloseTo(32.5)
    expect(result.psd?.value).toBeCloseTo((12 / 32.5) * 100)
    expect(result.psd?.min).toBe(result.psd?.value)
    expect(result.psd?.max).toBe(result.psd?.value)
    expect(result.warnings).toEqual([])
  })

  it("should prefer the most recent analysis with the complete oxalate triplet", () => {
    const result = calculatePhosphateSaturation([
      { b_sampling_date: new Date("2020-01-01"), a_p_ox: 5, a_fe_ox: 50, a_al_ox: 50 },
      { b_sampling_date: new Date("2024-01-01"), a_p_ox: 10, a_fe_ox: 50, a_al_ox: 50 },
      { b_sampling_date: new Date("2025-01-01"), a_p_ox: 99 },
    ])
    expect(result.a_p_ox).toBe(10)
  })

  it("should not take the topsoil P status from a more recent 20–50 cm sample", () => {
    const soilAnalyses = [
      {
        b_sampling_date: new Date("2022-01-01"),
        a_depth_upper: 0,
        a_depth_lower: 25,
        a_p_ox: 10,
        a_fe_ox: 50,
        a_al_ox: 50,
        a_p_cc: 2,
      },
      {
        b_sampling_date: new Date("2024-01-01"),
        a_depth_upper: 20,
        a_depth_lower: 50,
        a_p_ox: 4,
        a_fe_ox: 40,
        a_al_ox: 40,
        a_p_cc: 0.5,
      },
    ]
    const saturation = calculatePhosphateSaturation(soilAnalyses)
    expect(saturation.a_p_ox).toBe(10)
    const threshold = calculatePhosphateSaturationThreshold(saturation, soilAnalyses, 40)
    // K_L from the P-CaCl2 of the topsoil (2), not that of the 20–50 cm sample
    expect(threshold.k_l).toBeCloseTo(
      calculateLangmuirAffinity(20, (2 * P_CACL2_EXTRACT_RATIO) / 31, 0.5, 0.167),
      8,
    )
  })

  it("should use a_p_sg when the oxalate triplet is incomplete", () => {
    const result = calculatePhosphateSaturation([
      { a_p_sg: 30, a_fe_ox: 40, a_al_ox: 40, b_soiltype_agr: "rivierklei" },
    ])
    expect(result.source).toBe("a_p_sg")
    expect(result.psd?.value).toBe(30)
    expect(result.a_p_ox).toBeCloseTo(0.3 * 40)
  })

  it("should keep a delivered PSD without Fe-ox and Al-ox, but without a PSC", () => {
    const result = calculatePhosphateSaturation([{ a_p_sg: 30, b_soiltype_agr: "dekzand" }])
    expect(result.source).toBe("a_p_sg")
    expect(result.psd?.value).toBe(30)
    expect(result.psc).toBeNull()
    expect(result.a_p_ox).toBeNull()
    expect(result.warnings.join(" ")).toMatch(/Geen Fe-ox en Al-ox beschikbaar/)
  })

  it("should not use soil-type defaults for Fe-ox and Al-ox", () => {
    const result = calculatePhosphateSaturation([{ a_p_al: 40, b_soiltype_agr: "dekzand" }])
    expect(result.source).toBe("missing")
    expect(result.psc).toBeNull()
    expect(result.psd).toBeNull()
    expect(result.a_p_al).toBe(40)
  })

  it("should calculate the PSD on calcareous sand but add a warning", () => {
    const result = calculatePhosphateSaturation([
      { a_p_ox: 5, a_fe_ox: 10, a_al_ox: 10, b_soiltype_agr: "duinzand" },
    ])
    expect(result.source).toBe("oxalate")
    expect(result.psd_valid).toBe(false)
    expect(result.warnings.length).toBe(1)
  })

  it("should not divide by zero when Fe-ox and Al-ox are 0", () => {
    const result = calculatePhosphateSaturation([{ a_p_ox: 5, a_fe_ox: 0, a_al_ox: 0 }])
    expect(result.source).toBe("missing")
    expect(result.psd).toBeNull()
    expect(result.warnings.join(" ")).toMatch(/Fe-ox \+ Al-ox is nul/)
  })

  it("should still use a delivered PSD when the oxalate triplet is unusable", () => {
    const result = calculatePhosphateSaturation([{ a_p_ox: 5, a_fe_ox: 0, a_al_ox: 0, a_p_sg: 20 }])
    expect(result.source).toBe("a_p_sg")
    expect(result.psd?.value).toBe(20)
    expect(result.psc).toBeNull()
  })

  it("should report a missing PSD without data", () => {
    const result = calculatePhosphateSaturation([{ b_soiltype_agr: "zeeklei" }])
    expect(result.source).toBe("missing")
    expect(result.psd).toBeNull()
  })
})

describe("calculatePhosphateSaturationThreshold", () => {
  const soil = [
    {
      a_p_ox: 12,
      a_fe_ox: 29,
      a_al_ox: 36,
      a_p_cc: 3,
      b_gwl_class: "IIIa" as const,
      b_soiltype_agr: "dekzand" as const,
    },
  ]

  it("should calculate the environmental threshold of van Doorn (Eq. 5.5) for a wet sandy field", () => {
    const saturation = calculatePhosphateSaturation(soil)
    const threshold = calculatePhosphateSaturationThreshold(saturation, soil)
    expect(threshold.source).toBe("field")
    // Gt IIIa: GHG 0–25 cm, middle 12.5 cm
    expect(threshold.ghg).toBe(12.5)
    expect(threshold.c_p_env).toBeCloseTo(0.1)
    // PSD about 37%, P-CaCl2 3 mg/kg: KL about 20 m³/mol, threshold about 17%
    expect(threshold.psd_env).toBeGreaterThan(15)
    expect(threshold.psd_env).toBeLessThan(19)
    expect(threshold.value).toBe(threshold.psd_env)
  })

  it("should give a higher threshold with a deeper groundwater level", () => {
    const dry = [{ ...soil[0], b_gwl_class: "VII" as const }]
    const saturation = calculatePhosphateSaturation(dry)
    const threshold = calculatePhosphateSaturationThreshold(saturation, dry)
    expect(threshold.c_p_env).toBeCloseTo(0.3)
    expect(threshold.psd_env).toBeGreaterThan(30)
  })

  it("should interpolate the critical concentration between 25 and 100 cm", () => {
    const medium = [{ ...soil[0], b_gwl_class: "VI" as const }]
    const saturation = calculatePhosphateSaturation(medium)
    const threshold = calculatePhosphateSaturationThreshold(saturation, medium)
    expect(threshold.ghg).toBe(60)
    expect(threshold.c_p_env).toBeCloseTo(0.1 + (0.2 * 35) / 75)
  })

  it("should use the GHG of the field before the groundwater class", () => {
    const saturation = calculatePhosphateSaturation(soil)
    // Gt IIIa would give 12.5 cm; the NMI estimate of the field gives 60 cm
    const threshold = calculatePhosphateSaturationThreshold(saturation, soil, 60)
    expect(threshold.ghg).toBe(60)
    expect(threshold.c_p_env).toBeCloseTo(0.1 + (0.2 * 35) / 75)
    expect(threshold.warnings).toEqual([])
  })

  it("should give a higher threshold when the field GHG is deeper than the Gt value", () => {
    // Gt VI: 60 cm from the table; the estimate of the location: 75 cm
    const gtVI = [{ ...soil[0], b_gwl_class: "VI" as const }]
    const saturation = calculatePhosphateSaturation(gtVI)
    const fromClass = calculatePhosphateSaturationThreshold(saturation, gtVI)
    const fromField = calculatePhosphateSaturationThreshold(saturation, gtVI, 75)
    expect(fromClass.psd_env).toBeCloseTo(27.39, 2)
    expect(fromField.psd_env).toBeCloseTo(31.28, 2)
    expect(fromField.psd_env).toBeGreaterThan(fromClass.psd_env ?? 0)
  })

  it("should use the strictest critical concentration without GHG and groundwater class", () => {
    const unknown = [{ ...soil[0], b_gwl_class: undefined }]
    const saturation = calculatePhosphateSaturation(unknown)
    const threshold = calculatePhosphateSaturationThreshold(saturation, unknown)
    expect(threshold.ghg).toBeNull()
    expect(threshold.c_p_env).toBeCloseTo(0.1)
    expect(threshold.warnings.join(" ")).toMatch(/Grondwaterstand en grondwatertrap onbekend/)
  })

  it("should fall back to 25% without P-CaCl2", () => {
    const noCc = [{ ...soil[0], a_p_cc: undefined }]
    const saturation = calculatePhosphateSaturation(noCc)
    const threshold = calculatePhosphateSaturationThreshold(saturation, noCc)
    expect(threshold.source).toBe("default_25")
    expect(threshold.value).toBe(25)
  })
})

describe("calculateLangmuirAffinity", () => {
  it("gives the affinity of van Doorn et al. (2025, Eq. 6)", () => {
    // PSD 37 %, P-CaCl2 3 mg / kg in the 1:10 extract: C = 0.3 / 31 mol / m³
    const c_p = (3 * P_CACL2_EXTRACT_RATIO) / 31
    expect(calculateLangmuirAffinity(37, c_p, 0.5, 0.167)).toBeCloseTo(
      (0.167 * 37) / (c_p * 0.5 * 63),
      10,
    )
  })

  it("is inversely proportional to the concentration", () => {
    const a = calculateLangmuirAffinity(30, 0.01, 0.5, 0.167)
    const b = calculateLangmuirAffinity(30, 0.026, 0.5, 0.167)
    expect(a / b).toBeCloseTo(2.6, 10)
  })
})
