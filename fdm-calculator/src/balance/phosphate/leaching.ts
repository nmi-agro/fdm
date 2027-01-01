import Decimal from "decimal.js"
import type {
  PhosphateFieldInput,
  PhosphateLeaching,
  PhosphateLeachingInput,
  PhosphateLeachingSource,
  PhosphateLeachingValues,
  PhosphateSaturation,
  PhosphateSoilAnalysis,
} from "./types"
import { NMI_ESTIMATE_SOURCE } from "../../shared/soil-source"
import { getPhosphateSoilTypeParameters } from "./alpha-max"
import { DZ, LAYER_1, LAYER_2, calculateDischargeShape, scaleDischarge } from "./hydrology"
import { P_TO_P2O5 } from "./projection"
import {
  calculateLangmuirAffinity,
  latestSoilValue,
  sortSoilAnalyses,
  topsoilAnalyses,
} from "./saturation"
import {
  P_CACL2_TO_SOIL_SOLUTION,
  calculateTotalDissolvedP,
  concentrationAt,
  concentrationFromOxalate,
  sorbedAt,
} from "./sorption"

/**
 * P status of 20–50 cm relative to 0–20 cm, Pw(20–50) / Pw(0–20) (-), used when no 20–50 cm
 * analysis is recorded. PLEASE itself has no default: it takes the P-water of the 20–50 cm layer as
 * input (Schoumans et al. 2013; van der Salm et al. 2014, Alterra-rapport 2565, §2).
 *
 * Choice for FDM: the median of the 28 paired 0–20 and 20–50 cm Pw values used as PLEASE input in
 * Dupas & van der Salm (2010, Alterra-rapport 1968.2, Tables 11, 16 and 18) and Schoumans et al.
 * (2013, Table 1); range 0.03–0.96. One value for all fields: the sample is
 * too small to split it by land use or soil type. In Table 16 the 0–20 cm values of Beltrum come
 * from 0–30 cm samples, and the Pw of Vlietpolder was calculated from oxalate P, not measured
 * (Dupas & van der Salm 2010, §4.2.1).
 *
 * The ratio is applied to the ortho-P concentration (assumption: Pw in proportion to the
 * concentration), so the sorbed P of the layer follows from its own Langmuir isotherm.
 */
const LAYER_2_RATIO = new Decimal(0.28)

/**
 * Ortho-P at the bottom of the profile (mg P / L): the natural background in the groundwater 1 m
 * below GLG. PLEASE takes it per site or region; 0.05 is the value of the
 * worked example in Schoumans et al. (2013, Table 1). On sand, 0.023 (Schuitenbeek) and
 * 0.006–0.046 (25–75 %, Rozemeijer et al. 2005) change the load by ±4 % (Schoumans et al. 2013,
 * Table 2). Assumption: used for every soil type until a value per soil type is agreed.
 */
const BACKGROUND_CONCENTRATION = new Decimal(0.05)

/**
 * Upper limit of the labile sorbed P, relative to the sorption maximum of the layer (-).
 * Implementation only: keeps the concentration of a saturated layer finite (`concentrationAt`).
 */
const SORBED_CAP = new Decimal(0.999)

/** Lowest ratio Q̄ / Q_T that `fitDecline` solves for (-); implementation only. */
const MIN_DECLINE_RATIO = new Decimal(1e-6)

/** The phosphate leaching while it is calculated: `Decimal` values, rounded once in `field.ts`. */
export type PhosphateLeachingDecimal = PhosphateLeachingValues<Decimal> &
  Omit<PhosphateLeaching, keyof PhosphateLeachingValues<number>>

/** The PLEASE inputs of a field, or `null`, with the warnings about them. */
export type PhosphateLeachingInputResult = {
  input: PhosphateLeachingInput | null
  warnings: string[]
}

type Soil = Partial<PhosphateSoilAnalysis>

/**
 * A layer-2 sample lies within 20–50 cm: it starts at 20 cm or deeper and ends at 50 cm or higher
 * (for example 20–50 or 25–50 cm). A sample that reaches below 50 cm (such as 20–100 cm) also holds
 * soil of the deeper layer, and one without a lower depth cannot be placed, so neither is used.
 */
