import Decimal from "decimal.js"
import { MOLAR_MASS_P } from "./saturation"

/** Molar mass of P (g / mol): mg P / L ↔ mol / m³. */
const M_P = new Decimal(MOLAR_MASS_P)

/**
 * P-CaCl2 (mg P / kg) → dissolved reactive P (DRP) in the soil solution (mg P / L):
 *
 * DRP = 0.26 · P-CaCl2
 *
 * An empirical relation between P-CaCl2 and the DRP measured in the soil solution of major Dutch
 * soil types: Koopmans, G.F., Chardon, W.J., Dekker, P.H.M., Römkens, P.F.A.M. & Schoumans, O.F.
 * (2006). Comparing different extraction methods for estimating phosphorus solubility in various
 * soil types. Soil Science 171(2), 103–116, https://doi.org/10.1097/01.ss.0000187361.00600.d6.
 * Applied to field-specific P-CaCl2 to estimate the DRP of trench water by van Doorn, M., de Vries,
 * W., van Rotterdam, D. & Ros, G.H. (2026). Phosphorus leaching and runoff risks from non-calcareous
 * sandy soils with a low sorption capacity and high hydrological connectivity. J. Environ. Qual. 55,
 * e70180, https://doi.org/10.1002/jeq2.70180, §2.4.
 *
 * The soil solution is 2.6 × as concentrated as the 1:10 extract (× 0.1, `P_CACL2_EXTRACT_RATIO`),
 * which the environmental threshold keeps. Assumption: `a_p_cc` is measured colorimetrically
 * (molybdate-reactive P); measured with ICP it also holds unreactive P, and the dissolved organic P
 * of `calculateTotalDissolvedP` would then be counted twice.
 */
export const P_CACL2_TO_SOIL_SOLUTION = new Decimal(0.26)

/**
 * Labile sorbed P (mmol / kg) in equilibrium with an ortho-P concentration, by the Langmuir
 * isotherm (Schoumans & Chardon 2015, Appendix A, Eq. 2; Schoumans et al. 2013, Eq. 4):
 *
 * Q = Q_m · K_L · c / (1 + K_L · c),   c = C / 31
 *
 * - Q: labile (reversibly) sorbed P (mmol / kg)
 * - Q_m: sorption maximum, β_max · (Fe-ox + Al-ox) (mmol / kg; Schoumans & Chardon 2015, Eq. 16)
 * - K_L: Langmuir affinity (m³ / mol)
 * - c: ortho-P in mol / m³; C: the same in mg P / L, divided by the molar mass of P (31 g / mol)
 *
 * @param qm - Sorption maximum q_max (mmol / kg): β_max · (Fe-ox + Al-ox).
 * @param k_l - Langmuir affinity (m³ / mol).
 * @param c - Ortho-P in the soil solution (mg P / L).
 * @returns The labile sorbed P (mmol / kg).
 */
export function sorbedAt(qm: Decimal, k_l: Decimal, c: Decimal): Decimal {
  const kc = k_l.times(c.dividedBy(M_P))
  return qm.times(kc).dividedBy(kc.add(1))
}

/**
 * Ortho-P (mg P / L) in equilibrium with labile sorbed P (Schoumans et al. 2013, Eq. 2):
 *
 * c = Q / (K_L · (Q_m − Q)),   C = 31 · c
 *
 * - c: ortho-P in mol / m³, as PLEASE gives it; C: the same in mg P / L
 * - Q, Q_m, K_L: as in `sorbedAt`
 *
 * It is the Langmuir isotherm of `sorbedAt` solved for c: Q · (1 + K_L · c) = Q_m · K_L · c, so
 * Q = K_L · c · (Q_m − Q).
 *
 * Implementation only: the free sorption capacity Q_m − Q is kept at 10⁻⁶ · Q_m or more, so a
 * saturated layer gives a high but finite concentration instead of a division by zero.
 *
 * @param q - Labile sorbed P Q (mmol / kg).
 * @param qm - Sorption maximum Q_m (mmol / kg).
 * @param k_l - Langmuir affinity (m³ / mol).
 * @returns Ortho-P in the soil solution (mg P / L).
 */
