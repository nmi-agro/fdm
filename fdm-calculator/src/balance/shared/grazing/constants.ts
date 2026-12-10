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
 *   1990-2023. WOT-technical report 283 (section 2.3, section 2.12, tables 2.6, 2.7, B3.4, B29.1,
 *   6.2), the same report as the N₂O factors of the nitrogen balance.
 * - De Wit, D. & W. Vervuurt (2023). Effect wijzigingen HC-waarde, C/N-org-ratio en OS-gehalte van
 *   verschillende veelgebruikte mestsoorten. WPR-OT 1044, table 22 (humification coefficients).
 * - The BAAT fertilizer catalogue of fdm-data (N working coefficient and humification coefficient
 *   of the manure of each animal group), as used for applied manure in the balances.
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
 * The group of grazing animals for each RVO animal category (`l_id_category`). It lists the same
 * grazing animals as the livestock units of RVO (`NL_RVO_CATEGORIES`: cattle and water buffalo,
 * sheep and goats, horses, ponies and donkeys, and deer); a test keeps the two lists in step.
 *
 * `null` means that the WUM calculation has no grazing factors for the category: its grazings get
 * no terms and are reported as incomplete records.
 */
export const GRAZING_ANIMAL_GROUP_BY_CATEGORY: Readonly<Record<string, GrazingAnimalGroup | null>> =
  {
    // Cattle
    rvo_100: "dairy_cow", // dairy and suckling cows
    rvo_101: "young_stock_lt1", // young stock under 1 year
    rvo_102: "young_stock_ge1", // female young stock from 1 year
    rvo_104: null, // breeding bulls: no grazing in the WUM calculation
    rvo_112: null, // white veal calves: housed
    rvo_115: null, // starter calves for rosé veal: housed
    rvo_116: null, // rosé veal calves: housed
    rvo_117: null, // rosé veal calves: housed
    rvo_120: "suckler_cow", // grazing and suckler cows
    rvo_122: null, // beef bulls: no grazing in the WUM calculation
    rvo_991: null, // water buffalo cows: no WUM factors
    rvo_992: null, // water buffalo young stock: no WUM factors
    // Sheep and goats
    rvo_550: "sheep", // ewes, including their lambs (WUM excretion per ewe)
    rvo_551: null, // meat lambs: included in the excretion per ewe (rvo_550)
    rvo_552: null, // rearing ewes, grazing and meat sheep from about 4 months: no WUM value per animal
    rvo_600: null, // goats: no grazing in the WUM calculation
    rvo_601: null,
    rvo_602: null,
    // Horses, ponies and donkeys
    rvo_943: "horse",
    rvo_941: "pony",
    rvo_961: "pony", // donkeys: the pony factors, the closest category in size
    // Deer: no WUM factors
    rvo_971: null,
    rvo_973: null,
    rvo_974: null,
    rvo_981: null,
    rvo_982: null,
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
  /** First hours on pasture of a day in which the animals eat `grassIntakeKgDmPerFirstHour`. */
  grassIntakeFirstHours: number
  /** Fresh grass eaten per hour in the first hours on pasture of a day (kg dry matter). */
  grassIntakeKgDmPerFirstHour: number
  /** Fresh grass eaten per further hour on pasture (kg dry matter). */
  grassIntakeKgDmPerHour: number
  /** Most fresh grass eaten on one day (kg dry matter); see {@link grassIntakePerDay}. */
  grassIntakeMaxKgDmPerDay: number
  /** Share of the N excreted on pasture that is total ammoniacal nitrogen (TAN), as a fraction. */
  tanShare: number
  /** Volatile solids (excreted organic matter) per animal per day (kg). */
  vsKgPerDay: number
  /**
   * Most hours on pasture that count on one day for the excretion: the hours per grazing day
   * behind `hoursOnPasture`. Recorded hours above it count as this value, so that the excretion
   * rates per hour are applied to the same day length as they were derived from. The grass eaten
   * has its own maximum per day (`grassIntakeMaxKgDmPerDay`).
   */
  maxHoursPerDay: number
}

/**
 * The defaults of one year of the WUM and NEMA publications.
 */
export interface GrazingDefaults {
  /** The year of the defaults. */
  year: number
  /** Factors per group of grazing animals. */
  groups: Readonly<Record<GrazingAnimalGroup, GrazingGroupFactors>>
  /**
   * National emission factor for NH₃ from grazing, as a fraction of TAN. Used for every field, as
   * the national factors per application method are for applied manure (no soil correction).
   */
  efNh3National: number
}

