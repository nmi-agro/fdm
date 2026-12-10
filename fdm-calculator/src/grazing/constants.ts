/**
 * Agronomic constants and reference values for grazing management in the Netherlands.
 *
 * References:
 * - Handboek Melkveehouderij 2023-2024 (Wageningen Livestock Research), chapter 3 "Grasland en
 *   voedergewassen": §3.9 Grasgroei (tables 3.7 and 3.8) and §3.10 Graslandgebruik.
 * - Stichting Weidegang, "Nieuw Nederlands Weiden - Eenvoudig, goed weiden".
 * - Groen Kennisnet, "4.1.1 Graslandbeheer en beweidingssystemen".
 * - Weidemelk definition (120 days x 6 hours) of the Convenant Weidegang / ZuivelNL.
 *
 * Values that are not stated in these sources are marked as assumptions.
 */

import {
  getGrassIntakePerHour,
  getGrazingDefaults,
  grassIntakePerDay,
} from "../balance/shared/grazing/constants"

/**
 * Weidemelk criteria: at least 120 days of grazing with at least 6 hours per day for the dairy
 * cows (category RVO 100). This constant is the number of days.
 * Source: Weidemelk definition of the Convenant Weidegang / ZuivelNL.
 */
export const WEIDEMELK_TARGET_DAYS = 120

/** Weidemelk: the least grazing hours a day must have to count; see `WEIDEMELK_TARGET_DAYS`. */
export const WEIDEMELK_MIN_HOURS_PER_DAY = 6

/** Weidemelk: the animal category whose grazing counts (dairy cows, RVO 100). */
export const WEIDEMELK_CATEGORY_CODE = "rvo_100"

/**
 * Grass on offer at in-grazing (inscharen) for a grazing cut (kg DM/ha).
 * Source: Handboek Melkveehouderij §3.10.2 (omweiden: inscharen bij 1.700 kg ds/ha) and Table 3.8
 * (streefopbrengst weidesnede 1.700 kg ds/ha).
 */
export const INSCHAREN_DRY_MATTER_TARGET_KG_HA = 1700

/**
 * Regrowth of grass on offer per day of grazing (kg DM/ha/day), added to the grass on offer at
 * in-grazing. Regrowth during grazing is about half the undisturbed growth.
 * Source: Handboek Melkveehouderij §3.9.2 ("Tel per dag beweiding dus respectievelijk 50 of 45 kg
 * droge stof per hectare op bij het aanbod op het moment van inscharen", at 400 or 300 kg N/ha per
 * year). The value for 300 kg N/ha is used.
 */
export const GROWTH_DURING_GRAZING_KG_DM_HA_DAY = 45

/**
 * Indicative thresholds to label the stocking density on the grazing platform (GVE/ha):
 * below 2,0 extensief, 2,0 to 2,6 gemiddeld, above 2,6 intensief.
 * Assumption: there is no official classification into extensive and intensive grazing in GVE/ha;
 * these thresholds are indicative and not taken from the sources above. They apply to livestock
 * units from RVO's "Omrekentabel grootvee-eenheid", averaged over the year (see
 * `calculateAverageLivestockUnits`), which counts young cattle and suckler cows higher than the
 * Eurostat livestock units used before.
 */
export const STOCKING_DENSITY_BENCHMARKS = {
  extensiveMax: 2.0,
  averageMax: 2.6,
} as const

/**
 * Grazing systems with default period and grazing hours, used to plan grazing.
 * Source: Handboek Melkveehouderij §3.10.2 (Handleiding Weiden of Opstallen) for the systems and
 * their periods; Stichting Weidegang, "Nieuw Nederlands Weiden - Eenvoudig, goed weiden" and
 * Groen Kennisnet, "4.1.1 Graslandbeheer en beweidingssystemen" for Nieuw Nederlands Weiden.
 * Assumption: 8 grazing hours per day as the default for all systems (limited grazing); adjust it
 * per farm.
 */
