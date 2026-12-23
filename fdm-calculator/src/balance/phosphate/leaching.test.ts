import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { PhosphateLeachingInput, PhosphateSaturation, PhosphateSoilAnalysis } from "./types"
import {
  buildPhosphateLeachingInput,
  calculatePhosphateLeaching,
  calculatePhosphateLeachingProfile,
  preparePhosphateLeaching,
} from "./leaching"
import { P_TO_P2O5 } from "./projection"
import { concentrationFromOxalate } from "./sorption"

type Soil = PhosphateLeachingInput["b_soiltype_agr"]

/** PLEASE inputs of a field from its topsoil oxalate data (α_max 0.5) and P-CaCl2. */
const fieldInput = (f: {
  fe: number
  al: number
  p_ox: number
  p_cc: number
  soil: Soil
  ghg: number
  glg: number
  drain?: number | null
  psp: number
  layer_2?: PhosphateLeachingInput["layer_2"]
}): PhosphateLeachingInput => {
  const psc = 0.5 * (f.fe + f.al)
  return {
    a_p_cc: f.p_cc,
    psd: (f.p_ox / psc) * 100,
    psc,
    layer_2: f.layer_2 ?? null,
    b_soiltype_agr: f.soil,
    b_gwl_ghg: f.ghg,
    b_gwl_glg: f.glg,
    b_drain_depth: f.drain ?? null,
    d_psp: f.psp,
    sources: {
      a_p_cc: "measured",
      saturation: "measured",
      layer_2: "default",
      groundwater: "nmi-estimate",
      drainage: "default",
    },
  }
}
const leach = (input: PhosphateLeachingInput) => calculatePhosphateLeaching({ input, warnings: [] })

// Sandy grassland with shallow groundwater: P-ox 16.58, Fe-ox 10.2, Al-ox 66.0 mmol / kg
const sandyGrass = {
  fe: 10.2,
  al: 66.0,
  p_ox: 16.58,
  p_cc: 1.65,
  soil: "dekzand" as Soil,
  ghg: 20,
  glg: 130,
}

