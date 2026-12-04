import Decimal from "decimal.js"
import {
  getGrazingDefaults,
  NH3_CEC_REFERENCE_MMOL_KG,
  NH3_N_RATION_THRESHOLD_G_KG_DM,
  NH3_NATIONAL_SOIL_WEIGHTING,
} from "./constants"

/**
 * Input for {@link getGrazingAmmoniaEmissionFactor}.
 */
export interface GrazingAmmoniaFactorInput {
  /** The year of the balance; selects the national emission factor. */
  year: number
  /**
   * Average N content of the ration in the grazing season (g N/kg dry matter) of the farm. Without
   * it, the national emission factor is used.
   */
  n_ration_g_kg_dm?: number | null
  /** Cation exchange capacity of the field (mmol+/kg). Without it, no CEC correction is applied. */
  a_cec_co?: number | null
}

/**
 * Why the emission factor of a field is not the regular result of the CEC correction.
 *
 * - `cec_missing`: the field has no CEC; the national emission factor is used.
 * - `cec_above_zero_point`: the CEC is so high that the correction is 0 or below; the emission is 0.
 */
export type GrazingAmmoniaFlag = "cec_missing" | "cec_above_zero_point"

/**
 * Result of {@link getGrazingAmmoniaEmissionFactor}.
 */
export interface GrazingAmmoniaFactor {
  /** Emission factor as a fraction of the TAN excreted on pasture. */
  factor: Decimal
  /** Set when the field factor is not the regular CEC-corrected value. */
  flag?: GrazingAmmoniaFlag
}

/**
 * Emission factor for NH₃ from grazing (NEMA equation 10.9), as a fraction of TAN.
 *
 * - N content of the ration below 28 g N/kg DM: 4,0 %.
 * - From 28 g N/kg DM: 1,98 × 10⁻⁵ × N^3,664 %.
 *
 * @param n_ration_g_kg_dm - Average N content of the ration in the grazing season (g N/kg DM).
 * @returns The emission factor as a fraction of TAN.
 */
export function calculateAmmoniaFactorFromRation(n_ration_g_kg_dm: number): Decimal {
  if (n_ration_g_kg_dm < NH3_N_RATION_THRESHOLD_G_KG_DM) {
    return new Decimal(0.04)
  }
  return new Decimal(1.98e-5).times(new Decimal(n_ration_g_kg_dm).pow(3.664)).dividedBy(100)
}

/**
 * CEC correction of the NH₃ emission from urine (NEMA equation 10.8, Bussink 1996):
 * (7,71 − 0,02793 × (CEC − 280)) / 7,71. It is 1 at CEC 280 mmol+/kg, higher on soils with a lower
 * CEC and 0 at about 556 mmol+/kg.
 *
 * @param a_cec_co - Cation exchange capacity (mmol+/kg).
 * @returns The correction factor; negative above about 556 mmol+/kg.
 */
export function calculateAmmoniaCecCorrection(a_cec_co: number): Decimal {
  return new Decimal(7.71)
    .minus(new Decimal(0.02793).times(a_cec_co - NH3_CEC_REFERENCE_MMOL_KG))
    .dividedBy(7.71)
}

/**
 * Emission factor for NH₃ from urine and dung on the pasture of one field, as a fraction of TAN:
 *
 * EF_field = max(0, EF_national ÷ W × CEC correction of the field)
 *
 * - EF_national: the national factor of the year (WOT 283 table 2.6), or NEMA equation 10.9 with the
 *   farm's N content of the ration when it is known.
 * - W: NEMA's national soil weighting of the CEC correction (1,51), which is already in EF_national;
 *   dividing by it and multiplying by the field's CEC correction replaces the national mix of soils
 *   by the soil of the field.
 *
 * Simplification: weather, urine-patch size, sward management and fertilization level are not
 * included, and the CEC correction is applied to all grazing animals. NEMA gives the grazing
 * emission factor an uncertainty of 100 %.
 *
 * @param input - Year, N content of the ration and CEC of the field.
 * @returns The emission factor and, when applicable, why it is not the regular field value.
 */
export function getGrazingAmmoniaEmissionFactor(
  input: GrazingAmmoniaFactorInput,
): GrazingAmmoniaFactor {
  const efNational =
    input.n_ration_g_kg_dm != null
      ? calculateAmmoniaFactorFromRation(input.n_ration_g_kg_dm)
      : new Decimal(getGrazingDefaults(input.year).efNh3National)

  if (input.a_cec_co == null) {
    return { factor: efNational, flag: "cec_missing" }
  }

  const correction = calculateAmmoniaCecCorrection(input.a_cec_co)
  if (correction.lte(0)) {
    return { factor: new Decimal(0), flag: "cec_above_zero_point" }
  }
  return { factor: efNational.dividedBy(NH3_NATIONAL_SOIL_WEIGHTING).times(correction) }
}