export function concentrationAt(q: Decimal, qm: Decimal, k_l: Decimal): Decimal {
  return q.dividedBy(k_l.times(Decimal.max(qm.sub(q), qm.times(1e-6)))).times(M_P)
}

/**
 * Ortho-P (mg P / L) of a soil layer from its oxalate analysis and the Langmuir affinity of the
 * field:
 *
 * C = 31 · β_max · P-ox / (α_max · K_L · (α_max · (Fe-ox + Al-ox) − P-ox))
 *
 * Derived for this implementation, not taken from a source: `calculateLangmuirAffinity`
 * (van Doorn et al. 2025, Eq. 6), K_L = β_max · PSD / ((C / 31) · α_max · (100 − PSD)), solved for
 * C, with the PSD of the layer from its oxalate analysis, PSD = P-ox / (α_max · (Fe-ox + Al-ox)) · 100
 * (Schoumans & Chardon 2015, Eq. 14 and 15). PLEASE derives this concentration from the P-water of
 * the layer instead (Schoumans et al. 2013, Eq. 3), which FDM does not record.
 *
 * A layer at or above its sorption capacity gives a high but finite concentration.
 *
 * @param a_p_ox - Oxalate-extractable P of the layer (mmol / kg).
 * @param fe_al - Fe-ox + Al-ox of the layer (mmol / kg).
 * @param k_l - Langmuir affinity of the field (m³ / mol).
 * @param alpha_max - Maximum saturation factor (-).
 * @param beta_max - Scaling factor of the Langmuir sorption maximum (-).
 * @returns Ortho-P in the soil solution (mg P / L).
 */
export function concentrationFromOxalate(
  a_p_ox: Decimal,
  fe_al: Decimal,
  k_l: Decimal,
  alpha_max: Decimal,
  beta_max: Decimal,
): Decimal {
  const free = Decimal.max(alpha_max.times(fe_al).sub(a_p_ox), new Decimal(1e-9))
  return M_P.times(beta_max).times(a_p_ox).dividedBy(alpha_max.times(k_l).times(free))
}

/** Total P per mg P / L ortho-P at high concentrations (Chardon et al. 2007, Fig. 3). */
const TOTAL_P_PER_ORTHO_P = new Decimal(1.1)
/** Total P (mg P / L) at an ortho-P of 0 (Chardon et al. 2007, Fig. 3). */
const TOTAL_P_AT_ZERO_ORTHO_P = new Decimal(0.1)

/**
 * Total dissolved P (mg P / L): ortho-P plus dissolved organic P.
 *
 * TP = 1.1 · ortho-P + 0.1 · e^(−ortho-P)   (Schoumans et al. 2013, Eq. 8; both in mg P / L)
 *
 * PLEASE takes this relation from Chardon et al. (2007), who give it for the molybdate-reactive P
 * (MRP ≈ ortho-P) as 1.1 · MRP + 0.1 · 0.37^MRP; 0.37 is e^(−1) rounded.
 *
 * Chardon, W.J., Mol, G., van der Salm, C. & Sival, F.P. (2007). De sorptie van orthofosfaat in
 * veengronden en kalkrijke zandgronden en het belang van organisch gebonden fosfaat. Alterra-rapport
 * 1480, Wageningen, §2.3.1, Fig. 3. Fitted to the medians per MRP class of 1146 samples of the
 * national monitoring network for manure policy (1992–2002): upper metre of groundwater under sand
 * and peat, ditch water at peat, drain water at clay. TP tends to 1.1 · MRP at high MRP and to
 * 0.1 mg P / L at MRP → 0.
 *
 * Assumption: applied to the soil solution of every layer. The report found a much higher organic
 * share in the topsoil solution of grassland, so the dissolved organic P of that route is probably
 * underestimated.
 *
 * @param ortho_p - Ortho-P in the soil solution (mg P / L).
 * @returns Total dissolved P (mg P / L).
 */
export function calculateTotalDissolvedP(ortho_p: Decimal): Decimal {
  return ortho_p
    .times(TOTAL_P_PER_ORTHO_P)
    .add(TOTAL_P_AT_ZERO_ORTHO_P.times(ortho_p.negated().exp()))
}