describe("calculatePhosphateLeaching", () => {
  it("should give 0.43 kg P / ha on sandy grassland with shallow groundwater", () => {
    const result = leach(fieldInput({ ...sandyGrass, psp: 209.5 }))
    expect(result.total_p.toNumber()).toBeCloseTo(0.43, 2)
    expect(result.routes.layer_1.toNumber()).toBeCloseTo(0.21, 2)
    expect(result.routes.layer_2.toNumber()).toBeCloseTo(0.02, 2)
    expect(result.routes.deeper.toNumber()).toBeCloseTo(0.2, 2)
    expect(result.k_l.toNumber()).toBeCloseTo(18.59, 2)
    expect(result.concentration_ortho_p_topsoil.toNumber()).toBeCloseTo(0.429, 3)
    expect(result.water_discharge.toNumber()).toBeCloseTo(209.5, 8)
  })

  it.each([
    {
      name: "the same field with a precipitation surplus of 353 mm",
      f: { ...sandyGrass, psp: 353 },
      total_p: 0.62,
    },
    {
      name: "sand with a low sorption capacity (van Doorn et al. 2026, field 1)",
      f: {
        fe: 10,
        al: 22,
        p_ox: 189 / 31,
        p_cc: 3.2,
        soil: "dekzand" as Soil,
        ghg: 18,
        glg: 140,
        psp: 209.5,
      },
      total_p: 0.63,
    },
    {
      name: "clay with drains at 100 cm",
      f: {
        fe: 100,
        al: 50,
        p_ox: 30,
        p_cc: 2,
        soil: "zeeklei" as Soil,
        ghg: 40,
        glg: 120,
        drain: 100,
        psp: 430.5,
      },
      total_p: 0.65,
    },
    {
      name: "dry sand (Gt VII)",
      f: {
        fe: 20,
        al: 60,
        p_ox: 12,
        p_cc: 1.5,
        soil: "dekzand" as Soil,
        ghg: 80,
        glg: 180,
        psp: 375.5,
      },
      total_p: 0.51,
    },
    {
      name: "peat grassland",
      f: {
        fe: 150,
        al: 50,
        p_ox: 35,
        p_cc: 2.5,
        soil: "veen" as Soil,
        ghg: 20,
        glg: 70,
        psp: 209.5,
      },
      total_p: 0.53,
    },
  ])("should give $total_p kg P / ha for $name", ({ f, total_p }) => {
    expect(leach(fieldInput(f)).total_p.toNumber()).toBeCloseTo(total_p, 2)
  })

  it("should give the leaching as P2O5, negative", () => {
    const result = leach(fieldInput({ ...sandyGrass, psp: 209.5 }))
    expect(result.total.toNumber()).toBeCloseTo(-result.total_p.toNumber() * P_TO_P2O5, 10)
  })

  it("should weigh the concentrations by the water flux", () => {
    const result = leach(fieldInput({ ...sandyGrass, psp: 209.5 }))
    expect(result.concentration_total_p.toNumber()).toBeCloseTo(
      (result.total_p.toNumber() * 100) / 209.5,
      10,
    )
    expect(result.ortho_p.lt(result.total_p)).toBe(true)
  })

  it("should rise with a measured 20–50 cm layer richer than the default ratio", () => {
    const base = leach(fieldInput({ ...sandyGrass, psp: 209.5 }))
    const rich = leach(
      fieldInput({ ...sandyGrass, psp: 209.5, layer_2: { a_p_ox: 8, a_fe_ox: 10, a_al_ox: 50 } }),
    )
    expect(rich.routes.layer_2.gt(base.routes.layer_2)).toBe(true)
    expect(rich.total_p.isFinite()).toBe(true)
  })

  it("should not exceed the concentration of a 20–50 cm layer more saturated than the topsoil", () => {
    // Topsoil PSD 43.5 %, layer 2 PSD 80 %: the profile rises from the topsoil concentration to
    // that of the layer and stops there, instead of overshooting to the sorption maximum
    const layer_2 = { a_p_ox: 0.8 * 0.5 * 76.2, a_fe_ox: 10.2, a_al_ox: 66 }
    const input = fieldInput({ ...sandyGrass, psp: 209.5, layer_2 })
    const result = leach(input)
    expect(result.total_p.toNumber()).toBeCloseTo(1.25, 2)
    const ownConcentration = concentrationFromOxalate(
      new Decimal(layer_2.a_p_ox),
      new Decimal(76.2),
      result.k_l,
      new Decimal(0.5),
      new Decimal(0.167),
    ).toNumber()
    const layer2 = calculatePhosphateLeachingProfile(input).filter(
      (r) => r.depth > 20 && r.depth < 50,
    )
    for (const r of layer2) {
      expect(r.concentration_ortho_p).toBeLessThanOrEqual(ownConcentration * (1 + 1e-9))
    }
    expect(layer2.at(-1)?.concentration_ortho_p).toBeCloseTo(ownConcentration, 6)
  })

  it("should change the load little with the level of the drains (PLEASE)", () => {
    const clay = {
      fe: 100,
      al: 50,
      p_ox: 30,
      p_cc: 2,
      soil: "zeeklei" as Soil,
      ghg: 40,
      glg: 120,
      psp: 430.5,
    }
    const deep = leach(fieldInput({ ...clay, drain: 100 }))
    const shallow = leach(fieldInput({ ...clay, drain: 60 }))
    // Shallower drains, as the deep drainage base, move water from below 50 cm to 20–50 cm. The
    // total barely changes: below the topsoil the total dissolved P is close to the 0.1 mg P / L of
    // the organic part at every depth
    expect(shallow.routes.layer_2.gt(deep.routes.layer_2)).toBe(true)
    expect(shallow.routes.deeper.lt(deep.routes.deeper)).toBe(true)
    expect(Math.abs(shallow.total_p.sub(deep.total_p).toNumber())).toBeLessThan(0.01)
  })

  it("should give no leaching without a precipitation surplus", () => {
    const result = leach(fieldInput({ ...sandyGrass, psp: 0 }))
    expect(result.total_p.toNumber()).toBe(0)
    expect(result.warnings).toEqual(["Geen waterafvoer: het neerslagoverschot is nul."])
  })

  it("should return no leaching without inputs, with the warning", () => {
    const result = calculatePhosphateLeaching({ input: null, warnings: ["x"] })
    expect(result.total.toNumber()).toBe(0)
    expect(result.inputs).toBeNull()
    expect(result.warnings).toEqual(["x"])
  })
})

