/**
 * Default values for the grazing terms of the nitrogen, phosphate and organic matter balances, per
 * RVO animal category.
 *
 * The values follow the calculation rules of the KringloopWijzer 2026: fixed excretion, share of
 * total ammoniacal nitrogen (TAN) and feed intake per animal for the grazing animals other than
 * dairy cattle, the grass intake of dairy cows, the content of fresh grass and the coefficients of
 * pasture manure. The KringloopWijzer calculates the excretion of dairy cows and their young stock
 * per farm from the feed and the milk production, which the balance does not have; for these
 * categories the excretion on pasture comes from the national calculation of manure and minerals
 * by the working group on uniform calculation of manure and mineral figures (WUM), as published by
 * Statistics Netherlands (CBS). The emission factors follow the Dutch National Emission Model for
 * Agriculture (NEMA).
 *
 * References:
 * - CBS (2026). Dierlijke mest en mineralen 2025, chapter 3 (tables 3.3.1 and 3.3.3).
 * - Van Bruggen, C. & M. Gosseling (2019). Dierlijke mest en mineralen 1990–2018. CBS, annexes B5.7
 *   and B5.10 (grass intake of young stock, still used by CBS).
 * - Van der Most, M. et al. (2025). Emissies naar lucht uit de landbouw berekend met NEMA voor
 *   1990-2023. WOT-technical report 283 (section 2.3, table B3.4), the same report as the N₂O
 *   factors of the nitrogen balance.
 * - Van Dijk, W. et al. (2004). Onderbouwing N-werkingscoëfficiënt organische mest. PPO report 337,
 *   chapter 5 (N working coefficient of pasture manure).
 * - Van Dijk, W. et al. (2026). Rekenregels van de KringloopWijzer 2026. Wageningen Research report
 *   WPR-1591, https://doi.org/10.18174/720582: sections 2.2.9, 2.2.12, 2.2.15 and 3.2.3.1 (grass
 *   intake and hours of dairy cows, fresh grass), tables 2.3, 2.6 and 3.1 and sections 2.2.17,
 *   3.2.2.2 and 3.2.3.2 (other grazing animals), section 3.2.8 (NH₃ from grazing) and table 6.22
 *   (organic matter of pasture manure).
 */

/**
 * Factors of one RVO animal category, per animal. The excretion per hour on pasture is the
 * excretion divided by the hours it belongs to.
 */
export interface GrazingCategoryFactors {
  /** The hours in which `l_excreting_n` and `l_excreting_p` are excreted. */
  l_excreting_hours: number
  /** N excreted in `l_excreting_hours` hours (kg N per animal). */
  l_excreting_n: number
  /** P₂O₅ excreted in `l_excreting_hours` hours (kg P₂O₅ per animal). */
  l_excreting_p: number
  /** First hours on pasture of a day in which the animals eat `l_grazing_intake_dm_first`. */
  l_grazing_intake_hours_first: number
  /** Fresh grass eaten per hour in the first hours on pasture of a day (kg dry matter). */
  l_grazing_intake_dm_first: number
  /** Fresh grass eaten per further hour on pasture (kg dry matter). */
  l_grazing_intake_dm: number
  /** Most fresh grass eaten on one day (kg dry matter); see {@link grassIntakePerDay}. */
  l_grazing_intake_dm_max: number
  /** Share of the N excreted on pasture that is total ammoniacal nitrogen (TAN), as a fraction. */
  l_excreting_tan_fr: number
  /**
   * Most hours on pasture that count on one day for the excretion. Recorded hours above it count
   * as this value. For dairy cows the 20 hours of unlimited grazing in the KringloopWijzer, the
   * same hours as their grass intake rule; 24 hours for the other categories. The grass eaten has
   * its own maximum per day (`l_grazing_intake_dm_max`).
   */
  l_grazing_hours_max: number
}

/**
 * The defaults of one year.
 */
export interface GrazingDefaults {
  /** The year of the defaults. */
  year: number
  /** Factors per RVO animal category (`l_id_category`). A category without factors gets no terms. */
  categories: Readonly<Record<string, GrazingCategoryFactors>>
  /** N content of the fresh grass that grazing animals eat (g N per kg dry matter). */
  b_lu_n_grazed: number
  /** P₂O₅ content of the fresh grass that grazing animals eat (g P₂O₅ per kg dry matter). */
  b_lu_p_grazed: number
  /**
   * National emission factor for NH₃ from grazing, as a fraction of TAN. Used for every field, as
   * the national factors per application method are for applied manure (no soil correction).
   */
  l_grazing_ef_nh3: number
}

