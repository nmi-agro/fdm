import {
  GROWTH_DURING_GRAZING_KG_DM_HA_DAY,
  grazingHoursForGrassIntake,
  INSCHAREN_DRY_MATTER_TARGET_KG_HA,
  NNW_TOTAL_ROUGHAGE_INTAKE_KG_DM,
} from "./constants"

/**
 * Input for {@link calculateGrazingAllocationArea}.
 */
export interface GrazingAllocationInput {
  /** Number of animals in the herd. */
  animals: number
  /** Grass intake from the pasture per animal per day (kg DM). */
  grassIntakeKgDmPerAnimalPerDay: number
  /**
   * Grass on offer per hectare at in-grazing (kg DM/ha). Defaults to
   * {@link INSCHAREN_DRY_MATTER_TARGET_KG_HA} (1.700 kg DM/ha).
   */
  availableGrassKgDmPerHa?: number
  /**
   * Regrowth of grass on offer per day of grazing (kg DM/ha/day). Defaults to
   * {@link GROWTH_DURING_GRAZING_KG_DM_HA_DAY} (45 kg DM/ha/day).
   */
  growthDuringGrazingKgDmPerHaPerDay?: number
  /** Number of days the herd stays on the allocated area. Defaults to 1. */
  days?: number
}

/**
 * Result of {@link calculateGrazingAllocationArea}.
 */
export interface GrazingAllocationResult {
  /** Area to allocate to the herd (ha). */
  areaHa: number
  /** Grass the herd takes up from the allocated area (kg DM). */
  grassDemandKgDm: number
  /** Grass on offer per hectare over the grazing period: at in-grazing plus regrowth (kg DM/ha). */
  grassOnOfferKgDmPerHa: number
}

/**
 * Calculates the pasture area to allocate to a herd for a number of days, for example the size of a
 * strip (stripgrazen), a daily plot (Nieuw Nederlands Weiden) or a plot for omweiden:
 *
 * grass on offer (kg DM/ha) = grass on offer at in-grazing + regrowth per day × days
 * area (ha) = animals × grass intake per animal per day (kg DM) × days ÷ grass on offer
 *
 * The total grass on offer of a grazing cut is the offer at in-grazing plus the regrowth during
 * grazing, about half the undisturbed growth (Handboek Melkveehouderij §3.9.2). The defaults are
 * 1.700 kg DM/ha at in-grazing (§3.10.2) and 45 kg DM/ha per day of grazing (§3.9.2, at 300 kg
 * N/ha).
 *
 * Assumption: all grass on offer is eaten. Grass left behind at out-grazing is not subtracted, so
 * pass a lower `availableGrassKgDmPerHa` to allow for it.
 *
 * @param input - Herd size, grass intake, grass on offer, regrowth and number of days.
 * @returns The area to allocate (ha), the grass demand (kg DM) and the grass on offer (kg DM/ha).
 * @throws {Error} If a value is negative, or the grass on offer is not positive.
 */
export function calculateGrazingAllocationArea(
  input: GrazingAllocationInput,
): GrazingAllocationResult {
  const {
    animals,
    grassIntakeKgDmPerAnimalPerDay,
    availableGrassKgDmPerHa = INSCHAREN_DRY_MATTER_TARGET_KG_HA,
    growthDuringGrazingKgDmPerHaPerDay = GROWTH_DURING_GRAZING_KG_DM_HA_DAY,
    days = 1,
  } = input
  assertNonNegative({
    animals,
    grassIntakeKgDmPerAnimalPerDay,
    growthDuringGrazingKgDmPerHaPerDay,
    days,
  })
  if (!(availableGrassKgDmPerHa > 0)) {
    throw new Error("availableGrassKgDmPerHa must be greater than 0")
  }

  const grassDemandKgDm = animals * grassIntakeKgDmPerAnimalPerDay * days
  const grassOnOfferKgDmPerHa = availableGrassKgDmPerHa + growthDuringGrazingKgDmPerHaPerDay * days
  return {
    areaHa: round(grassDemandKgDm / grassOnOfferKgDmPerHa, 2),
    grassDemandKgDm: round(grassDemandKgDm, 1),
    grassOnOfferKgDmPerHa: round(grassOnOfferKgDmPerHa, 0),
  }
}

/**
 * Input for {@link estimateGrassIntake}.
 */
export interface GrassIntakeInput {
  /** Number of animals grazing on the platform. */
  animals: number
  /** Area of the grazing platform (ha). */
  platformAreaHa: number
  /** Daily grass growth (kg DM/ha/day), for example from {@link GRASS_GROWTH_REFERENCE_KG_DM_HA_DAY}. */
  growthKgDmPerHaPerDay: number
  /**
   * Total daily roughage intake per animal (kg DM). Defaults to
   * {@link NNW_TOTAL_ROUGHAGE_INTAKE_KG_DM} (15 kg DM).
   */
  totalRoughageIntakeKgDmPerAnimal?: number
}

