import type { SoilAnalysis } from "@nmi-agro/fdm-core"

/**
 * Soil-type parameters of the phosphate balance prototype, per agronomic soil type.
 *
 * - `alpha_max`: maximum saturation factor in `PSC = alpha_max · (Fe-ox + Al-ox)`. Fixed at 0.5 for all
 *   soils, the Dutch calibration (Breeuwsma & da Silva, 1992; Schoumans & Chardon, 2015) that the PSD
 *   thresholds were derived with. Soil-specific ranges are still to be decided.
 * - `beta_max`: scaling factor of the Langmuir sorption maximum used for the environmental PSD threshold
 *   (van Doorn, 2026, Eq. 5.5): 0.167, and 0.125 for peat (Schoumans & Chardon, 2015).
 * - `p_al_buffer`: kg P2O5 / ha needed to change P-AL by 1 mg P2O5 / 100 g in the arable layer
 *   (0–25 cm), with its range: 65 on sand, 50 on clay and loess, 45 on peat. An assumption: no
 *   published source gives these values. They reproduce the P-AL decline measured in a long-term
 *   trial on sand (−0.95 predicted, −1.0 P-AL per year measured), while the repair formula of the
 *   Handboek Bodem en Bemesting (26.24 for all soils) would predict −2.4. No buffer is known for
 *   grassland or for P-CaCl2.
 * - `fixation`: kg P2O5 / ha / year that becomes unavailable at a balanced supply: 20 on mineral soils
 *   (Handboek Bodem en Bemesting, which gives no source; its Pw page gives 5–20 kg as unavoidable
 *   loss), not set for peat. It is one net constant from long-term trials: the surplus that kept the
 *   P status level, such as 20 kg P2O5 / ha / year on the grassland trials of Soerendonk (sand) and
 *   Zegveld (peat) and about 40 on Heino (sand) (Ehlert et al. 2018, p. 36), and 10–20 kg at a
 *   sufficient P status on arable land (Ehlert & Dekker 2008). It covers the conversion into forms
 *   that P-AL and Pw do not extract, organic P, transport to deeper layers, and leaching and runoff
 *   (Ehlert & Dekker 2008; van Rotterdam et al. 2021, p. 4 and 30). On four of the grassland
 *   trials, the leaching from the root zone (0–30 cm) over 1997–2004 was 1.0–11.4 kg P2O5 / ha / year
 *   (0.4–5.0 kg P), calculated as SWAP water fluxes times measured soil-solution concentrations,
 *   and the same at a balanced and a surplus supply except on peat (Ehlert et al. 2018, p. 48–49,
 *   after Van Middelkoop et al. 2007). Limits: one value for all mineral fields, tied to the P-AL
 *   test and the trial depth, and it cannot be split into its processes. The PLEASE leaching of the
 *   field is part of the balance as well, so it overlaps with the leaching part of the fixation.
 *   The overlap is documented, not corrected.
 *
 *   Sources: Ehlert, P.A.I. & Dekker, P.H.M. (2008). Veeljarige effecten van evenwichtsbemesting.
 *   Informatieblad Mineralen en Milieukwaliteit BO-05-17, Wageningen UR. Ehlert, P., van
 *   Middelkoop, J., Regelink, I., de Haan, J. & van Geel, W. (2018). Veeljarige
 *   fosfaatveldproeven op gras- en bouwland; Syntheserapport. Wageningen Environmental Research,
 *   Rapport 2906. van Middelkoop, J.C., van der Salm, C., Ehlert, P.A.I., André, G., Oudendag, D. &
 *   Pleijter, M. (2007). Effecten van fosfaat- en stikstofoverschotten op grasland II. Animal
 *   Sciences Group, Rapport 68. van Rotterdam, D., Vervuurt, W., van Geel, W., Bussink, D.W., Brinks,
 *   H. & de Haan, J. (2021). Fosfaatvoorziening aardappel. Nutriënten Management Instituut,
 *   Rapport 1777.N.20.
 * - Fallback bulk density (indicative, Chardon et al. 2007), used only when a field has no data of
 *   its own. There are no fallback values for Fe-ox and Al-ox: they come from a soil analysis or
 *   from the NMI BodemSchat estimate of the location.
 */