/**
 * The published figures of one year: only the values that changed since the year before. A value
 * that is not listed keeps the value of the most recent earlier year. The first year lists all
 * values and all categories; a later year cannot add a category.
 */
export interface GrazingYearFigures {
  /** Factors per RVO animal category; per category only the factors that changed. */
  categories?: { readonly [category: string]: Partial<GrazingCategoryFactors> }
  /** N content of fresh grass (g N per kg dry matter). */
  b_lu_n_grazed?: number
  /** P₂O₅ content of fresh grass (g P₂O₅ per kg dry matter). */
  b_lu_p_grazed?: number
  /** National NH₃ emission factor from grazing, as a fraction of TAN. */
  l_grazing_ef_nh3?: number
}

/**
 * Hours on pasture per year of dairy cows, from the grazing days and the share of cows and hours
 * per day of each grazing system (CBS table 3.3.3). Cows that are kept indoors count 0 hours.
 *
 * @param grazingDays - Grazing days per year.
 * @param systems - Share of the cows (fraction) and hours on pasture per day for each grazing system.
 * @returns The hours on pasture per cow per year.
 */
function hoursOnPastureDairy(
  grazingDays: number,
  systems: readonly { share: number; hoursPerDay: number }[],
): number {
  return grazingDays * systems.reduce((sum, s) => sum + s.share * s.hoursPerDay, 0)
}

/** Hours on pasture of dairy cows on a day of day-and-night grazing in 2025 (CBS 2025, table 3.3.3). */
const DAIRY_DAY_AND_NIGHT_HOURS_2025 = 16

/**
 * Most hours on pasture per day that count for the excretion of dairy cows: unlimited grazing
 * (day and night) lasts 10–20 hours in the KringloopWijzer, which puts the share U/24 of a day's
 * excretion on the pasture for U hours of grazing (WPR-1591, sections 2.2.9 and 3.2.3.1). The
 * excretion per hour of the WUM figures is about 1/24 of the excretion per day, so the same rule.
 */
const DAIRY_MAX_HOURS_PER_DAY = 20

/** Dairy cows in 2025: 155 grazing days; 10 % day and night (16 h), 57 % limited grazing (7 h). */
const DAIRY_HOURS_ON_PASTURE_2025 = hoursOnPastureDairy(155, [
  { share: 0.1, hoursPerDay: DAIRY_DAY_AND_NIGHT_HOURS_2025 },
  { share: 0.57, hoursPerDay: 7 },
])

/** Hours in a year: the excretion of the KringloopWijzer is per animal present all year. */
const HOURS_PER_YEAR = 365 * 24

/**
 * Feeding value of fresh production grass in the KringloopWijzer 2026: 943 VEM2022 per kg dry
 * matter (WPR-1591, section 2.2.15). Converts the feed intake of the other grazing animals into
 * kg dry matter of grass.
 */
export const KLW_FRESH_GRASS_VEM2022_PER_KG_DM = 943

/** The grass intake factors of an animal category. */
type GrassIntakeFactors = Pick<
  GrazingCategoryFactors,
  | "l_grazing_intake_hours_first"
  | "l_grazing_intake_dm_first"
  | "l_grazing_intake_dm"
  | "l_grazing_intake_dm_max"
>

/**
 * Grass intake of dairy cows, the rule of the KringloopWijzer: 1 kg DM per hour in the first 2 hours
 * on pasture of a day and 0.75 kg DM per further hour, for at most 20 hours, so at most 15.5 kg DM
 * per day (Van Dijk et al. 2026, Rekenregels van de KringloopWijzer 2026, Wageningen Research report
 * WPR-1591, sections 2.2.12 and 2.2.15). The KringloopWijzer uses this rule for dairy cows only, and
 * corrects it for the milk production, the breed and automatic milking of the cows, which the
 * balance does not know.
 */