/**
 * The published figures of one year: only the values that changed since the year before. A value
 * that is not listed keeps the value of the most recent earlier year. The first year lists all
 * values.
 */
export interface GrazingYearFigures {
  /** Factors per group of grazing animals; per group only the factors that changed. */
  groups?: { readonly [G in GrazingAnimalGroup]?: Partial<GrazingGroupFactors> }
  /** National NH₃ emission factor from grazing, as a fraction of TAN. */
  efNh3National?: number
}

/**
 * Hours on pasture per year of animals that are on pasture day and night on each grazing day, as
 * the WUM calculation assumes for young stock, suckler cows and sheep (24 h per grazing day, WOT 283
 * section 2.3).
 *
 * @param grazingDays - Grazing days per year.
 * @returns The hours on pasture per year.
 */
export function hoursOnPastureDayAndNight(grazingDays: number): number {
  return grazingDays * 24
}

/**
 * Hours on pasture per year of dairy cows, from the grazing days and the share of cows and hours
 * per day of each grazing system (CBS table 3.3.3). Cows that are kept indoors count 0 hours.
 *
 * @param grazingDays - Grazing days per year.
 * @param systems - Share of the cows (fraction) and hours on pasture per day for each grazing system.
 * @returns The hours on pasture per cow per year.
 */
export function hoursOnPastureDairy(
  grazingDays: number,
  systems: readonly { share: number; hoursPerDay: number }[],
): number {
  return grazingDays * systems.reduce((sum, s) => sum + s.share * s.hoursPerDay, 0)
}

/** Hours on pasture of dairy cows on a day of day-and-night grazing in 2025 (CBS 2025, table 3.3.3). */
const DAIRY_DAY_AND_NIGHT_HOURS_2025 = 16

/** Dairy cows in 2025: 155 grazing days; 10 % day and night (16 h), 57 % limited grazing (7 h). */
const DAIRY_HOURS_ON_PASTURE_2025 = hoursOnPastureDairy(155, [
  { share: 0.1, hoursPerDay: DAIRY_DAY_AND_NIGHT_HOURS_2025 },
  { share: 0.57, hoursPerDay: 7 },
])

/** The grass intake factors of a group of grazing animals. */
type GrassIntakeFactors = Pick<
  GrazingGroupFactors,
  | "grassIntakeFirstHours"
  | "grassIntakeKgDmPerFirstHour"
  | "grassIntakeKgDmPerHour"
  | "grassIntakeMaxKgDmPerDay"
>

/**
 * Grass intake of dairy cows, the rule of the KringloopWijzer: 1 kg DM per hour in the first 2 hours
 * on pasture of a day and 0.75 kg DM per further hour, for at most 20 hours, so at most 15.5 kg DM
 * per day (Van Dijk et al. 2024, Rekenregels van de KringloopWijzer 2024, Wageningen Research report
 * WPR-1396, sections 2.2.12 and 2.2.15). The KringloopWijzer uses this rule for dairy cows only, and
 * corrects it for the milk production and breed of the cows, which the balance does not know.
 */
const DAIRY_GRASS_INTAKE: GrassIntakeFactors = {
  grassIntakeFirstHours: 2,
  grassIntakeKgDmPerFirstHour: 1,
  grassIntakeKgDmPerHour: 0.75,
  grassIntakeMaxKgDmPerDay: 2 * 1 + (20 - 2) * 0.75,
}

/**
 * Grass intake of animals that are on pasture day and night, from a published grass intake over a
 * number of grazing days: one rate per hour over 24 h a day, and at most the intake of one full day.
 *
 * @param grassIntakeKgDm - The published grass intake (kg DM) over `grazingDays`.
 * @param grazingDays - The grazing days that belong to the grass intake.
 * @returns The grass intake factors.
 */
function grassIntakeDayAndNight(grassIntakeKgDm: number, grazingDays: number): GrassIntakeFactors {
  const perHour = grassIntakeKgDm / hoursOnPastureDayAndNight(grazingDays)
  return {
    grassIntakeFirstHours: 0,
    grassIntakeKgDmPerFirstHour: perHour,
    grassIntakeKgDmPerHour: perHour,
    grassIntakeMaxKgDmPerDay: grassIntakeKgDm / grazingDays,
  }
}

