import Decimal from "decimal.js"
import type { DrainageBase } from "./drainage-base"
import type {
  PhosphateFieldInput,
  PhosphateLeaching,
  PhosphateLeachingInput,
  PhosphateLeachingProfileRow,
  PhosphateLeachingSource,
  PhosphateLeachingValues,
  PhosphateSaturation,
  PhosphateSoilAnalysis,
} from "./types"
import { NMI_ESTIMATE_SOURCE } from "../../shared/soil-source"
import { getPhosphateSoilTypeParameters } from "./alpha-max"
import { DZ, calculateDischargeShape, scaleDischarge } from "./hydrology"
import { P_TO_P2O5 } from "./projection"
import {
  MOLAR_MASS_P,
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

/** Bottom of PLEASE layer 1, the tilled topsoil (cm below surface; Schoumans et al. 2013). */
const LAYER_1 = 20
/** Bottom of PLEASE layer 2 (cm below surface; Schoumans et al. 2013). */
const LAYER_2 = 50

/**
 * Mean labile sorbed P of 20–50 cm relative to 0–20 cm, when no 20–50 cm analysis is recorded: the
 * median ratio of the P-water of both layers (Schoumans et al. 2013, Alterra-rapport 1968.2).
 */
const LAYER_2_RATIO = new Decimal(0.28)

/**
 * Ortho-P at the bottom of the profile (mg P / L): the natural background in the groundwater 1 m
 * below the deepest drainage base. PLEASE takes it per site or region; 0.05 is the value of the
 * worked example in Schoumans et al. (2013, Table 1). On sand, 0.023 (Schuitenbeek) and
 * 0.006–0.046 (25–75 %, Rozemeijer et al. 2005) change the load by ±4 % (Schoumans et al. 2013,
 * Table 2). Assumption: used for every soil type until a value per soil type is agreed.
 */
const BACKGROUND_CONCENTRATION = new Decimal(0.05)

/** Upper limit of the labile sorbed P, relative to the sorption maximum of the layer. */
const SORBED_CAP = new Decimal(0.999)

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
 * @param args.drainage - The drains of the field (see `getDrainageBase`).
 * @returns The inputs, or `null` with a warning when P-CaCl2, the PSD, the PSC or the groundwater
 *   levels are missing.
 * @alpha
 */
export function buildPhosphateLeachingInput(args: {
  saturation: PhosphateSaturation
  soilAnalyses: Soil[]
  groundwater: PhosphateFieldInput["groundwater"]
  d_psp: Decimal
  drainage: DrainageBase
}): PhosphateLeachingInputResult {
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
  const { b_drain_type, b_drain_depth } = args.drainage
  if (b_drain_type && b_drain_type !== "none" && b_drain_depth === null) {
    warnings.push(
      "Drainage zonder diepte of peil; voor de uitspoeling is de sloot op GLG als drainagebasis aangenomen.",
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
      b_drain_depth: b_drain_depth?.toNumber() ?? null,
      d_psp: args.d_psp.toNumber(),
      sources: {
        a_p_cc: sourceOf(pcc.analysis.a_source),
        saturation: saturationEstimated ? "nmi-estimate" : "measured",
        layer_2: layer2 ? sourceOf(layer2.a_source) : "default",
        groundwater: "nmi-estimate",
        drainage: b_drain_depth !== null ? "drainage" : "default",
      },
    },
    warnings,
  }
}

/**
 * Decline rate k (1 / m) such that the mean of min(top · e^(−k · x), upper) over x from 0 to d
 * equals `mean` (bisection; negative when the sorbed P increases with depth). With `upper` at
 * least `top`, a rising profile stops at `upper` instead of overshooting it.
 */
function fitDecline(top: Decimal, mean: Decimal, d: Decimal, upper: Decimal): Decimal {
  const one = new Decimal(1)
  const meanAt = (k: Decimal) => {
    if (k.isZero()) return top
    // Depth at which a rising profile reaches `upper`; beyond the layer when it never does
    const x_c = k.isNegative()
      ? Decimal.min(upper.dividedBy(top).ln().dividedBy(k.negated()), d)
      : d
    const below = top.times(one.sub(k.times(x_c).negated().exp())).dividedBy(k)
    return below.add(upper.times(d.sub(x_c))).dividedBy(d)
  }
  let lo = new Decimal(-200)
  let hi = new Decimal(200)
  for (let i = 0; i < 60; i++) {
    const mid = lo.add(hi).dividedBy(2)
    if (meanAt(mid).gt(mean)) lo = mid
    else hi = mid
  }
  return lo.add(hi).dividedBy(2)
}

/**
 * Labile sorbed P over depth (PLEASE step 5, Schoumans et al. 2013):
 *
 * - 0–20 cm: constant, in equilibrium with the topsoil DRP (0.26 × P-CaCl2). The Langmuir affinity
 *   K_L is the one that puts the topsoil PSD in equilibrium with that DRP (`calculateLangmuirAffinity`).
 * - 20–50 cm: starts at the topsoil concentration, so the concentration is continuous at 20 cm
 *   (PLEASE Eq. 4), and declines exponentially so that its mean equals the 20–50 cm analysis, or
 *   0.28 × the topsoil. A layer richer than the topsoil rises instead, up to the sorbed P of its
 *   own analysis and no higher.
 * - Below 50 cm: declines exponentially to the background concentration at the bottom of the
 *   profile.
 *
 * The sorption maximum is β_max · (Fe-ox + Al-ox), with Fe-ox + Al-ox of the topsoil from its PSC
 * (PSC = α_max · (Fe-ox + Al-ox)), and below 20 cm that of the 20–50 cm analysis when recorded.
 */
function buildSorbedProfile(input: PhosphateLeachingInput, z_bottom: number) {
  const { alpha_max, beta_max } = getPhosphateSoilTypeParameters(input.b_soiltype_agr)
  const alpha = new Decimal(alpha_max)
  const beta = new Decimal(beta_max)
  const fe_al_1 = new Decimal(input.psc).dividedBy(alpha)
  const concentration_1 = P_CACL2_TO_SOIL_SOLUTION.times(input.a_p_cc)
  const k_l = new Decimal(
    calculateLangmuirAffinity(
      input.psd,
      concentration_1.dividedBy(MOLAR_MASS_P).toNumber(),
      alpha_max,
      beta_max,
    ),
  )
  const qm_1 = beta.times(fe_al_1)
  const q_1 = sorbedAt(qm_1, k_l, concentration_1)

  const l2 = input.layer_2
  const fe_al_2 = l2 ? new Decimal(l2.a_fe_ox).add(l2.a_al_ox) : fe_al_1
  const qm_2 = beta.times(fe_al_2)
  const cap = qm_2.times(SORBED_CAP)
  const q_2_top = Decimal.min(sorbedAt(qm_2, k_l, concentration_1), cap)
  const q_2_mean = l2
    ? sorbedAt(
        qm_2,
        k_l,
        concentrationFromOxalate(new Decimal(l2.a_p_ox), fe_al_2, k_l, alpha, beta),
      )
    : LAYER_2_RATIO.times(q_1)
  // Layer 2 stays between its two anchors, the top (in equilibrium with the topsoil) and the mean,
  // so a subsoil richer than the topsoil rises to its own concentration and no further: near the
  // sorption maximum the isotherm is so steep that an overshoot gives no meaningful concentration
  const upper = Decimal.min(Decimal.max(q_2_top, q_2_mean), cap)
  const k_2 = fitDecline(
    q_2_top,
    Decimal.min(q_2_mean, upper),
    new Decimal(LAYER_2 - LAYER_1).dividedBy(100),
    upper,
  )
  const q_50 = Decimal.min(
    q_2_top.times(
      k_2
        .times((LAYER_2 - LAYER_1) / 100)
        .negated()
        .exp(),
    ),
    upper,
  )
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
      const inLayer2 = z < LAYER_2
      const x = new Decimal(z - (inLayer2 ? LAYER_1 : LAYER_2)).dividedBy(100)
      const start = inLayer2 ? q_2_top : q_50
      const k = inLayer2 ? k_2 : k_3
      // Below 50 cm the profile runs from q_50 to the background, so it stays within both
      const limit = inLayer2 ? upper : Decimal.max(q_50, q_bottom)
      return { q: Decimal.min(start.times(k.times(x).negated().exp()), limit), qm: qm_2 }
    },
  }
}