const isLayer2 = (a: Soil) =>
  a.a_depth_upper != null &&
  a.a_depth_lower != null &&
  a.a_depth_upper >= LAYER_1 &&
  a.a_depth_lower > a.a_depth_upper &&
  a.a_depth_lower <= LAYER_2
const hasOxalate = (a: Soil) => a.a_p_ox != null && a.a_fe_ox != null && a.a_al_ox != null
const sourceOf = (a_source: string | null | undefined): PhosphateLeachingSource =>
  a_source === NMI_ESTIMATE_SOURCE ? "nmi-estimate" : "measured"

/**
 * Collects the PLEASE inputs of a field. The topsoil is the soil the PSD and the threshold
 * describe: the PSD and PSC of `saturation`, and P-CaCl2 of the most recent analysis that has it, as
 * `calculatePhosphateSaturationThreshold` takes it. So the leaching is calculated exactly when the
 * threshold has a Langmuir affinity.
 * `sources` records where each input comes from.
 *
 * @param args.saturation - The phosphate saturation of the field.
 * @param args.soilAnalyses - The soil analyses of the field (for P-CaCl2 and the 20–50 cm layer).
 * @param args.groundwater - GHG and GLG of the field from the NMI estimate.
 * @param args.d_psp - Precipitation surplus (mm / year).
 * @returns The inputs, or `null` with a warning when P-CaCl2, the PSD, the PSC or the groundwater
 *   levels are missing.
 * @alpha
 */
export function buildPhosphateLeachingInput(
  args: LeachingSoilArgs & { d_psp: Decimal },
): PhosphateLeachingInputResult {
  const soil = buildLeachingSoil(args)
  return {
    input: soil.input ? { ...soil.input, d_psp: args.d_psp.toNumber() } : null,
    warnings: soil.warnings,
  }
}

type LeachingSoilArgs = {
  saturation: PhosphateSaturation
  soilAnalyses: Soil[]
  groundwater: PhosphateFieldInput["groundwater"]
}

/** The PLEASE inputs that do not depend on the precipitation surplus: the soil and the groundwater. */
type LeachingSoil = Omit<PhosphateLeachingInput, "d_psp">

/** `buildPhosphateLeachingInput` without the precipitation surplus. */
function buildLeachingSoil(args: LeachingSoilArgs): {
  input: LeachingSoil | null
  warnings: string[]
} {
  const sorted = sortSoilAnalyses(args.soilAnalyses)
  // P-CaCl2 of the topsoil, as the threshold takes it; layer 2 comes from the deeper samples
  const pcc = latestSoilValue(topsoilAnalyses(sorted), "a_p_cc")
  const psd = args.saturation.psd?.value
  const psc = args.saturation.psc
  if (
    !pcc ||
    !(pcc.value > 0) ||
    psd === undefined ||
    !(psd > 0 && psd < 100) ||
    !(psc && psc > 0)
  ) {
    return {
      input: null,
      warnings: ["Uitspoeling niet berekend: P-CaCl2 of fosfaatverzadiging ontbreekt."],
    }
  }
  const gw = args.groundwater
  if (!gw || !(gw.b_gwl_glg > gw.b_gwl_ghg)) {
    return {
      input: null,
      warnings: ["Uitspoeling niet berekend: de grondwaterstand (GHG en GLG) is niet beschikbaar."],
    }
  }

  const warnings: string[] = []
  const sampled = sorted.find((a) => isLayer2(a) && hasOxalate(a))
  // As for the topsoil, the PSD of the layer must lie between 0 and 100 %: at or above its sorption
  // capacity the Langmuir isotherm gives no finite concentration
  const layer2 =
    sampled &&
    (sampled.a_p_ox as number) > 0 &&
    (sampled.a_p_ox as number) <
      args.saturation.alpha_max * ((sampled.a_fe_ox as number) + (sampled.a_al_ox as number))
      ? sampled
      : undefined
  if (sampled && !layer2) {
    warnings.push(
      "De bodemanalyse op 20–50 cm geeft geen fosfaatverzadiging tussen 0 en 100%; voor de uitspoeling is de standaardverhouding gebruikt.",
    )
  }
  const saturationEstimated =
    args.saturation.analysis_sources.length > 0 &&
    args.saturation.analysis_sources.every((s) => s === NMI_ESTIMATE_SOURCE)

  return {
    input: {
      a_p_cc: pcc.value,
      psd,
      psc,
      layer_2: layer2
        ? {
            a_p_ox: layer2.a_p_ox as number,
            a_fe_ox: layer2.a_fe_ox as number,
            a_al_ox: layer2.a_al_ox as number,
          }
        : null,
      b_soiltype_agr: args.saturation.b_soiltype_agr,
      b_gwl_ghg: gw.b_gwl_ghg,
      b_gwl_glg: gw.b_gwl_glg,
      sources: {
        a_p_cc: sourceOf(pcc.analysis.a_source),
        saturation: saturationEstimated ? "nmi-estimate" : "measured",
        layer_2: layer2 ? sourceOf(layer2.a_source) : "default",
        groundwater: "nmi-estimate",
      },
    },
    warnings,
  }
}