/**
 * The published figures per year. To add a year when CBS and WOT publish new figures, add an entry
 * with only the values that changed, for example
 * `2026: { groups: { dairy_cow: { nOnPastureKg: …, p2o5OnPastureKg: … } } }`. The calculation uses
 * the most recent year that is not after the year of the balance (see {@link getGrazingDefaults}).
 *
 * 2025 values:
 * - N and P₂O₅ on pasture: CBS 2025, table 3.3.1 ("weideperiode").
 * - Hours on pasture: dairy cows from CBS 2025 table 3.3.3; young stock 30 and 70 grazing days × 24
 *   h (CBS 2025 table 3.3.3; the WUM assumes 24 h on pasture per grazing day, WOT 283 section 2.3);
 *   suckler cows 200 days × 24 h (period of the grazing ration, Van Bruggen & Gosseling 2019 B5.22);
 *   sheep 330 days × 24 h (B6.2); horses 50 % and ponies 60 % of the year (WOT 283 section 2.3).
 * - Grass intake: dairy cows as the KringloopWijzer counts, 1 kg DM per hour in the first 2 hours
 *   and 0.75 kg DM per further hour, at most 15.5 kg DM per day (see `DAIRY_GRASS_INTAKE`); the
 *   other groups from Van Bruggen & Gosseling 2019 (B5.7, B5.10, B5.22, B6.2, B8.2), whose feed
 *   quantities CBS still uses (CBS 2025 annex 1 lists no changes for these groups), over 24 h per
 *   grazing day.
 * - TAN share: WOT 283 table B3.4 (2023). Volatile solids: WOT 283 tables B29.1 and 6.2.
 * - NH₃ emission factor: WOT 283 table 2.6 (4.0 % of TAN, 2021–2023).
 * - Most hours per day for the excretion: dairy cows 16 h, the hours of day-and-night grazing
 *   behind their hours on pasture (CBS 2025 table 3.3.3); the other groups 24 h, as their hours on
 *   pasture count 24 h per grazing day.
 */
export const GRAZING_FIGURES_BY_YEAR: Readonly<Record<number, GrazingYearFigures>> = {
  2025: {
    groups: {
      dairy_cow: {
        hoursOnPasture: DAIRY_HOURS_ON_PASTURE_2025,
        nOnPastureKg: 14.8,
        p2o5OnPastureKg: 4.3,
        ...DAIRY_GRASS_INTAKE,
        tanShare: 0.55,
        vsKgPerDay: 4.75,
        maxHoursPerDay: DAIRY_DAY_AND_NIGHT_HOURS_2025,
      },
      young_stock_lt1: {
        hoursOnPasture: hoursOnPastureDayAndNight(30),
        nOnPastureKg: 3.5,
        p2o5OnPastureKg: 0.8,
        ...grassIntakeDayAndNight(114, 30),
        tanShare: 0.6,
        vsKgPerDay: 0.96,
        maxHoursPerDay: 24,
      },
      young_stock_ge1: {
        hoursOnPasture: hoursOnPastureDayAndNight(70),
        nOnPastureKg: 14.3,
        p2o5OnPastureKg: 4.0,
        // The grass intake of Van Bruggen & Gosseling 2019 (B5.10) belongs to 85 grazing days
        ...grassIntakeDayAndNight(700, 85),
        tanShare: 0.62,
        vsKgPerDay: 2.0,
        maxHoursPerDay: 24,
      },
      suckler_cow: {
        hoursOnPasture: hoursOnPastureDayAndNight(200),
        nOnPastureKg: 48.1,
        p2o5OnPastureKg: 14.7,
        ...grassIntakeDayAndNight(1991, 200),
        tanShare: 0.63,
        vsKgPerDay: 2.35,
        maxHoursPerDay: 24,
      },
      sheep: {
        hoursOnPasture: hoursOnPastureDayAndNight(330),
        nOnPastureKg: 12.7,
        p2o5OnPastureKg: 3.9,
        ...grassIntakeDayAndNight(550, 330),
        tanShare: 0.75,
        vsKgPerDay: 0.4,
        maxHoursPerDay: 24,
      },
      horse: {
        hoursOnPasture: 0.5 * 365 * 24,
        nOnPastureKg: 35.7,
        p2o5OnPastureKg: 13.1,
        ...grassIntakeDayAndNight(1091, 0.5 * 365),
        tanShare: 0.71,
        vsKgPerDay: 2.13,
        maxHoursPerDay: 24,
      },
      pony: {
        hoursOnPasture: 0.6 * 365 * 24,
        nOnPastureKg: 19.5,
        p2o5OnPastureKg: 6.9,
        ...grassIntakeDayAndNight(553, 0.6 * 365),
        tanShare: 0.72,
        vsKgPerDay: 0.94,
        maxHoursPerDay: 24,
      },
    },
    efNh3National: 0.04,
  },
}