export const GRAZING_SYSTEMS = {
  omweiden: {
    name: "Omweiden",
    description: "Steeds een nieuw perceel na enkele dagen",
    defaultPeriodDays: 4,
    defaultHoursPerDay: 8,
    grazingType: "full" as const,
    requiresGrazingRecords: true,
  },
  standweiden: {
    name: "Standweiden",
    description: "Continu weiden op één vast perceel of blok",
    defaultPeriodDays: 21,
    defaultHoursPerDay: 8,
    grazingType: "full" as const,
    requiresGrazingRecords: true,
  },
  modern_standweiden: {
    name: "Modern standweiden",
    description: "Standweiden in blokken; na drie tot zes weken naar het volgende blok",
    // Handboek §3.10.2: "De dieren worden na drie tot zes weken verplaatst naar het volgende blok"
    defaultPeriodDays: 21,
    defaultHoursPerDay: 8,
    grazingType: "full" as const,
    requiresGrazingRecords: true,
  },
  nieuw_nederlands_weiden: {
    name: "Nieuw Nederlands Weiden",
    description: "Elke dag een nieuw perceel van gelijke grootte op het weideplatform",
    // NNW brochure: the platform is divided into fields of equal size and the cows get a new field
    // every day. The rotation over blocks of fields (Groen Kennisnet) is not part of the plan.
    defaultPeriodDays: 1,
    defaultHoursPerDay: 8,
    grazingType: "full" as const,
    requiresGrazingRecords: true,
  },
  stripgrazen: {
    name: "Stripgrazen",
    description: "Elke dag een nieuwe strook vers gras",
    defaultPeriodDays: 1,
    defaultHoursPerDay: 8,
    grazingType: "partial" as const,
    requiresGrazingRecords: true,
  },
  rantsoenbeweiding: {
    name: "Rantsoenbeweiding",
    description: "Nieuwe strook aansluitend op het vorige land",
    defaultPeriodDays: 1,
    defaultHoursPerDay: 8,
    grazingType: "partial" as const,
    requiresGrazingRecords: true,
  },
  zomerstalvoedering: {
    name: "Zomerstalvoedering",
    description: "Geen weidegang; vers gras op stal gevoerd",
    defaultPeriodDays: 0,
    defaultHoursPerDay: 0,
    grazingType: null,
    requiresGrazingRecords: false,
    normConsequence: "geheel_maaien",
  },
  summerfeeding: {
    name: "Summerfeeding",
    description: "Geen weidegang; kuilvoerrantsoen op stal",
    defaultPeriodDays: 0,
    defaultHoursPerDay: 0,
    grazingType: null,
    requiresGrazingRecords: false,
    normConsequence: "geheel_maaien",
  },
} as const

export type GrazingSystemKey = keyof typeof GRAZING_SYSTEMS

/**
 * Total daily roughage intake per dairy cow (kg DM/day) that the Nieuw Nederlands Weiden examples
 * assume. Grass from the pasture covers part of it; the rest is supplemented as roughage.
 * Source: Stichting Weidegang, "Nieuw Nederlands Weiden - Eenvoudig, goed weiden", example XL
 * ("Deze berekening geldt bij een totale opname 15 kg ds opname uit ruwvoer per dag").
 */
export const NNW_TOTAL_ROUGHAGE_INTAKE_KG_DM = 15

/**
 * Size of a plot per cow (ha) when the home plot is divided into plots of equal size for Nieuw
 * Nederlands Weiden: every example divides the home plot into plots of 2,5 ha for 120 cows.
 * Assumption: the plot size scales with the number of cows.
 * Source: Stichting Weidegang, "Nieuw Nederlands Weiden - Eenvoudig, goed weiden" ("Bij elk
 * voorbeeld gaan we uit van 120 koeien en verdelen we de huiskavel in percelen van 2,5 hectare").
 */
export const NNW_PLOT_AREA_HA_PER_COW = 2.5 / 120

/**
 * Grazing hours per day above which the cows graze day and night and get a new plot in the
 * morning and in the evening.
 * Source: Stichting Weidegang, "Nieuw Nederlands Weiden - Eenvoudig, goed weiden", example XL
 * ("Dag en nacht weiden > 12 uur", "Ochtend en avond een nieuw perceel").
 */
export const NNW_DAY_AND_NIGHT_HOURS = 12

/**
 * Reference values for the average daily grass growth in the Netherlands (kg DM/ha/day) in spring,
 * summer and autumn. The growth curve peaks around 80 in late April and May, is around 60 in summer
 * and around 40 in September.
 * Source: Stichting Weidegang, "Nieuw Nederlands Weiden - Eenvoudig, goed weiden",
 * "Gemiddelde grasgroei in Nederland". The split into three seasons is a simplification of that curve.
 */
export const GRASS_GROWTH_REFERENCE_KG_DM_HA_DAY = {
  voorjaar: 80,
  zomer: 60,
  najaar: 40,
} as const

export type GrassGrowthSeason = keyof typeof GRASS_GROWTH_REFERENCE_KG_DM_HA_DAY

/** The grass intake factors of a dairy cow in the most recent year of the balance defaults. */
const DAIRY_FACTORS = getGrazingDefaults(Number.MAX_SAFE_INTEGER).groups.dairy_cow