const DAIRY_GRASS_INTAKE: GrassIntakeFactors = {
  l_grazing_intake_hours_first: 2,
  l_grazing_intake_dm_first: 1,
  l_grazing_intake_dm: 0.75,
  l_grazing_intake_dm_max: 2 * 1 + (20 - 2) * 0.75,
}

/**
 * Grass intake of animals that graze the whole day on a grazing day: one rate per hour over 24 h,
 * and at most the intake of one full day.
 *
 * @param kgDmPerDay - The grass eaten on a full grazing day (kg DM).
 * @returns The grass intake factors.
 */
function grassIntakeOfFullDays(kgDmPerDay: number): GrassIntakeFactors {
  return {
    l_grazing_intake_hours_first: 0,
    l_grazing_intake_dm_first: kgDmPerDay / 24,
    l_grazing_intake_dm: kgDmPerDay / 24,
    l_grazing_intake_dm_max: kgDmPerDay,
  }
}

/**
 * Factors of a grazing animal other than dairy cattle, from the fixed values of the KringloopWijzer
 * per animal present all year (WPR-1591, sections 2.2.17, 3.2.2.2 and 3.2.3.2). The KringloopWijzer
 * counts a grazing day as a whole day on pasture, with all feed from grass on that day, so:
 *
 * - excretion per hour on pasture = excretion per year / 8,760 h;
 * - grass eaten per grazing day = feed intake per year / 365 days / 943 VEM2022 per kg DM of fresh
 *   grass.
 *
 * @param values - The values per animal per year.
 * @param values.l_excreting_n - Gross N excretion (kg N, table 3.1).
 * @param values.l_excreting_tan_fr - Share of TAN in the N excretion of pasture manure (fraction,
 *   table 3.1).
 * @param values.l_excreting_p - P₂O₅ excretion (kg P₂O₅, table 2.6, conventional farming).
 * @param values.l_feed_kvem - Total feed intake (kVEM2022, table 2.3, conventional farming).
 * @returns The factors of the category.
 */
function klwCategoryFactors(values: {
  l_excreting_n: number
  l_excreting_tan_fr: number
  l_excreting_p: number
  l_feed_kvem: number
}): GrazingCategoryFactors {
  return {
    l_excreting_hours: HOURS_PER_YEAR,
    l_excreting_n: values.l_excreting_n,
    l_excreting_p: values.l_excreting_p,
    ...grassIntakeOfFullDays((values.l_feed_kvem * 1000) / 365 / KLW_FRESH_GRASS_VEM2022_PER_KG_DM),
    l_excreting_tan_fr: values.l_excreting_tan_fr,
    l_grazing_hours_max: 24,
  }
}

/**
 * The published figures per year. To add a year when new figures are published, add an entry with
 * only the values that changed, for example
 * `2026: { categories: { rvo_100: { l_excreting_n: …, l_excreting_p: … } } }`. The calculation uses
 * the most recent year that is not after the year of the balance (see {@link getGrazingDefaults}).
 *
 * 2025 values:
 * - Dairy cows (`rvo_100`) and young stock (`rvo_101`, `rvo_102`): N and P₂O₅ on pasture from CBS
 *   2025 table 3.3.1 ("weideperiode"): for dairy cows the row "excretie in de wei" (the excretion
 *   in the barn during the grazing season is a row of its own), for young stock the rows "jonger dan
 *   1 jaar" and "1-2 jaar"; the RVO category from 1 year also holds young stock of 2 years and older,
 *   whose CBS row (14.4 kg N, 4.1 kg P₂O₅) hardly differs. CBS counts the excretion before gaseous
 *   losses (CBS 2025, section 2.2), as the KringloopWijzer counts pasture manure from the gross N
 *   excretion (WPR-1591, section 4.2.1.1). These amounts are spread over the hours on pasture:
 *   dairy cows from CBS 2025 table
 *   3.3.3, young stock 30 and 70 grazing days × 24 h (CBS 2025 table 3.3.3; the WUM assumes 24 h on
 *   pasture per grazing day, WOT 283 section 2.3). Grass intake of dairy cows as the KringloopWijzer
 *   counts (see `DAIRY_GRASS_INTAKE`), of young stock from Van Bruggen & Gosseling 2019 (B5.7 and
 *   B5.10) per grazing day. TAN share from WOT 283 table B3.4 (2023). Most hours per day for the
 *   excretion: dairy cows 20 h (WPR-1591, sections 2.2.9 and 3.2.3.1), young stock 24 h.
 * - Other grazing animals: the KringloopWijzer 2026 (see `klwCategoryFactors`). White veal
 *   calves (`rvo_112`) and deer have no values in the KringloopWijzer and no factors here.
 * - Fresh grass: 213 g crude protein per kg DM, so 213 / 6.25 = 34.08 g N, and 4.4 g P, so
 *   4.4 × 2.291 = 10.08 g P₂O₅ per kg DM (WPR-1591, section 2.2.15).
 * - NH₃ emission factor: 4.0 % of TAN (WPR-1591, section 3.2.8; WOT 283 table 2.6).
 */
