import type {
  PhosphateSaturation,
  PhosphateSaturationThreshold,
  PhosphateSoilAnalysis,
} from "./types"
import { getPhosphateSoilTypeParameters, ghgPerGroundwaterClass } from "./alpha-max"
// The topsoil is PLEASE layer 1, so the P status and the leaching describe the same layer
import { LAYER_1 } from "./hydrology"

/** Threshold used when the field-specific threshold cannot be calculated (%). */
const PSD_THRESHOLD_DEFAULT = 25

type SoilInput = Partial<PhosphateSoilAnalysis>

/**
 * The analyses of the topsoil: samples that start above 20 cm, or without a recorded depth (such
 * as the NMI estimate). A deeper sample, such as 20–50 cm, describes the subsoil and is not used
 * for the topsoil P status, its threshold or its projection.
 */
export function topsoilAnalyses(soilAnalyses: SoilInput[]): SoilInput[] {
  return soilAnalyses.filter((a) => a.a_depth_upper == null || a.a_depth_upper < LAYER_1)
}

/** Sorts soil analyses with the most recent first. */
export function sortSoilAnalyses(soilAnalyses: SoilInput[]): SoilInput[] {
  return [...soilAnalyses].sort(
    (a, b) => (b.b_sampling_date?.getTime() ?? 0) - (a.b_sampling_date?.getTime() ?? 0),
  )
}

/**
 * The most recent value of a soil parameter, with the analysis it comes from.
 *
 * @param soilAnalyses - The soil analyses, most recent first (see `sortSoilAnalyses`).
 * @param key - The soil parameter.
 * @returns The value and its analysis, or `null` when no analysis has the parameter.
 */
export function latestSoilValue<K extends keyof SoilInput>(soilAnalyses: SoilInput[], key: K) {
  const analysis = soilAnalyses.find((a) => a[key] !== null && a[key] !== undefined)
  return analysis ? { value: analysis[key] as NonNullable<SoilInput[K]>, analysis } : null
}

/**
 * Determines the phosphorus saturation of the topsoil, using the data that is already available.
 *
 * `alpha_max` is fixed at 0.5. Order of preference:
 * 1. `a_p_ox`, `a_fe_ox` and `a_al_ox` of the most recent soil analysis that has all three (measured,
 *    or NMI map values): `PSC = 0.5 · (Fe-ox + Al-ox)`, `PSD = P-ox / PSC · 100`. No range: the map
 *    values come without uncertainty.
 * 2. `a_p_sg` (PSD as delivered by the laboratory or the NMI API). The PSC then comes from `a_fe_ox`
 *    and `a_al_ox` of the most recent analysis that has both; without them the PSC is unknown, so
 *    the PSD is known but cannot be projected.
 * Without either, the PSD is missing: it is not estimated from P-AL, and there are no soil-type
 * defaults for Fe-ox and Al-ox (NMI BodemSchat supplies them for every location).
 *
 * @param soilAnalyses - The soil analyses of the field; only those of the topsoil are used (see
 *   `topsoilAnalyses`).
 * @returns The phosphorus saturation with its source.
 * @alpha
 */