describe("calculatePhosphateLeachingProfile", () => {
  const profile = calculatePhosphateLeachingProfile(fieldInput({ ...sandyGrass, psp: 209.5 }))

  it("should sum to the leaching of the field", () => {
    const total = profile.reduce((a, r) => a + r.load, 0)
    expect(total).toBeCloseTo(
      leach(fieldInput({ ...sandyGrass, psp: 209.5 })).total_p.toNumber(),
      10,
    )
  })

  it("should keep the topsoil concentration in 0–20 cm and decline over 20–50 cm", () => {
    const topsoil = profile.filter((r) => r.depth < 20)
    for (const r of topsoil) expect(r.concentration_ortho_p).toBeCloseTo(0.429, 3)
    const layer2 = profile.filter((r) => r.depth > 20 && r.depth < 50)
    expect(layer2[0].concentration_ortho_p).toBeLessThan(0.429)
    for (let i = 1; i < layer2.length; i++) {
      expect(layer2[i].concentration_ortho_p).toBeLessThan(layer2[i - 1].concentration_ortho_p)
    }
  })

  it("should move from the bottom of layer 2 towards the background below 50 cm", () => {
    // With the default ratio of 0.28 the bottom of layer 2 (≈ 0.011 mg P / L) lies below the
    // background of 0.05 mg P / L, so the concentration rises again with depth
    const deeper = profile.filter((r) => r.depth > 50)
    for (let i = 1; i < deeper.length; i++) {
      expect(deeper[i].concentration_ortho_p).toBeGreaterThan(deeper[i - 1].concentration_ortho_p)
    }
  })

  it("should end near the background concentration of 0.05 mg P / L", () => {
    expect(profile.at(-1)?.concentration_ortho_p).toBeCloseTo(0.05, 2)
  })
})

describe("buildPhosphateLeachingInput", () => {
  const saturation = (over: Partial<PhosphateSaturation> = {}) =>
    ({
      psd: { value: 43.5, min: 43.5, max: 43.5 },
      psc: 38.1,
      alpha_max: 0.5,
      b_soiltype_agr: "dekzand",
      analysis_sources: ["nl-lab"],
      ...over,
    }) as PhosphateSaturation
  const topsoil: Partial<PhosphateSoilAnalysis> = {
    a_p_cc: 1.65,
    a_source: "nl-lab",
    a_depth_upper: 0,
    b_sampling_date: new Date("2024-03-01"),
  }
  const groundwater = { b_gwl_ghg: 20, b_gwl_glg: 130, a_source: "nl-other-nmi" }
  const noDrainage = { b_drain_depth: null, b_drain_type: null }
  const build = (over: Partial<Parameters<typeof buildPhosphateLeachingInput>[0]> = {}) =>
    buildPhosphateLeachingInput({
      saturation: saturation(),
      soilAnalyses: [topsoil],
      groundwater,
      d_psp: new Decimal(209.5),
      drainage: noDrainage,
      ...over,
    })

  it("should collect the topsoil, groundwater and precipitation surplus", () => {
    const { input, warnings } = build()
    expect(input).toMatchObject({
      a_p_cc: 1.65,
      psd: 43.5,
      psc: 38.1,
      layer_2: null,
      b_gwl_ghg: 20,
      b_gwl_glg: 130,
      b_drain_depth: null,
      d_psp: 209.5,
      sources: {
        a_p_cc: "measured",
        saturation: "measured",
        layer_2: "default",
        drainage: "default",
      },
    })
    expect(warnings).toEqual([])
  })

  it("should use a 20–50 cm analysis as layer 2", () => {
    const layer2 = {
      a_p_ox: 4.25,
      a_fe_ox: 12,
      a_al_ox: 50,
      a_depth_upper: 20,
      a_depth_lower: 50,
      a_source: "nl-lab",
    }
    const { input, warnings } = build({ soilAnalyses: [topsoil, layer2] })
    expect(input?.layer_2).toEqual({ a_p_ox: 4.25, a_fe_ox: 12, a_al_ox: 50 })
    expect(input?.sources.layer_2).toBe("measured")
    expect(warnings).toEqual([])
    const layer25 = { ...layer2, a_depth_upper: 25 }
    expect(build({ soilAnalyses: [topsoil, layer25] }).input?.layer_2).not.toBeNull()
  })

  it("should not use a sample outside 20–50 cm as layer 2", () => {
    const base = { a_p_ox: 4, a_fe_ox: 12, a_al_ox: 50 }
    for (const depth of [
      { a_depth_upper: 10, a_depth_lower: 50 }, // starts in the topsoil
      { a_depth_upper: 20, a_depth_lower: 100 }, // reaches below 50 cm
      { a_depth_upper: 20 }, // no lower depth
    ]) {
      expect(build({ soilAnalyses: [topsoil, { ...base, ...depth }] }).input?.layer_2).toBeNull()
    }
  })

  it("should record an estimated 20–50 cm analysis as such", () => {
    const estimate = {
      a_p_ox: 4.25,
      a_fe_ox: 12,
      a_al_ox: 50,
      a_depth_upper: 20,
      a_depth_lower: 50,
      a_source: "nl-other-nmi",
    }
    const { input } = build({ soilAnalyses: [topsoil, estimate] })
    expect(input?.layer_2).not.toBeNull()
    expect(input?.sources.layer_2).toBe("nmi-estimate")
  })

  it("should not use a 20–50 cm analysis with a saturation of 100% or more", () => {
    const saturated = {
      a_p_ox: 39,
      a_fe_ox: 20,
      a_al_ox: 20,
      a_depth_upper: 20,
      a_depth_lower: 50,
    }
    const { input, warnings } = build({ soilAnalyses: [topsoil, saturated] })
    expect(input?.layer_2).toBeNull()
    expect(warnings[0]).toContain("geen fosfaatverzadiging tussen 0 en 100%")
  })

  it("should take the drain level and warn about drains without a level", () => {
    expect(
      build({ drainage: { b_drain_depth: new Decimal(90), b_drain_type: "conventional" } }).input
        ?.b_drain_depth,
    ).toBe(90)
    const { input, warnings } = build({
      drainage: { b_drain_depth: null, b_drain_type: "conventional" },
    })
    expect(input?.b_drain_depth).toBeNull()
    expect(warnings).toContain(
      "Drainage zonder diepte of peil; voor de uitspoeling is de sloot op GLG als drainagebasis aangenomen.",
    )
  })

  it("should record estimated soil data in the sources, without a warning", () => {
    const { input, warnings } = build({
      saturation: saturation({ b_soiltype_agr: "veen", analysis_sources: ["nl-other-nmi"] }),
      soilAnalyses: [{ ...topsoil, a_source: "nl-other-nmi" }],
      drainage: { b_drain_depth: new Decimal(60), b_drain_type: "mole" },
    })
    expect(input?.sources).toMatchObject({
      a_p_cc: "nmi-estimate",
      saturation: "nmi-estimate",
      drainage: "drainage",
    })
    expect(warnings).toEqual([])
  })

  it.each([
    { name: "without P-CaCl2", over: { soilAnalyses: [{ ...topsoil, a_p_cc: null }] } },
    { name: "without a PSD", over: { saturation: saturation({ psd: null }) } },
    { name: "without a PSC", over: { saturation: saturation({ psc: null }) } },
  ])("should not calculate the leaching $name", ({ over }) => {
    const { input, warnings } = build(over as never)
    expect(input).toBeNull()
    expect(warnings).toEqual([
      "Uitspoeling niet berekend: P-CaCl2 of fosfaatverzadiging ontbreekt.",
    ])
  })

  it("should not calculate the leaching without the groundwater levels", () => {
    const { input, warnings } = build({ groundwater: undefined })
    expect(input).toBeNull()
    expect(warnings).toEqual([
      "Uitspoeling niet berekend: de grondwaterstand (GHG en GLG) is niet beschikbaar.",
    ])
    const result = calculatePhosphateLeaching(build({ groundwater: undefined }))
    expect(result.total.toNumber()).toBe(0)
  })
})