export const GRAZING_FIGURES_BY_YEAR: Readonly<Record<number, GrazingYearFigures>> = {
  2025: {
    categories: {
      // Cattle
      rvo_100: {
        // Dairy and suckling cows
        l_excreting_hours: DAIRY_HOURS_ON_PASTURE_2025,
        l_excreting_n: 14.8,
        l_excreting_p: 4.3,
        ...DAIRY_GRASS_INTAKE,
        l_excreting_tan_fr: 0.55,
        l_grazing_hours_max: DAIRY_MAX_HOURS_PER_DAY,
      },
      rvo_101: {
        // Young stock under 1 year
        l_excreting_hours: 30 * 24,
        l_excreting_n: 3.5,
        l_excreting_p: 0.8,
        ...grassIntakeOfFullDays(114 / 30),
        l_excreting_tan_fr: 0.6,
        l_grazing_hours_max: 24,
      },
      rvo_102: {
        // Female young stock from 1 year (CBS row "1-2 jaar")
        l_excreting_hours: 70 * 24,
        l_excreting_n: 14.3,
        l_excreting_p: 4.0,
        // The grass intake of Van Bruggen & Gosseling 2019 (B5.10) belongs to 85 grazing days
        ...grassIntakeOfFullDays(700 / 85),
        l_excreting_tan_fr: 0.62,
        l_grazing_hours_max: 24,
      },
      rvo_104: klwCategoryFactors({
        l_excreting_n: 82.6,
        l_excreting_tan_fr: 0.62,
        l_excreting_p: 25.9,
        l_feed_kvem: 2680,
      }),
      rvo_115: klwCategoryFactors({
        l_excreting_n: 12.3,
        l_excreting_tan_fr: 0.53,
        l_excreting_p: 3.4,
        l_feed_kvem: 767,
      }),
      rvo_116: klwCategoryFactors({
        l_excreting_n: 30.9,
        l_excreting_tan_fr: 0.53,
        l_excreting_p: 9.4,
        l_feed_kvem: 2113,
      }),
      rvo_117: klwCategoryFactors({
        l_excreting_n: 25.2,
        l_excreting_tan_fr: 0.53,
        l_excreting_p: 7.6,
        l_feed_kvem: 1660,
      }),
      rvo_120: klwCategoryFactors({
        l_excreting_n: 79.4,
        l_excreting_tan_fr: 0.63,
        l_excreting_p: 26.9,
        l_feed_kvem: 3106,
      }),
      rvo_122: klwCategoryFactors({
        l_excreting_n: 31.97,
        l_excreting_tan_fr: 0.56,
        l_excreting_p: 9.7,
        l_feed_kvem: 2649,
      }),
      rvo_991: klwCategoryFactors({
        l_excreting_n: 83.2,
        l_excreting_tan_fr: 0.55,
        l_excreting_p: 29.9,
        l_feed_kvem: 4092,
      }),
      rvo_992: klwCategoryFactors({
        l_excreting_n: 30.5,
        l_excreting_tan_fr: 0.55,
        l_excreting_p: 10.1,
        l_feed_kvem: 1658,
      }),
      // Sheep and goats
      rvo_550: klwCategoryFactors({
        l_excreting_n: 13.4,
        l_excreting_tan_fr: 0.75,
        l_excreting_p: 3.3,
        l_feed_kvem: 439,
      }),
      rvo_551: klwCategoryFactors({
        l_excreting_n: 1.2,
        l_excreting_tan_fr: 0.75,
        l_excreting_p: 0.3,
        l_feed_kvem: 59,
      }),
      rvo_552: klwCategoryFactors({
        l_excreting_n: 9.8,
        l_excreting_tan_fr: 0.75,
        l_excreting_p: 2.2,
        l_feed_kvem: 292,
      }),
      rvo_600: klwCategoryFactors({
        l_excreting_n: 16.0,
        l_excreting_tan_fr: 0.63,
        l_excreting_p: 4.7,
        l_feed_kvem: 811,
      }),
      rvo_601: klwCategoryFactors({
        l_excreting_n: 1.0,
        l_excreting_tan_fr: 0.63,
        l_excreting_p: 0.3,
        l_feed_kvem: 223,
      }),
      rvo_602: klwCategoryFactors({
        l_excreting_n: 7.9,
        l_excreting_tan_fr: 0.63,
        l_excreting_p: 2.6,
        l_feed_kvem: 482,
      }),
      // Horses, ponies and donkeys
      rvo_941: klwCategoryFactors({
        l_excreting_n: 35.5,
        l_excreting_tan_fr: 0.72,
        l_excreting_p: 13.0,
        l_feed_kvem: 1401,
      }),
      rvo_943: klwCategoryFactors({
        l_excreting_n: 76.4,
        l_excreting_tan_fr: 0.71,
        l_excreting_p: 28.6,
        l_feed_kvem: 3031,
      }),
      rvo_961: klwCategoryFactors({
        l_excreting_n: 20.9,
        l_excreting_tan_fr: 0.72,
        l_excreting_p: 7.3,
        l_feed_kvem: 818,
      }),
    },
    b_lu_n_grazed: 213 / 6.25,
    b_lu_p_grazed: 4.4 * 2.291,
    l_grazing_ef_nh3: 0.04,
  },
}