/**
 * Decline rate k (1 / m) of the sorbed P in PLEASE layer 2 (Schoumans et al. 2013, Eq. 5 and 6):
 *
 * Q(z) = Q_T · e^(−k · (z − z_T))                       (Eq. 5)
 * Q̄ = Q_T · (1 − e^(−k · d)) / (k · d)                  (Eq. 6, integrated over the layer)
 *
 * - Q_T: sorbed P at the top of the layer, z_T (mmol / kg)
 * - Q̄: mean sorbed P of the layer (mmol / kg)
 * - d: thickness of the layer (m)
 *
 * Implementation: Eq. 6 has no closed-form solution for k, so k is solved by bisection. The ratio
 * r = Q̄ / Q_T = (1 − e^(−k · d)) / (k · d) falls from 1 at k = 0 towards 0, and is smaller than
 * 1 / (k · d), so the root lies between 0 and 1 / (r · d). Sixty steps narrow that interval to about
 * 10⁻¹⁸ of its width. A ratio below 10⁻⁶ (a layer without P-ox) is raised to 10⁻⁶, so the bound
 * stays finite.
 *
 * @param top - Q_T (mmol / kg).
 * @param mean - Q̄ (mmol / kg), less than `top`.
 * @param d - Thickness of the layer (m).
 * @returns k (1 / m), positive.
 */
function fitDecline(top: Decimal, mean: Decimal, d: Decimal): Decimal {
  const one = new Decimal(1)
  const ratio = Decimal.max(mean.dividedBy(top), MIN_DECLINE_RATIO)
  const ratioAt = (k: Decimal) => one.sub(k.times(d).negated().exp()).dividedBy(k.times(d))
  let lo = new Decimal(0)
  let hi = one.dividedBy(ratio.times(d))
  for (let i = 0; i < 60; i++) {
    const mid = lo.add(hi).dividedBy(2)
    if (ratioAt(mid).gt(ratio)) lo = mid
    else hi = mid
  }
  return lo.add(hi).dividedBy(2)
}