describe("preparePhosphateLeaching", () => {
  const args = {
    saturation: {
      psd: { value: 43.5, min: 43.5, max: 43.5 },
      psc: 38.1,
      alpha_max: 0.5,
      b_soiltype_agr: "dekzand",
      analysis_sources: ["nl-lab"],
    } as PhosphateSaturation,
    soilAnalyses: [{ a_p_cc: 1.65, a_source: "nl-lab", a_depth_upper: 0 }],
    groundwater: { b_gwl_ghg: 20, b_gwl_glg: 130, a_source: "nl-other-nmi" },
    drainage: { b_drain_depth: null, b_drain_type: null },
  }

  it("should give the same leaching as calculatePhosphateLeaching for every surplus", () => {
    const leachingFor = preparePhosphateLeaching(args)
    for (const d_psp of [0, 150, 209.5, 430]) {
      const direct = calculatePhosphateLeaching(
        buildPhosphateLeachingInput({ ...args, d_psp: new Decimal(d_psp) }),
      )
      expect(leachingFor(new Decimal(d_psp))).toEqual(direct)
    }
  })

  it("should not calculate the leaching without the groundwater levels", () => {
    const leachingFor = preparePhosphateLeaching({ ...args, groundwater: undefined })
    const result = leachingFor(new Decimal(300))
    expect(result.inputs).toBeNull()
    expect(result.total.isZero()).toBe(true)
    expect(result.warnings.length).toBeGreaterThan(0)
  })
})
