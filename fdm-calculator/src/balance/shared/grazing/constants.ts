/**
 * Default values for the grazing terms of the nitrogen, phosphate and organic matter balances.
 *
 * Excretion, grass intake and the share of total ammoniacal nitrogen (TAN) come from the national
 * calculation of manure and minerals by the working group on uniform calculation of manure and
 * mineral figures (WUM), as published by Statistics Netherlands (CBS). The emission factors follow
 * the Dutch National Emission Model for Agriculture (NEMA).
 *
 * References:
 * - CBS (2026). Dierlijke mest en mineralen 2025, chapter 3 (tables 3.3.1, 3.3.2 and 3.3.3) and
 *   annex 1.
 * - Van Bruggen, C. & M. Gosseling (2019). Dierlijke mest en mineralen 1990–2018. CBS, annexes B5.7,
 *   B5.10, B5.22, B6.2 and B8.2.
 * - Van der Most, M. et al. (2025). Emissies naar lucht uit de landbouw berekend met NEMA voor
 *   1990-2023. WOT-technical report 283 (section 2.3, section 2.12, tables 2.6, B3.4, B29.1, 6.2).
 * - Van der Zee, T.C. et al. (2024). Methodology for the calculation of emissions from agriculture
 *   using the National Emission Model for Agriculture (NEMA). RIVM report 2024-0015 (section 10.6.3,
 *   equations 10.8 and 10.9).
 * - De Wit, J. & A. Vervuurt (2023). WPR-OT 1044, table 22 (humification coefficient of dung).
 */

/**
 * Groups of grazing animals with their own WUM factors.
 */
export type GrazingAnimalGroup =
  | "dairy_cow"
  | "young_stock_lt1"
  | "young_stock_ge1"
  | "suckler_cow"
  | "sheep"
  | "horse"
  | "pony"

/**
 * The group of grazing animals for each RVO animal category (`l_id_category`).
 *
 * Categories without a group get no grazing terms and are reported as incomplete records:
 * - `rvo_551` (meat lambs): the lambs are included in the excretion per ewe (`rvo_550`).
 * - `rvo_552` (rearing ewes, grazing and meat sheep from about 4 months): no WUM value per animal.
 * - breeding bulls, veal calves, beef bulls and goats: no grazing in the WUM calculation.
 *
 * Donkeys (`rvo_961`) use the pony factors, the closest category in size.
 */
export const GRAZING_ANIMAL_GROUP_BY_CATEGORY: Readonly<Record<string, GrazingAnimalGroup>> = {
  rvo_100: "dairy_cow",
  rvo_101: "young_stock_lt1",
  rvo_102: "young_stock_ge1",
  rvo_120: "suckler_cow",
  rvo_550: "sheep",
  rvo_943: "horse",
  rvo_941: "pony",
  rvo_961: "pony",
}

/**
 * WUM factors of one group of grazing animals, per animal. The rates per hour on pasture are the
 * published amounts divided by the published hours on pasture.
 */
export interface GrazingGroupFactors {
  /** Hours on pasture per animal per year, as assumed in the WUM calculation. */
  hoursOnPasture: number
  /** N excreted on pasture per animal per year (kg N). */
  nOnPastureKg: number
  /** P₂O₅ excreted on pasture per animal per year (kg P₂O₅). */
  p2o5OnPastureKg: number
  /** Fresh grass eaten on pasture (kg dry matter) in the period of `grassIntakeHours`. */
  grassIntakeKgDm: number
  /** Hours on pasture that belong to `grassIntakeKgDm`. */
  grassIntakeHours: number
  /** Share of the N excreted on pasture that is total ammoniacal nitrogen (TAN), as a fraction. */
  tanShare: number
  /** Volatile solids (excreted organic matter) per animal per day (kg). */
  vsKgPerDay: number
}

/**
 * The defaults of one year of the WUM and NEMA publications.
 */
export interface GrazingDefaults {
  /** The year of the defaults. */
  year: number
  /** Factors per group of grazing animals. */
  groups: Readonly<Record<GrazingAnimalGroup, GrazingGroupFactors>>
  /** National emission factor for NH₃ from grazing, as a fraction of TAN. */
  efNh3National: number
}

/** Dairy cows: 155 grazing days; 10 % day-and-night grazing (16 h) and 57 % limited grazing (7 h). */
const DAIRY_HOURS_ON_PASTURE_2025 = 155 * (0.1 * 16 + 0.57 * 7)

/**
 * Defaults per year. Add a new year when CBS and WOT publish new figures; the calculation uses the
 * most recent year that is not after the year of the balance.
 *
 * 2025 values:
 * - N and P₂O₅ on pasture: CBS 2025, table 3.3.1 ("weideperiode").
 * - Hours on pasture: dairy cows from CBS 2025 table 3.3.3; young stock 30 and 70 grazing days × 24
 *   h (CBS 2025 table 3.3.3; the WUM assumes 24 h on pasture per grazing day, WOT 283 section 2.3);
 *   suckler cows 200 days × 24 h (period of the grazing ration, Van Bruggen & Gosseling 2019 B5.22);
 *   sheep 330 days × 24 h (B6.2); horses 50 % and ponies 60 % of the year (WOT 283 section 2.3).
 * - Grass intake: dairy cows 651 kg DM per year (CBS 2025 table 3.3.2); the other groups from
 *   Van Bruggen & Gosseling 2019 (B5.7, B5.10, B5.22, B6.2, B8.2), whose feed quantities CBS still
 *   uses (CBS 2025 annex 1 lists no changes for these groups).
 * - TAN share: WOT 283 table B3.4 (2023). Volatile solids: WOT 283 tables B29.1 and 6.2.
 * - NH₃ emission factor: WOT 283 table 2.6 (4,0 % of TAN, 2021–2023).
 */