/** The factors of a category, all required. */
const FACTOR_KEYS: readonly (keyof GrazingCategoryFactors)[] = [
  "l_excreting_hours",
  "l_excreting_n",
  "l_excreting_p",
  "l_grazing_intake_hours_first",
  "l_grazing_intake_dm_first",
  "l_grazing_intake_dm",
  "l_grazing_intake_dm_max",
  "l_excreting_tan_fr",
  "l_grazing_hours_max",
]

/**
 * Builds the complete defaults of every year in `figures`: each year takes the values it lists and
 * keeps the other values of the year before.
 *
 * @param figures - The published figures per year (see {@link GRAZING_FIGURES_BY_YEAR}).
 * @returns The complete defaults per year.
 * @throws {Error} If the first year does not list every value, or a later year adds a category.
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
    const listed = Object.keys(entry.categories ?? {})
    if (previous) {
      const added = listed.find((c) => !Object.hasOwn(previous?.categories ?? {}, c))
      if (added) throw new Error(`Grazing defaults of ${year} add the category ${added}`)
    }
    const categoryIds = previous ? Object.keys(previous.categories) : listed
    if (categoryIds.length === 0) {
      throw new Error(`Grazing defaults of ${year} list no categories`)
    }
    const categories: Record<string, GrazingCategoryFactors> = {}
    for (const category of categoryIds) {
      const factors = { ...previous?.categories[category], ...entry.categories?.[category] }
      if (FACTOR_KEYS.some((key) => factors[key] == null)) {
        throw new Error(`Grazing defaults of ${year} miss factors of ${category}`)
      }
      categories[category] = factors as GrazingCategoryFactors
    }
    const b_lu_n_grazed = entry.b_lu_n_grazed ?? previous?.b_lu_n_grazed
    const b_lu_p_grazed = entry.b_lu_p_grazed ?? previous?.b_lu_p_grazed
    if (b_lu_n_grazed == null || b_lu_p_grazed == null) {
      throw new Error(`Grazing defaults of ${year} miss the content of fresh grass`)
    }
    const l_grazing_ef_nh3 = entry.l_grazing_ef_nh3 ?? previous?.l_grazing_ef_nh3
    if (l_grazing_ef_nh3 == null) {
      throw new Error(`Grazing defaults of ${year} miss the NH₃ emission factor`)
    }
    previous = { year, categories, b_lu_n_grazed, b_lu_p_grazed, l_grazing_ef_nh3 }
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
 * Whether an RVO animal category has grazing defaults. Every year has the same categories (see
 * {@link resolveGrazingDefaults}). Only own keys count, so that a category such as `constructor`
 * has none.
 *
 * @param category - The RVO animal category (`l_id_category`).
 * @returns `true` when the category has grazing defaults.
 */