const GRAZING_ANIMAL_GROUPS: readonly GrazingAnimalGroup[] = [
  "dairy_cow",
  "young_stock_lt1",
  "young_stock_ge1",
  "suckler_cow",
  "sheep",
  "horse",
  "pony",
]

/**
 * Builds the complete defaults of every year in `figures`: each year takes the values it lists and
 * keeps the other values of the year before.
 *
 * @param figures - The published figures per year (see {@link GRAZING_FIGURES_BY_YEAR}).
 * @returns The complete defaults per year.
 * @throws {Error} If the first year does not list every value.
 */
export function resolveGrazingDefaults(
  figures: Readonly<Record<number, GrazingYearFigures>>,
): Record<number, GrazingDefaults> {
  const resolved: Record<number, GrazingDefaults> = {}
  let previous: GrazingDefaults | undefined
  const years = Object.keys(figures)
    .map(Number)
    .sort((a, b) => a - b)
  for (const year of years) {
    const entry = figures[year]
    const groups = {} as Record<GrazingAnimalGroup, GrazingGroupFactors>
    for (const group of GRAZING_ANIMAL_GROUPS) {
      const factors = { ...previous?.groups[group], ...entry.groups?.[group] }
      if (!(
        factors.hoursOnPasture != null &&
        factors.nOnPastureKg != null &&
        factors.p2o5OnPastureKg != null &&
        factors.grassIntakeFirstHours != null &&
        factors.grassIntakeKgDmPerFirstHour != null &&
        factors.grassIntakeKgDmPerHour != null &&
        factors.grassIntakeMaxKgDmPerDay != null &&
        factors.tanShare != null &&
        factors.vsKgPerDay != null &&
        factors.maxHoursPerDay != null
      )) {
        throw new Error(`Grazing defaults of ${year} miss factors of ${group}`)
      }
      groups[group] = factors as GrazingGroupFactors
    }
    const efNh3National = entry.efNh3National ?? previous?.efNh3National
    if (efNh3National == null) {
      throw new Error(`Grazing defaults of ${year} miss the NH₃ emission factor`)
    }
    previous = { year, groups, efNh3National }
    resolved[year] = previous
  }
  return resolved
}

/**
 * The complete defaults per year, built from {@link GRAZING_FIGURES_BY_YEAR}.
 */
export const GRAZING_DEFAULTS_BY_YEAR: Readonly<Record<number, GrazingDefaults>> =
  resolveGrazingDefaults(GRAZING_FIGURES_BY_YEAR)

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
 * Fresh grass eaten by one animal on one day (kg DM) for the hours on pasture of that day: the
 * first hours at the rate of the first hours, the further hours at the rate per hour, and at most
 * the most grass per day. For dairy cows: 1 kg DM per hour in the first 2 hours and
 * 0.75 kg DM per further hour, at most 15.5 kg DM, as the KringloopWijzer counts.
 *
 * @param factors - The factors of the group of grazing animals.
 * @param hours - The hours on pasture of the day.
 * @returns The grass eaten (kg DM per animal per day).
 */
export function grassIntakePerDay(factors: GrassIntakeFactors, hours: number): number {
  const h = Math.max(hours, 0)
  const firstHours = Math.min(h, factors.grassIntakeFirstHours)
  const intake =
    firstHours * factors.grassIntakeKgDmPerFirstHour +
    (h - firstHours) * factors.grassIntakeKgDmPerHour
  return Math.min(intake, factors.grassIntakeMaxKgDmPerDay)
}

/**
 * Rates of one group of grazing animals per hour on pasture.
 */
export interface GrazingRatesPerHour {
  /**
   * Fresh grass eaten (kg DM per animal per further hour on pasture, after the first hours; see
   * {@link grassIntakePerDay}).
   */
  grassIntakeKgDm: number
  /** N excreted (g N per animal per hour on pasture). */
  nExcretionG: number
  /** P₂O₅ excreted (g P₂O₅ per animal per hour on pasture). */
  p2o5ExcretionG: number
}

/**
 * Converts the yearly WUM factors of a group into rates per hour on pasture. The grass eaten per
 * day follows {@link grassIntakePerDay}.
 *
 * @param factors - The WUM factors of the group.
 * @returns The rates per animal per hour on pasture.
 */