export function calculatePhosphateSaturation(soilAnalyses: SoilInput[]): PhosphateSaturation {
  const sorted = sortSoilAnalyses(topsoilAnalyses(soilAnalyses))
  const soiltype = latestSoilValue(sorted, "b_soiltype_agr")
  const params = getPhosphateSoilTypeParameters(soiltype?.value)
  const p_al = latestSoilValue(sorted, "a_p_al")
  const warnings: string[] = params.note ? [params.note] : []

  const result = (
    source: PhosphateSaturation["source"],
    psc: number | null,
    psd: PhosphateSaturation["psd"],
    a_p_ox: number | null,
    analysisSources: (string | null | undefined)[],
  ): PhosphateSaturation => ({
    source,
    analysis_sources: [...new Set(analysisSources.filter((x): x is string => !!x))],
    b_soiltype_agr: soiltype?.value ?? null,
    alpha_max: params.alpha_max,
    psc,
    psd,
    a_p_ox,
    a_p_al: p_al?.value ?? null,
    a_p_al_source: p_al?.analysis.a_source ?? null,
    psd_valid: params.psd_valid,
    soil_note: params.note,
    warnings,
  })

  // 1. Oxalate triplet from one soil analysis
  const oxalate = sorted.find((a) => a.a_p_ox != null && a.a_fe_ox != null && a.a_al_ox != null)
  if (oxalate) {
    const psc = params.alpha_max * ((oxalate.a_fe_ox as number) + (oxalate.a_al_ox as number))
    const a_p_ox = oxalate.a_p_ox as number
    if (psc > 0) {
      const value = (a_p_ox / psc) * 100
      return result("oxalate", psc, { value, min: value, max: value }, a_p_ox, [oxalate.a_source])
    }
    // Unusable triplet: a delivered PSD (below) can still be used
    warnings.push("Fe-ox + Al-ox is nul; de fosfaatverzadigingsgraad kan niet worden berekend.")
  }

  // PSC from Fe-ox and Al-ox of one analysis; no soil-type defaults
  const feAl = sorted.find((a) => a.a_fe_ox != null && a.a_al_ox != null)
  const feAlSum = feAl ? (feAl.a_fe_ox as number) + (feAl.a_al_ox as number) : 0
  const psc = feAlSum > 0 ? params.alpha_max * feAlSum : null

  // 2. PSD as delivered: kept also without Fe-ox and Al-ox (then no PSC, so no projection). The
  // source of the PSD comes first in `analysis_sources`, the source of Fe-ox and Al-ox after it.
  const p_sg = latestSoilValue(sorted, "a_p_sg")
  if (p_sg) {
    const value = p_sg.value
    if (psc === null) {
      warnings.push(
        "Geen Fe-ox en Al-ox beschikbaar: de fosfaatverzadiging is bekend, maar het verloop kan niet worden berekend.",
      )
    }
    return result(
      "a_p_sg",
      psc,
      { value, min: value, max: value },
      psc === null ? null : (value / 100) * psc,
      [p_sg.analysis.a_source, psc === null ? null : feAl?.a_source],
    )
  }

  warnings.push(
    "Geen P-ox, Fe-ox en Al-ox of fosfaatverzadigingsgraad beschikbaar: de fosfaatverzadiging is onbekend.",
  )
  return result("missing", null, null, null, [])
}

/**
 * Critical ortho-P concentration in soil solution (mg P / L) for a mean highest groundwater level:
 * 0.1 when the GHG is less than 25 cm below the surface, rising linearly to 0.3 at 100 cm or deeper
 * (van Doorn 2026, Ch. 5).
 */
function criticalConcentration(ghg: number): number {
  if (ghg <= 25) return 0.1
  if (ghg >= 100) return 0.3
  return 0.1 + (0.2 * (ghg - 25)) / 75
}

/**
 * P-CaCl2 (mg P / kg) → P in the 1:10 CaCl2 extract (mg P / L): 1 kg of soil in 10 L, so
 * × 0.1 kg / L (van Doorn et al. 2025, Eq. 6).
 */
export const P_CACL2_EXTRACT_RATIO = 0.1

/**
 * Molar mass of P (g / mol): C (mol / m³) = C (mg P / L) / 31 (Schoumans & Chardon 2015, Table 2
 * note and Appendix A).
 */
export const MOLAR_MASS_P = 31

/**
 * Langmuir affinity of the soil for ortho-P, in m³ / mol, from the PSD and the ortho-P concentration
 * in equilibrium with it (van Doorn et al. 2025, Eq. 6):
 *
 * K_L = β_max · PSD / ((C / 31) · α_max · (100 − PSD))
 *
 * with C in mg P / L, so C / 31 is in mol / m³ (`MOLAR_MASS_P`).
 *
 * @param psd - Phosphate saturation degree (%), between 0 and 100.
 * @param c_p - Ortho-P concentration in equilibrium with the soil (mg P / L).
 * @param alpha_max - Maximum saturation factor (-).
 * @param beta_max - Scaling factor of the Langmuir sorption maximum (-).
 * @returns K_L in m³ / mol.
 * @alpha
 */