export function hasGrazingDefaults(category: string | null | undefined): category is string {
  return category != null && Object.hasOwn(getGrazingDefaults(0).categories, category)
}

/**
 * Fresh grass eaten by one animal on one day (kg DM) for the hours on pasture of that day: the
 * first hours at the rate of the first hours, the further hours at the rate per hour, and at most
 * the most grass per day. For dairy cows: 1 kg DM per hour in the first 2 hours and
 * 0.75 kg DM per further hour, at most 15.5 kg DM, as the KringloopWijzer counts.
 *
 * @param factors - The factors of the animal category.
 * @param hours - The hours on pasture of the day.
 * @returns The grass eaten (kg DM per animal per day).
 */
export function grassIntakePerDay(factors: GrassIntakeFactors, hours: number): number {
  const h = Math.max(hours, 0)
  const firstHours = Math.min(h, factors.l_grazing_intake_hours_first)
  const intake =
    firstHours * factors.l_grazing_intake_dm_first + (h - firstHours) * factors.l_grazing_intake_dm
  return Math.min(intake, factors.l_grazing_intake_dm_max)
}

/**
 * Rates of one animal category per hour on pasture.
 */
export interface GrazingRatesPerHour {
  /** N excreted (g N per animal per hour on pasture). */
  nExcretionG: number
  /** P₂O₅ excreted (g P₂O₅ per animal per hour on pasture). */
  p2o5ExcretionG: number
}

/**
 * Converts the excretion of a category into rates per hour on pasture. The grass eaten per day has
 * its own rule, {@link grassIntakePerDay}.
 *
 * @param factors - The factors of the category.
 * @returns The rates per animal per hour on pasture.
 */
export function getGrazingRatesPerHour(factors: GrazingCategoryFactors): GrazingRatesPerHour {
  return {
    nExcretionG: (factors.l_excreting_n * 1000) / factors.l_excreting_hours,
    p2o5ExcretionG: (factors.l_excreting_p * 1000) / factors.l_excreting_hours,
  }
}

/**
 * Coefficients of pasture manure: the urine and dung that grazing animals drop on the field. It is
 * a manure type of its own, with other coefficients than the same animals' manure from storage.
 */
export interface PastureManureCoefficients {
  /**
   * Agronomic N working coefficient: the share of the total N in pasture manure that saves
   * fertilizer N. Used for the grazing supply in the balance with effective nitrogen, as `p_n_wc` is
   * for applied manure. Not the legal working coefficient of the norms.
   */
  nWorkingCoefficient: number
  /** Organic matter in pasture manure per kg total N (kg organic matter / kg N). */
  organicMatterPerN: number
  /**
   * Humification coefficient: the share of the organic matter that is left as effective organic
   * matter after one year.
   */
  humificationCoefficient: number
}

/**
 * Coefficients of pasture manure, the same for all animal categories.
 *
 * - N working coefficient 0.15: the working of pasture manure on the N yield of grassland at usual
 *   N rates, about 14–15 % (Van Dijk et al., 2004, *Onderbouwing N-werkingscoëfficiënt organische
 *   mest*, PPO report 337, chapter 5 and section 7.2). On the dry-matter yield the working is about
 *   0 %: urine and dung fall on patches that get more N than the grass can use. The values are for
 *   dairy cattle; for the other categories no values are known, so they get the same coefficient.
 *   The legal working coefficients of RVO table 9 are for the norms only and are not used in the
 *   balance.
 * - Organic matter: as the KringloopWijzer counts pasture manure, as slurry of grazing animals,
 *   with 17.8 kg organic matter per kg total N and a humification coefficient of 0.70, about 12 kg
 *   effective organic matter per kg N (Van Dijk et al., 2026, *Rekenregels van de KringloopWijzer
 *   2026*, WPR-1591, table 6.22 and section 6.5.1).
 */
export const PASTURE_MANURE_COEFFICIENTS: Readonly<PastureManureCoefficients> = {
  nWorkingCoefficient: 0.15,
  organicMatterPerN: 17.8,
  humificationCoefficient: 0.7,
}