/**
 * Labile sorbed P over depth (PLEASE step 5, Schoumans et al. 2013, Eq. 2–7), in mmol / kg:
 *
 * - 0–20 cm, layer 1: constant (tilled), Q_1 = Langmuir(Q_m,1, K_L, C_1) (`sorbedAt`), with
 *   C_1 = 0.26 · P-CaCl2 (`P_CACL2_TO_SOIL_SOLUTION`) and K_L from the topsoil PSD and C_1
 *   (`calculateLangmuirAffinity`).
 * - 20–50 cm, layer 2: the top is in equilibrium with the concentration of layer 1,
 *   Q_2,T = Langmuir(Q_m,2, K_L, C_1) (Eq. 4), and the sorbed P changes exponentially from there
 *   (Eq. 5) so that its mean equals Q̄_2 (Eq. 6, `fitDecline`). Q̄_2 comes from the 20–50 cm
 *   analysis (`concentrationFromOxalate`), or else Q̄_2 = Langmuir(Q_m,2, K_L, r · C_1), with r =
 *   `LAYER_2_RATIO`.
 * - Below 50 cm, layer 3: Q(z) = Q(50) · e^(−k_3 · (z − 0.5)), with
 *   k_3 = ln(Q(50) / Q(z_L)) / (z_L − 0.5) (Eq. 7). Q(z_L) is in equilibrium with the background
 *   concentration at the bottom of the profile, z_L (m).
 *
 * As in PLEASE, k_3 may be negative: below a poor layer 2 the sorbed P rises towards the background.
 *
 * Choice for FDM: a layer 2 richer than its top (Q̄_2 ≥ Q_2,T) is taken as constant at its mean
 * Q̄_2. Eq. 5 with a negative k would let Q approach the sorption maximum at 50 cm, where the
 * Langmuir concentration grows without bound (on a test field 44 instead of 1.3 kg P / ha / year).
 *
 * Q_m = β_max · (Fe-ox + Al-ox) (Schoumans & Chardon 2015, Eq. 16). For the topsoil, Fe-ox + Al-ox
 * comes from its PSC (PSC = α_max · (Fe-ox + Al-ox), Eq. 15). Below 20 cm it is that of the
 * 20–50 cm analysis when one is recorded.
 *
 * Implementation: every Q is kept at or below `SORBED_CAP` · Q_m of its layer.
 */
function buildSorbedProfile(input: LeachingSoil, z_bottom: number) {
  const { alpha_max, beta_max } = getPhosphateSoilTypeParameters(input.b_soiltype_agr)
  const alpha = new Decimal(alpha_max)
  const beta = new Decimal(beta_max)

  // Layer 1 (0–20 cm)
  const fe_al_1 = new Decimal(input.psc).dividedBy(alpha)
  const qm_1 = beta.times(fe_al_1)
  const concentration_1 = P_CACL2_TO_SOIL_SOLUTION.times(input.a_p_cc)
  const k_l = new Decimal(
    calculateLangmuirAffinity(input.psd, concentration_1.toNumber(), alpha_max, beta_max),
  )
  const q_1 = sorbedAt(qm_1, k_l, concentration_1)

  // Layer 2 (20–50 cm)
  const layer2Analysis = input.layer_2
  const fe_al_2 = layer2Analysis
    ? new Decimal(layer2Analysis.a_fe_ox).add(layer2Analysis.a_al_ox)
    : fe_al_1
  const qm_2 = beta.times(fe_al_2)
  const cap_2 = qm_2.times(SORBED_CAP)
  const q_2_top = Decimal.min(sorbedAt(qm_2, k_l, concentration_1), cap_2) // Eq. 4
  const q_2_mean = Decimal.min(
    layer2Analysis
      ? sorbedAt(
          qm_2,
          k_l,
          concentrationFromOxalate(new Decimal(layer2Analysis.a_p_ox), fe_al_2, k_l, alpha, beta),
        )
      : sorbedAt(qm_2, k_l, LAYER_2_RATIO.times(concentration_1)),
    cap_2,
  )
  const thickness_2 = new Decimal(LAYER_2 - LAYER_1).dividedBy(100)
  // Eq. 5 and 6; null for a layer richer than its top, which is constant at its mean (see above)
  const k_2 = q_2_mean.lt(q_2_top) ? fitDecline(q_2_top, q_2_mean, thickness_2) : null
  const sorbed_2 = (x: Decimal) =>
    k_2 === null ? q_2_mean : q_2_top.times(k_2.times(x).negated().exp())

  // Layer 3 (below 50 cm), from Q(50) at its top to the background at z_bottom (Eq. 7)
  const q_50 = sorbed_2(thickness_2)
  const q_bottom = sorbedAt(qm_2, k_l, BACKGROUND_CONCENTRATION)
  const k_3 = q_50
    .dividedBy(q_bottom)
    .ln()
    .dividedBy(new Decimal(z_bottom - LAYER_2).dividedBy(100))

  return {
    k_l,
    concentration_1,
    /** Sorbed P and sorption maximum (mmol / kg) at a depth (cm below surface). */
    at: (z: number): { q: Decimal; qm: Decimal } => {
      if (z < LAYER_1) return { q: q_1, qm: qm_1 }
      if (z < LAYER_2) {
        return { q: sorbed_2(new Decimal(z - LAYER_1).dividedBy(100)), qm: qm_2 }
      }
      const x = new Decimal(z - LAYER_2).dividedBy(100)
      return { q: Decimal.min(q_50.times(k_3.times(x).negated().exp()), cap_2), qm: qm_2 }
    },
  }
}