export interface PhosphateSoilTypeParameters {
  /** Maximum saturation factor (-) */
  alpha_max: number
  /** Scaling factor of the Langmuir sorption maximum (-) */
  beta_max: number
  /** kg P2O5 / ha per P-AL unit in 0–25 cm: [central, low, high] */
  p_al_buffer: [number, number, number]
  /** kg P2O5 / ha / year fixed at a balanced supply */
  fixation: number
  /** Whether the oxalate-based PSD is considered meaningful for this soil type */
  psd_valid: boolean
  /** Fallback bulk density (g/cm³) */
  a_density_sa_default: number
  /** Short explanation for the discussion and the UI; shown as a warning when relevant */
  note: string | null
}

type SoilType = NonNullable<SoilAnalysis["b_soiltype_agr"]>

type SoilUnitDefaults = Pick<PhosphateSoilTypeParameters, "a_density_sa_default">
const SAND: SoilUnitDefaults = { a_density_sa_default: 1.35 }
const PEATY: SoilUnitDefaults = { a_density_sa_default: 1.1 }
const CLAY: SoilUnitDefaults = { a_density_sa_default: 1.3 }
const MINERAL = { alpha_max: 0.5, beta_max: 0.167, fixation: 20, psd_valid: true }

/**
 * Table of the soil-type parameters per `b_soiltype_agr`; see `PhosphateSoilTypeParameters` for the
 * source or the reason of each value.
 */
export const phosphateSoilTypeParameters: Record<SoilType, PhosphateSoilTypeParameters> = {
  dekzand: {
    ...MINERAL,
    ...SAND,
    p_al_buffer: [65, 60, 70],
    note: null,
  },
  duinzand: {
    ...MINERAL,
    ...SAND,
    psd_valid: false,
    p_al_buffer: [65, 60, 70],
    note: "Kalkrijk zand: fosfaat is vooral aan kalk gebonden, de fosfaatverzadigingsgraad is hier weinig betrouwbaar.",
  },
  dalgrond: {
    ...MINERAL,
    ...PEATY,
    p_al_buffer: [65, 60, 70],
    note: "Dalgrond (voormalig veen): oxalaat lost ook organisch gebonden ijzer en aluminium op en de kaartschatting van Fe-ox en Al-ox is hier het minst zeker; de fosfaatverzadigingsgraad is waarschijnlijk onderschat.",
  },
  moerige_klei: {
    ...MINERAL,
    ...PEATY,
    p_al_buffer: [50, 50, 50],
    note: "Moerige klei: oxalaat lost ook organisch gebonden ijzer en aluminium op; de fosfaatverzadigingsgraad is waarschijnlijk onderschat.",
  },
  zeeklei: {
    ...MINERAL,
    ...CLAY,
    p_al_buffer: [50, 50, 50],
    note: "Zeeklei is vaak kalkrijk: de oxalaatextractie lost dan calciumfosfaat op, de fosfaatverzadigingsgraad kan overschat zijn.",
  },
  rivierklei: {
    ...MINERAL,
    ...CLAY,
    p_al_buffer: [50, 50, 50],
    note: null,
  },
  maasklei: {
    ...MINERAL,
    ...CLAY,
    p_al_buffer: [50, 50, 50],
    note: null,
  },
  loess: {
    ...MINERAL,
    p_al_buffer: [50, 50, 50],
    a_density_sa_default: 1.35,
    note: null,
  },
  veen: {
    alpha_max: 0.5,
    beta_max: 0.125,
    fixation: 0,
    psd_valid: true,
    p_al_buffer: [45, 40, 50],
    a_density_sa_default: 0.6,
    note: "Veen: oxalaat lost ook organisch gebonden ijzer en aluminium op, de fosfaatverzadigingsgraad is waarschijnlijk onderschat.",
  },
}