export function getGrazingRatesPerHour(factors: GrazingGroupFactors): GrazingRatesPerHour {
  return {
    grassIntakeKgDm: factors.grassIntakeKgDmPerHour,
    nExcretionG: (factors.nOnPastureKg * 1000) / factors.hoursOnPasture,
    p2o5ExcretionG: (factors.p2o5OnPastureKg * 1000) / factors.hoursOnPasture,
  }
}

/**
 * Fresh grass eaten per animal per further hour on pasture (kg DM), after the first hours of the
 * day, of a group in a year, from the defaults of that year (see {@link getGrazingDefaults} and
 * {@link grassIntakePerDay}). The grazing planner uses the intake of dairy cows, as the balances do,
 * so that both give the same intake for the same grazing hours. The choice and the range of the rate in other sources are described at
 * `GRASS_INTAKE_KG_DM_PER_HOUR` of the planner.
 *
 * @param year - The year.
 * @param group - The group of grazing animals; dairy cows by default.
 * @returns The grass intake (kg DM per animal per hour on pasture).
 */
export function getGrassIntakePerHour(
  year: number,
  group: GrazingAnimalGroup = "dairy_cow",
): number {
  return getGrazingRatesPerHour(getGrazingDefaults(year).groups[group]).grassIntakeKgDm
}

/**
 * Coefficients of the manure of one group of grazing animals, taken from the values that FDM uses
 * for applied manure, so that excreta on pasture and applied manure of the same animals are treated
 * alike.
 */
export interface GrazingManureCoefficients {
  /**
   * The BAAT catalogue product (`p_id_catalogue`) of the manure of the group, the source of
   * `nWorkingCoefficient`.
   */
  p_id_catalogue: string
  /**
   * Agronomic N working coefficient (`p_n_wc` of the catalogue product), used for the grazing supply
   * in the balance with effective nitrogen, as `p_n_wc` is for applied manure.
   */
  nWorkingCoefficient: number
  /**
   * Humification coefficient: the share of the excreted organic matter (volatile solids) that is
   * left as effective organic matter after one year.
   */
  humificationCoefficient: number
}

/**
 * Manure coefficients per group of grazing animals.
 *
 * - N working coefficient: `p_n_wc` of the BAAT product of the group: cattle slurry
 *   (`BAAT050`, 0.6), sheep manure (`BAAT053`, 0.4), horse manure (`BAAT045`, 0.4). There is no
 *   product for urine and dung on pasture; slurry is the mix of the two. The legal coefficients of
 *   RVO table 9 are for the norms only and are not used in the balance.
 * - Humification coefficient: all cattle groups (dairy cows, young stock, suckler cows) 0.45 (fresh
 *   cattle feces, WPR-OT 1044 table 22, the only value there for excreta that are not stored; not
 *   the 0.57 of stored slurry, `p_hc` of `BAAT050`); sheep 0.7 (sheep manure, WPR-OT 1044 table 22
 *   and `p_hc` of `BAAT053`); horses, ponies and donkeys 0.5 (`p_hc` of horse manure, `BAAT045`;
 *   WPR-OT 1044 gives no value for horses). Applied to the volatile solids of urine and dung
 *   together; the organic matter in urine is a small part.
 */
export const GRAZING_MANURE_COEFFICIENTS_BY_GROUP: Readonly<
  Record<GrazingAnimalGroup, GrazingManureCoefficients>
> = {
  dairy_cow: { p_id_catalogue: "BAAT050", nWorkingCoefficient: 0.6, humificationCoefficient: 0.45 },
  young_stock_lt1: {
    p_id_catalogue: "BAAT050",
    nWorkingCoefficient: 0.6,
    humificationCoefficient: 0.45,
  },
  young_stock_ge1: {
    p_id_catalogue: "BAAT050",
    nWorkingCoefficient: 0.6,
    humificationCoefficient: 0.45,
  },
  suckler_cow: {
    p_id_catalogue: "BAAT050",
    nWorkingCoefficient: 0.6,
    humificationCoefficient: 0.45,
  },
  sheep: { p_id_catalogue: "BAAT053", nWorkingCoefficient: 0.4, humificationCoefficient: 0.7 },
  horse: { p_id_catalogue: "BAAT045", nWorkingCoefficient: 0.4, humificationCoefficient: 0.5 },
  pony: { p_id_catalogue: "BAAT045", nWorkingCoefficient: 0.4, humificationCoefficient: 0.5 },
}