/**
 * The part of the PLEASE profile that does not depend on the precipitation surplus: the shape of
 * the discharge and, per 5 cm slice, its depth and its ortho-P and total dissolved P (mg P / L).
 */
type PreparedProfile = ReturnType<typeof prepareProfile>

/**
 * PLEASE steps 3–5 for every 5 cm slice, without the precipitation surplus. Exported for the tests
 * of the profile; not part of the package API.
 */
export function prepareProfile(input: LeachingSoil) {
  const shape = calculateDischargeShape({
    b_gwl_ghg: new Decimal(input.b_gwl_ghg),
    b_gwl_glg: new Decimal(input.b_gwl_glg),
  })
  const sorbed = buildSorbedProfile(input, shape.z_bottom)
  const slices = shape.rate.map((_, i) => {
    const depth = i * DZ + DZ / 2
    const { q, qm } = sorbed.at(depth)
    const ortho = concentrationAt(q, qm, sorbed.k_l)
    return { depth, ortho, total: calculateTotalDissolvedP(ortho) }
  })
  return { shape, slices, k_l: sorbed.k_l, concentration_1: sorbed.concentration_1 }
}

/**
 * PLEASE step 6 for every 5 cm slice: the water flux and the load for the surplus of the input
 * (Schoumans et al. 2013, Eq. 1, summed over the slices):
 *
 * P_loss = Σ_z J(z) · TP(z) / 100
 *
 * - P_loss: total P leached (kg P / ha / year)
 * - J(z): lateral water flux of the slice (mm / year, `scaleDischarge`)
 * - TP(z): total dissolved P of the slice (mg P / L, `calculateTotalDissolvedP`)
 * - 100: unit conversion, 1 mm over 1 ha is 10 000 L, and 10 000 mg is 0.01 kg
 */
function computeProfile(input: PhosphateLeachingInput, prepared: PreparedProfile) {
  const { flux, onlyWettest } = scaleDischarge(prepared.shape, new Decimal(input.d_psp))
  const rows = prepared.slices.map((slice, i) => {
    const water = flux[i]
    // mm / year × mg / L ÷ 100 = kg / ha / year
    return {
      ...slice,
      water,
      load: water.times(slice.total).dividedBy(100),
      loadOrtho: water.times(slice.ortho).dividedBy(100),
    }
  })
  return { rows, k_l: prepared.k_l, concentration_1: prepared.concentration_1, onlyWettest }
}

/**
 * Leaching that is not calculated (a buffer strip, or missing soil or groundwater data): all
 * values 0.
 *
 * @param warnings - Why the leaching is not calculated (Dutch, for display).
 * @returns The empty leaching.
 */
export function emptyPhosphateLeaching(warnings: string[] = []): PhosphateLeachingDecimal {
  const zero = new Decimal(0)
  return {
    total: zero,
    total_p: zero,
    ortho_p: zero,
    routes: { layer_1: zero, layer_2: zero, deeper: zero },
    concentration_total_p: zero,
    concentration_ortho_p: zero,
    k_l: zero,
    concentration_ortho_p_topsoil: zero,
    water_discharge: zero,
    inputs: null,
    warnings,
  }
}