/** Parameters used when the soil type is unknown: those of non-calcareous sand. */
export const phosphateSoilTypeParametersUnknown: PhosphateSoilTypeParameters = {
  ...phosphateSoilTypeParameters.dekzand,
  note: "Grondsoort onbekend: de waarden van dekzand zijn gebruikt.",
}

/**
 * Returns the soil-type parameters, or those for an unknown soil type.
 *
 * @param b_soiltype_agr - The agronomic soil type of the field.
 * @returns The soil-type parameters.
 */
export function getPhosphateSoilTypeParameters(
  b_soiltype_agr: SoilAnalysis["b_soiltype_agr"] | undefined,
): PhosphateSoilTypeParameters {
  return b_soiltype_agr
    ? (phosphateSoilTypeParameters[b_soiltype_agr] ?? phosphateSoilTypeParametersUnknown)
    : phosphateSoilTypeParametersUnknown
}

type GroundwaterClass = NonNullable<SoilAnalysis["b_gwl_class"]>

/** Upper bound used for open-ended GHG ranges (e.g. "> 140 cm") in the groundwater class table. */
const GHG_OPEN_ENDED = 300

/**
 * Range of the mean highest groundwater level (GHG, cm below surface) per groundwater class (Gt),
 * following the definitions of the Dutch groundwater classes. An open-ended range ("> 25 cm") has
 * the maximum 300.
 */
export const ghgRangePerGroundwaterClass: Record<GroundwaterClass, { min: number; max: number }> = {
  I: { min: 0, max: 20 },
  Ia: { min: 0, max: 25 },
  Ic: { min: 25, max: GHG_OPEN_ENDED },
  II: { min: 0, max: 30 },
  IIa: { min: 0, max: 25 },
  IIb: { min: 25, max: 40 },
  IIc: { min: 40, max: GHG_OPEN_ENDED },
  III: { min: 0, max: 40 },
  IIIa: { min: 0, max: 25 },
  IIIb: { min: 25, max: 40 },
  IV: { min: 40, max: 80 },
  IVu: { min: 40, max: 80 },
  IVc: { min: 80, max: GHG_OPEN_ENDED },
  V: { min: 0, max: 40 },
  sV: { min: 0, max: 40 },
  sVb: { min: 25, max: 40 },
  Va: { min: 0, max: 25 },
  Vao: { min: 0, max: 25 },
  Vad: { min: 0, max: 25 },
  Vb: { min: 25, max: 40 },
  Vbo: { min: 25, max: 40 },
  Vbd: { min: 25, max: 40 },
  VI: { min: 40, max: 80 },
  VIo: { min: 40, max: 80 },
  VId: { min: 40, max: 80 },
  VII: { min: 80, max: 140 },
  VIIo: { min: 80, max: 140 },
  VIId: { min: 80, max: 140 },
  VIII: { min: 140, max: GHG_OPEN_ENDED },
  VIIIo: { min: 140, max: GHG_OPEN_ENDED },
  VIIId: { min: 140, max: GHG_OPEN_ENDED },
}

/**
 * Mean highest groundwater level (GHG, cm below surface) per groundwater class (Gt), used for the
 * environmental PSD threshold when the field has no GHG from the NMI estimate, and for the leaching
 * groundwater factor. Derived from the ranges in `ghgRangePerGroundwaterClass`: the middle of a
 * closed range, and the lower bound of an open-ended range (the shallowest level of the class, so
 * the strictest threshold).
 */
export const ghgPerGroundwaterClass = Object.fromEntries(
  Object.entries(ghgRangePerGroundwaterClass).map(([gt, { min, max }]) => [
    gt,
    max >= GHG_OPEN_ENDED ? min : (min + max) / 2,
  ]),
) as Record<GroundwaterClass, number>