/**
 * The part of the PLEASE profile that does not depend on the precipitation surplus: the shape of
 * the discharge and, per 5 cm slice, its depth and its ortho-P and total dissolved P (mg P / L).
 */
type PreparedProfile = ReturnType<typeof prepareProfile>

/** PLEASE steps 3–5 for every 5 cm slice, without the precipitation surplus. */
function prepareProfile(input: PhosphateLeachingInput) {
  const shape = calculateDischargeShape({
    b_gwl_ghg: new Decimal(input.b_gwl_ghg),
    b_gwl_glg: new Decimal(input.b_gwl_glg),
    b_drain_depth: input.b_drain_depth === null ? null : new Decimal(input.b_drain_depth),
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

/** PLEASE step 6 for every 5 cm slice: the water flux and the load for the surplus of the input. */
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
 * Depth profile of the PLEASE leaching per 5 cm slice, for a chart of the field.
 *
 * @param input - The inputs of the profile, as `calculatePhosphateLeaching` returns them.
 * @returns Per slice the concentrations, the water flux and the load.
 * @alpha
 */
export function calculatePhosphateLeachingProfile(
  input: PhosphateLeachingInput,
): PhosphateLeachingProfileRow[] {
  return computeProfile(input, prepareProfile(input)).rows.map((r) => ({
    depth: r.depth,
    concentration_ortho_p: r.ortho.toNumber(),
    concentration_total_p: r.total.toNumber(),
    water_flux: r.water.toNumber(),
    load: r.load.toNumber(),
  }))
}

/**
 * Phosphate leaching of a field in a year with PLEASE (Schoumans et al. 2013): the dissolved P that
 * the lateral water discharge carries to ditches, trenches and drains.
 *
 * leaching (kg P / ha / year) = Σ over 5 cm slices of q (mm / year) · TP (mg P / L) ÷ 100
 *
 * - q: the lateral discharge of the slice (`calculateDischargeProfile`), from the precipitation
 *   surplus, GHG, GLG and the drainage.
 * - TP: total dissolved P (`calculateTotalDissolvedP`) of the ortho-P in equilibrium with the
 *   labile sorbed P of the slice, by the Langmuir isotherm of the field. The topsoil ortho-P is
 *   0.26 × P-CaCl2 (Koopmans et al. 2006); K_L comes from the topsoil PSD (van Doorn et al. 2025,
 *   Eq. 6).
 *
 * The leaching follows from the P status of the soil, not from the balance: it also occurs at a
 * negative balance. Surface runoff, erosion, seepage and flow
 * deeper than 1 m below the deepest drainage base are not included.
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
 * soil, groundwater and drains stay the same while the surplus differs, such as the years of the
 * long-term balance. The soil profile and the shape of the discharge are calculated once; each
 * call only scales the water flux to its surplus (see `calculatePhosphateLeaching`).
 *
 * @param args - The inputs of `buildPhosphateLeachingInput` without the precipitation surplus.
 * @returns The leaching for a precipitation surplus (mm / year).
 * @alpha
 */
export function preparePhosphateLeaching(
  args: Omit<Parameters<typeof buildPhosphateLeachingInput>[0], "d_psp">,
): (d_psp: Decimal) => PhosphateLeachingDecimal {
  const built = buildPhosphateLeachingInput({ ...args, d_psp: new Decimal(0) })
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
      "Het grondwater staat het hele jaar onder de drainagebasis; alleen de natste periode is meegenomen.",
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