/**
 * Result of {@link estimateGrassIntake}.
 */
export interface GrassIntakeResult {
  /** Grass growing on the platform per day (kg DM). */
  grassAvailableKgDmPerDay: number
  /** Grass intake from the pasture per animal per day (kg DM). */
  grassIntakeKgDmPerAnimal: number
  /** Roughage to supplement per animal per day (kg DM). */
  supplementationKgDmPerAnimal: number
  /**
   * Grazing hours per day that the animals need to eat this grass, at the grass intake that the
   * balances count ({@link grazingHoursForGrassIntake}).
   */
  minGrazingHoursPerDay: number
}

/**
 * Estimates how much of the daily roughage a herd can take up from its grazing platform, following
 * Nieuw Nederlands Weiden: the herd grazes what grows on the platform each day, and the rest of the
 * roughage intake is supplemented.
 *
 * - grass available per day = growth (kg DM/ha/day) × platform area (ha)
 * - grass intake per animal = min(total roughage intake, grass available ÷ animals)
 * - supplementation per animal = total roughage intake − grass intake
 * - grazing hours = the hours for that grass intake: 1 kg DM per hour in the first 2 hours and
 *   0.75 kg DM per further hour (see {@link grazingHoursForGrassIntake})
 *
 * Example (Nieuw Nederlands Weiden, XL): 120 cows on a 20 ha platform with a growth of 80, 60 or
 * 40 kg DM/ha/day take up 13.3, 10.0 or 6.7 kg DM grass and get 1.7, 5.0 or 8.3 kg DM roughage.
 *
 * @param input - Herd size, platform area, grass growth and total roughage intake.
 * @returns The grass available, grass intake and supplementation, and the minimum grazing hours.
 * @throws {Error} If a value is negative, or the herd has no animals.
 */
export function estimateGrassIntake(input: GrassIntakeInput): GrassIntakeResult {
  const {
    animals,
    platformAreaHa,
    growthKgDmPerHaPerDay,
    totalRoughageIntakeKgDmPerAnimal = NNW_TOTAL_ROUGHAGE_INTAKE_KG_DM,
  } = input
  assertNonNegative({ platformAreaHa, growthKgDmPerHaPerDay, totalRoughageIntakeKgDmPerAnimal })
  if (!(animals > 0)) {
    throw new Error("animals must be greater than 0")
  }

  const grassAvailableKgDmPerDay = growthKgDmPerHaPerDay * platformAreaHa
  const grassIntake = Math.min(totalRoughageIntakeKgDmPerAnimal, grassAvailableKgDmPerDay / animals)
  return {
    grassAvailableKgDmPerDay: round(grassAvailableKgDmPerDay, 1),
    grassIntakeKgDmPerAnimal: round(grassIntake, 1),
    supplementationKgDmPerAnimal: round(totalRoughageIntakeKgDmPerAnimal - grassIntake, 1),
    minGrazingHoursPerDay: round(grazingHoursForGrassIntake(grassIntake), 1),
  }
}

/**
 * Input for {@link calculatePlatformArea}.
 */
export interface PlatformAreaInput {
  /** Number of animals grazing on the platform. */
  animals: number
  /** Intended grass intake from the pasture per animal per day (kg DM). */
  grassIntakeKgDmPerAnimalPerDay: number
  /** Daily grass growth (kg DM/ha/day). */
  growthKgDmPerHaPerDay: number
}

/**
 * Calculates the grazing platform needed for an intended grass intake, the inverse of
 * {@link estimateGrassIntake}: area (ha) = animals × grass intake ÷ growth.
 *
 * @param input - Herd size, intended grass intake and grass growth.
 * @returns The platform area (ha).
 * @throws {Error} If a value is negative, or the growth is not positive.
 */
export function calculatePlatformArea(input: PlatformAreaInput): number {
  const { animals, grassIntakeKgDmPerAnimalPerDay, growthKgDmPerHaPerDay } = input
  assertNonNegative({ animals, grassIntakeKgDmPerAnimalPerDay })
  if (!(growthKgDmPerHaPerDay > 0)) {
    throw new Error("growthKgDmPerHaPerDay must be greater than 0")
  }
  return round((animals * grassIntakeKgDmPerAnimalPerDay) / growthKgDmPerHaPerDay, 2)
}

function assertNonNegative(values: Record<string, number>): void {
  for (const [name, value] of Object.entries(values)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`${name} must be a number of at least 0`)
    }
  }
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}