export function calculateLangmuirAffinity(
  psd: number,
  c_p: number,
  alpha_max: number,
  beta_max: number,
): number {
  return (beta_max * psd) / ((c_p / MOLAR_MASS_P) * alpha_max * (100 - psd))
}

/**
 * Calculates the PSD threshold of the topsoil for a field: the environmental threshold of
 * van Doorn (2026, Eq. 5.5).
 *
 * - Langmuir affinity: `KL = beta_max · PSD / ((C_P / 31) · alpha_max · (100 − PSD))`, with C_P
 *   (mg P / L) = P-CaCl2 (mg / kg) · 0.1 (1:10 extraction), see `calculateLangmuirAffinity`.
 * - Environmental threshold: `PSD_env = 100 · alpha_max · KL · C_env / (beta_max + alpha_max · KL · C_env)`,
 *   with C_env from the mean highest groundwater level (GHG) of the field from the NMI estimate,
 *   else from the groundwater class (see `ghgPerGroundwaterClass`), so the threshold and the
 *   leaching use one groundwater level.
 * When P-CaCl2 or the PSD is missing, 25% is used (protocol for phosphate-saturated soils).
 *
 * @param saturation - The phosphorus saturation of the field.
 * @param soilAnalyses - The soil analyses (for P-CaCl2 of the topsoil and the groundwater class).
 * @param b_gwl_ghg - Optional mean highest groundwater level of the field (cm below surface), from
 *   the NMI estimate; it is used before the groundwater class.
 * @returns The threshold and its components.
 * @alpha
 */
export function calculatePhosphateSaturationThreshold(
  saturation: PhosphateSaturation,
  soilAnalyses: SoilInput[],
  b_gwl_ghg?: number,
): PhosphateSaturationThreshold {
  const sorted = sortSoilAnalyses(soilAnalyses)
  const params = getPhosphateSoilTypeParameters(saturation.b_soiltype_agr)
  const warnings: string[] = []
  const { alpha_max, beta_max } = params

  // The GHG of the field first, so the threshold and the leaching use one groundwater level
  const gwl = latestSoilValue(sorted, "b_gwl_class")
  const ghg = b_gwl_ghg ?? (gwl ? (ghgPerGroundwaterClass[gwl.value] ?? null) : null)
  if (ghg === null) {
    warnings.push(
      "Grondwaterstand en grondwatertrap onbekend; de strengste kritische concentratie (0,1 mg P/l) is gebruikt.",
    )
  }
  const c_p_env = criticalConcentration(ghg ?? 0)

  // P-CaCl2 of the topsoil, the layer the PSD describes
  const p_cc = latestSoilValue(sortSoilAnalyses(topsoilAnalyses(soilAnalyses)), "a_p_cc")
  const psd = saturation.psd?.value
  if (!p_cc || p_cc.value <= 0 || psd === undefined || psd <= 0 || psd >= 100) {
    warnings.push(
      "P-CaCl2 of fosfaatverzadigingsgraad ontbreekt; de grenswaarde van 25% is gebruikt.",
    )
    return {
      value: PSD_THRESHOLD_DEFAULT,
      source: "default_25",
      psd_env: null,
      ghg,
      c_p_env,
      k_l: null,
      warnings,
    }
  }

  const c_p = p_cc.value * P_CACL2_EXTRACT_RATIO // mg P / L
  const k_l = calculateLangmuirAffinity(psd, c_p, alpha_max, beta_max)
  const x = alpha_max * k_l * (c_p_env / MOLAR_MASS_P)
  const psd_env = (100 * x) / (beta_max + x)
  return {
    value: psd_env,
    source: "field",
    psd_env,
    ghg,
    c_p_env,
    k_l,
    warnings,
  }
}