/**
 * Fresh grass a dairy cow eats per hour on pasture after the first hours of the day (kg DM/h):
 * 0.75. With {@link GRASS_INTAKE_FIRST_HOURS}, {@link GRASS_INTAKE_KG_DM_PER_FIRST_HOUR} and
 * {@link GRASS_INTAKE_MAX_KG_DM_PER_DAY} it is the rule of the KringloopWijzer: 1 kg DM per hour in
 * the first 2 hours on pasture and 0.75 kg DM per further hour, for at most 20 hours a day
 * (Van Dijk et al. 2024, Rekenregels van de KringloopWijzer 2024, Wageningen Research report
 * WPR-1396, sections 2.2.12 and 2.2.15; still the rule in 2025 according to Ferwerda & De Haan
 * 2025, Koeien & Kansen). Unlike the KringloopWijzer, the planner does not correct it for the milk
 * production and breed of the cows. The nitrogen, phosphate and organic matter balances count the same intake for
 * dairy cows (see `grassIntakePerDay`), so that the planned and the recorded grazing give the same
 * grass intake for the same hours. At 7 hours a cow eats 5.75 kg DM, at 16 hours 12.5 kg DM.
 *
 * Range in other sources:
 * - Farmers often find the grass intake of the KringloopWijzer too high (Klootwijk et al. 2020,
 *   Wageningen Livestock Research report 1261).
 * - CBS calculates the grass intake as what is left of the feed need after all other feed, so the
 *   rate varies: in 2025 0.47 kg DM/h in the south-east (358 kg DM over 756 h) and 0.99 in the
 *   north-west (1,038 kg DM over 1,051 h), 0.75 for the Netherlands (CBS, Dierlijke mest en
 *   mineralen 2025, tables 3.3.2 and 3.3.3).
 * - Rule of thumb of 1 kg DM fresh grass per hour of grazing with ample grass on offer (Wageningen
 *   Livestock Research, Weiden of opstallen; Amazing Grazing), the former value of the planner: an
 *   upper value for grass alone.
 * - 0.5 to 1 kg DM per hour reported for practice (KNMvD, Kringlooplandbouw en diergezondheid).
 */
export const GRASS_INTAKE_KG_DM_PER_HOUR = getGrassIntakePerHour(Number.MAX_SAFE_INTEGER)

/** First hours on pasture of a day in which a dairy cow eats {@link GRASS_INTAKE_KG_DM_PER_FIRST_HOUR}: 2. */
export const GRASS_INTAKE_FIRST_HOURS = DAIRY_FACTORS.grassIntakeFirstHours

/** Fresh grass a dairy cow eats per hour in the first hours on pasture of a day (kg DM/h): 1. */
export const GRASS_INTAKE_KG_DM_PER_FIRST_HOUR = DAIRY_FACTORS.grassIntakeKgDmPerFirstHour

/**
 * Most fresh grass a dairy cow eats on one day (kg DM): 15.5, the intake at 20 hours on pasture,
 * the most hours a day that the KringloopWijzer counts (Van Dijk et al. 2024, WPR-1396, section
 * 2.2.15).
 */
export const GRASS_INTAKE_MAX_KG_DM_PER_DAY = DAIRY_FACTORS.grassIntakeMaxKgDmPerDay

/**
 * Grass intake of a dairy cow per day (kg DM) for a number of grazing hours per day, as the
 * KringloopWijzer counts it: 1 kg DM per hour in the first 2 hours and 0.75 kg DM per further hour,
 * at most 15.5 kg DM. The same intake as the balances count.
 *
 * @param hoursPerDay - Grazing hours per day.
 * @returns The grass intake (kg DM per cow per day).
 */
export function grassIntakeForGrazingHours(hoursPerDay: number): number {
  return grassIntakePerDay(DAIRY_FACTORS, hoursPerDay)
}

/**
 * Grazing hours per day that a dairy cow needs for a grass intake, the inverse of
 * {@link grassIntakeForGrazingHours}. An intake above {@link GRASS_INTAKE_MAX_KG_DM_PER_DAY} gives
 * the hours of that maximum (20).
 *
 * @param grassIntakeKgDm - Grass intake per day (kg DM per cow).
 * @returns The grazing hours per day.
 */
export function grazingHoursForGrassIntake(grassIntakeKgDm: number): number {
  const intake = Math.min(Math.max(grassIntakeKgDm, 0), GRASS_INTAKE_MAX_KG_DM_PER_DAY)
  const firstIntake = GRASS_INTAKE_FIRST_HOURS * GRASS_INTAKE_KG_DM_PER_FIRST_HOUR
  return intake <= firstIntake
    ? intake / GRASS_INTAKE_KG_DM_PER_FIRST_HOUR
    : GRASS_INTAKE_FIRST_HOURS + (intake - firstIntake) / GRASS_INTAKE_KG_DM_PER_HOUR
}

/**
 * Sward height (cm) at in-grazing (inscharen) and out-grazing (uitscharen) per grazing system.
 * Source: Groen Kennisnet, "4.1.1 Graslandbeheer en beweidingssystemen".
 */
export const SWARD_HEIGHT_CM = {
  omweiden: { inscharen: [17, 17], uitscharen: [6, 6] },
  stripgrazen: { inscharen: [18, 20], uitscharen: [6, 6] },
  nieuw_nederlands_weiden: { inscharen: [10, 12], uitscharen: [9, 11] },
} as const

/**
 * Sward height (cm) at out-grazing that signals the supplementation is off: above the upper value
 * feed less, below the lower value feed more.
 * Source: Stichting Weidegang, "Nieuw Nederlands Weiden - Eenvoudig, goed weiden".
 */
export const UITSCHAREN_SUPPLEMENTATION_SIGNAL_CM = { lower: 8, upper: 12 } as const