export const GRAZING_DEFAULTS_BY_YEAR: Readonly<Record<number, GrazingDefaults>> = {
  2025: {
    year: 2025,
    groups: {
      dairy_cow: {
        hoursOnPasture: DAIRY_HOURS_ON_PASTURE_2025,
        nOnPastureKg: 14.8,
        p2o5OnPastureKg: 4.3,
        grassIntakeKgDm: 651,
        grassIntakeHours: DAIRY_HOURS_ON_PASTURE_2025,
        tanShare: 0.55,
        vsKgPerDay: 4.75,
      },
      young_stock_lt1: {
        hoursOnPasture: 30 * 24,
        nOnPastureKg: 3.5,
        p2o5OnPastureKg: 0.8,
        grassIntakeKgDm: 114,
        grassIntakeHours: 30 * 24,
        tanShare: 0.6,
        vsKgPerDay: 0.96,
      },
      young_stock_ge1: {
        hoursOnPasture: 70 * 24,
        nOnPastureKg: 14.3,
        p2o5OnPastureKg: 4.0,
        grassIntakeKgDm: 700,
        grassIntakeHours: 85 * 24,
        tanShare: 0.62,
        vsKgPerDay: 2.0,
      },
      suckler_cow: {
        hoursOnPasture: 200 * 24,
        nOnPastureKg: 48.1,
        p2o5OnPastureKg: 14.7,
        grassIntakeKgDm: 1991,
        grassIntakeHours: 200 * 24,
        tanShare: 0.63,
        vsKgPerDay: 2.35,
      },
      sheep: {
        hoursOnPasture: 330 * 24,
        nOnPastureKg: 12.7,
        p2o5OnPastureKg: 3.9,
        grassIntakeKgDm: 550,
        grassIntakeHours: 330 * 24,
        tanShare: 0.75,
        vsKgPerDay: 0.4,
      },
      horse: {
        hoursOnPasture: 0.5 * 365 * 24,
        nOnPastureKg: 35.7,
        p2o5OnPastureKg: 13.1,
        grassIntakeKgDm: 1091,
        grassIntakeHours: 0.5 * 365 * 24,
        tanShare: 0.71,
        vsKgPerDay: 2.13,
      },
      pony: {
        hoursOnPasture: 0.6 * 365 * 24,
        nOnPastureKg: 19.5,
        p2o5OnPastureKg: 6.9,
        grassIntakeKgDm: 553,
        grassIntakeHours: 0.6 * 365 * 24,
        tanShare: 0.72,
        vsKgPerDay: 0.94,
      },
    },
    efNh3National: 0.04,
  },
}

/**
 * Returns the defaults of the most recent year that is not after `year`; for a year before the
 * oldest defaults, the oldest defaults.
 *
 * @param year - The year of the balance.
 * @returns The defaults to use.
 */
export function getGrazingDefaults(year: number): GrazingDefaults {
  const years = Object.keys(GRAZING_DEFAULTS_BY_YEAR)
    .map(Number)
    .sort((a, b) => a - b)
  const chosen = years.filter((y) => y <= year).pop() ?? years[0]
  return GRAZING_DEFAULTS_BY_YEAR[chosen]
}

/**
 * Rates of one group of grazing animals per hour on pasture.
 */
export interface GrazingRatesPerHour {
  /** Fresh grass eaten (kg DM per animal per hour on pasture). */
  grassIntakeKgDm: number
  /** N excreted (g N per animal per hour on pasture). */
  nExcretionG: number
  /** P₂O₅ excreted (g P₂O₅ per animal per hour on pasture). */
  p2o5ExcretionG: number
}

/**
 * Converts the yearly WUM factors of a group into rates per hour on pasture.
 *
 * @param factors - The WUM factors of the group.
 * @returns The rates per animal per hour on pasture.
 */
export function getGrazingRatesPerHour(factors: GrazingGroupFactors): GrazingRatesPerHour {
  return {
    grassIntakeKgDm: factors.grassIntakeKgDm / factors.grassIntakeHours,
    nExcretionG: (factors.nOnPastureKg * 1000) / factors.hoursOnPasture,
    p2o5ExcretionG: (factors.p2o5OnPastureKg * 1000) / factors.hoursOnPasture,
  }
}

/**
 * Humification coefficient of dung: the share of the excreted organic matter that is left as
 * effective organic matter after one year (WPR-OT 1044, table 22).
 */
export const HUMIFICATION_COEFFICIENT_DUNG = 0.45

/**
 * N content of the ration (g N/kg DM) from which NEMA equation 10.9 raises the NH₃ emission factor.
 */
export const NH3_N_RATION_THRESHOLD_G_KG_DM = 28

/**
 * Reference CEC (mmol+/kg) of the CEC correction: the soil of the grazing measurements of Bussink
 * (1996), where the correction is 1.
 */
export const NH3_CEC_REFERENCE_MMOL_KG = 280

/**
 * National soil weighting of the CEC correction in NEMA's emission factor for grazing: grassland
 * area on peat (15 %), sand (47 %) and clay and loess (39 %), with CEC corrections of 0,9, 1,8 and
 * 1,4 (NEMA section 10.6.3). The shares add up to 101 % and are normalised.
 */
export const NH3_NATIONAL_SOIL_WEIGHTING = (0.15 * 0.9 + 0.47 * 1.8 + 0.39 * 1.4) / 1.01