/**
 * Phosphate leaching of a field in a year with PLEASE (Schoumans et al. 2013): the dissolved P that
 * the precipitation surplus carries through the groundwater to ditches and trenches.
 *
 * leaching (kg P / ha / year) = Σ over 5 cm slices of q (mm / year) · TP (mg P / L) ÷ 100
 *
 * - q: the lateral discharge of the slice (`calculateDischargeShape`, `scaleDischarge`): the
 *   precipitation surplus, spread over depth by GHG and GLG.
 * - TP: total dissolved P (`calculateTotalDissolvedP`) of the ortho-P in equilibrium with the
 *   labile sorbed P of the slice, by the Langmuir isotherm of the field. The topsoil ortho-P is
 *   0.26 × P-CaCl2 (Koopmans et al. 2006); K_L comes from the topsoil PSD (van Doorn et al. 2025,
 *   Eq. 6).
 *
 * The leaching follows from the P status of the soil, not from the balance: it also occurs at a
 * negative balance. Surface runoff, erosion, seepage, tile drains and
 * flow deeper than 1 m below GLG are not included.
 *
 * @param built - The inputs, as `buildPhosphateLeachingInput` returns them.
 * @returns The leaching as P2O5 (negative) and as P, per layer, with its concentrations and inputs.
 * @alpha
 */
export function calculatePhosphateLeaching(
  built: PhosphateLeachingInputResult,
): PhosphateLeachingDecimal {
  const { input } = built
  if (!input) return emptyPhosphateLeaching(built.warnings)
  return summarizeLeaching(input, built.warnings, prepareProfile(input))
}

/**
 * The PLEASE leaching of a field as a function of the precipitation surplus, for a field whose
 * soil and groundwater stay the same while the surplus differs, such as the years of the
 * long-term balance. The soil profile and the shape of the discharge are calculated once; each
 * call only scales the water flux to its surplus (see `calculatePhosphateLeaching`).
 *
 * @param args - The inputs of `buildPhosphateLeachingInput` without the precipitation surplus.
 * @returns The leaching for a precipitation surplus (mm / year).
 * @alpha
 */
export function preparePhosphateLeaching(
  args: LeachingSoilArgs,
): (d_psp: Decimal) => PhosphateLeachingDecimal {
  const built = buildLeachingSoil(args)
  const { input } = built
  if (!input) return () => emptyPhosphateLeaching(built.warnings)
  const prepared = prepareProfile(input)
  return (d_psp) =>
    summarizeLeaching({ ...input, d_psp: d_psp.toNumber() }, built.warnings, prepared)
}

/** Sums the PLEASE profile of a field to its leaching, routes and mean concentrations. */
function summarizeLeaching(
  input: PhosphateLeachingInput,
  inputWarnings: string[],
  prepared: PreparedProfile,
): PhosphateLeachingDecimal {
  const { rows, k_l, concentration_1, onlyWettest } = computeProfile(input, prepared)
  const sum = (
    pick: (r: (typeof rows)[number]) => Decimal,
    from = 0,
    to = Number.POSITIVE_INFINITY,
  ) =>
    rows
      .filter((r) => r.depth >= from && r.depth < to)
      .reduce((a, r) => a.add(pick(r)), new Decimal(0))
  const water = sum((r) => r.water)
  const total_p = sum((r) => r.load)
  const ortho_p = sum((r) => r.loadOrtho)

  const warnings = [...inputWarnings]
  if (water.isZero()) {
    warnings.push("Geen waterafvoer: het neerslagoverschot is nul.")
  } else if (onlyWettest) {
    warnings.push(
      "Het grondwater staat het hele jaar onder de GLG; alleen de natste periode is meegenomen.",
    )
  }
  return {
    total: total_p.times(P_TO_P2O5).negated(),
    total_p,
    ortho_p,
    routes: {
      layer_1: sum((r) => r.load, 0, LAYER_1),
      layer_2: sum((r) => r.load, LAYER_1, LAYER_2),
      deeper: sum((r) => r.load, LAYER_2),
    },
    concentration_total_p: water.isZero() ? new Decimal(0) : total_p.times(100).dividedBy(water),
    concentration_ortho_p: water.isZero() ? new Decimal(0) : ortho_p.times(100).dividedBy(water),
    k_l,
    concentration_ortho_p_topsoil: concentration_1,
    water_discharge: water,
    inputs: input,
    warnings,
  }
}
