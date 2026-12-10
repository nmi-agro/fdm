import { tz } from "@date-fns/tz"
import {
  differenceInCalendarDays,
  eachDayOfInterval,
  getYear,
  max,
  min,
  startOfDay,
} from "date-fns"
import Decimal from "decimal.js"
import type {
  GrazingActivity,
  GrazingActivityInput,
  GrazingActivityResult,
  GrazingBalanceField,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
  GrazingGrassCheck,
  GrazingSkipReason,
} from "./types"
import { calculateGrazingAllocationArea } from "../../../grazing/allocation"
import {
  type GrazingAnimalGroup,
  getGrazingDefaults,
  getGrazingRatesPerHour,
  GRAZING_ANIMAL_GROUP_BY_CATEGORY,
  grassIntakePerDay,
} from "./constants"

/**
 * date-fns options that count calendar days in the Netherlands (Europe/Amsterdam), whatever the
 * time zone of the machine. A date-only value (midnight UTC) and a moment in Dutch time, such as a
 * timeframe from 1 January 00:00 to 31 December 23:59:59.999 in Amsterdam, both fall on the
 * intended day.
 */
export const DUTCH_DAYS = { in: tz("Europe/Amsterdam") }

interface AnimalCountPeriod {
  start: number
  end: number
  count: number
}

/**
 * The animal counts of a herd, as the start of their first Dutch day in ms; `end` is exclusive.
 */
function toAnimalCountPeriods(herd: GrazingBalanceHerd): AnimalCountPeriod[] {
  return herd.animalCounts.map((period) => ({
    start: startOfDay(period.start, DUTCH_DAYS).getTime(),
    end: period.end ? startOfDay(period.end, DUTCH_DAYS).getTime() : Number.POSITIVE_INFINITY,
    count: period.count,
  }))
}

/**
 * Number of animals of a herd on a day. A period counts from its start day up to, but not
 * including, its end day, so an animal that moves to another period on a day is counted once.
 */
function countAnimalsOnDay(periods: AnimalCountPeriod[], day: number): number {
  let count = 0
  for (const period of periods) {
    if (period.start <= day && day < period.end) count += period.count
  }
  return count
}

/** The group of grazing animals of a herd, or `undefined` for a category without defaults. */
function getAnimalGroup(herd: GrazingBalanceHerd): GrazingAnimalGroup | undefined {
  // Own keys only, so that a category such as `constructor` gets no inherited value
  return herd.l_id_category &&
    Object.prototype.hasOwnProperty.call(GRAZING_ANIMAL_GROUP_BY_CATEGORY, herd.l_id_category)
    ? (GRAZING_ANIMAL_GROUP_BY_CATEGORY[herd.l_id_category] ?? undefined)
    : undefined
}

/**
 * Calculates what grazing animals ate and excreted on a field: the activity behind the grazing
 * terms of the nitrogen, phosphate and organic matter balances. The balances apply their own
 * factors to it, as they do to the amount of an applied fertilizer. Pure: it needs no database
 * and runs in the browser.
 *
 * Per grazing and per day of the grazing inside the timeframe, with n animals on that day, H the
 * recorded hours on pasture per day and h those hours up to the most hours per day of the animal
 * group (20 for dairy cows, the longest unlimited grazing in the KringloopWijzer, as for their
 * grass intake; 24 for the other groups):
 *
 * - grass eaten (kg DM) = n × grass intake per day for H hours (see `grassIntakePerDay`); for dairy
 *   cows as the KringloopWijzer counts: 1 kg DM per hour in the first 2 hours and
 *   0.75 kg DM per further hour, at most 15.5 kg DM per day
 * - N and P₂O₅ excreted = n × h × excretion per hour
 * - TAN = N excreted × TAN share of the animal group
 * - volatile solids = n × volatile solids per day × h / 24
 *
 * The rates come from the defaults of the animal group (see `GRAZING_DEFAULTS_BY_YEAR`).
 * The amounts are divided by the area of the whole field, also when only a zone was grazed,
 * because the balance is a field average.
 *
 * Days are calendar days in the Netherlands (Europe/Amsterdam): a date-only value (midnight UTC)
 * and a moment in Dutch time both count on their Dutch calendar day, so a timeframe from 1 January
 * 00:00 to 31 December 23:59:59.999 in Amsterdam covers exactly that year.
 *
 * Grazings on another field are ignored. Grazings without a field, on a field without an area,
 * without hours, of an unknown herd or of an animal category without defaults get no activity and
 * are listed in `incompleteRecords`. Whether the field has grassland on the grazing days is checked
 * when the grazing is recorded (see `addGrazing` in fdm-core), not here. A grass check warns when
 * the grass eaten during a grazing exceeds the estimated grass on offer.
 *
 * @param input - The field, its grazings with their herds, and the timeframe.
 * @returns The activity per grazing and year of the defaults used (per hectare), the skipped
 *   grazings, the grass-check warnings and the defaults used.
 */
export function calculateGrazingActivity(input: GrazingActivityInput): GrazingActivityResult {
  const { field } = input
  const result: GrazingActivityResult = {
    activity: [],
    incompleteRecords: [],
    grassCheckWarnings: [],
    defaultsUsed: { years: [] },
  }
  const timeFrameStart = startOfDay(input.timeFrame.start, DUTCH_DAYS)
  const timeFrameEnd = startOfDay(input.timeFrame.end, DUTCH_DAYS)
  // A timeframe without a Dutch day, such as a field period without overlap with the timeframe
  if (timeFrameEnd < timeFrameStart) return result

  const herdsById = new Map(input.herds.map((h) => [h.l_id_herd, h]))
  const yearsUsed = new Set<number>()

  for (const grazing of input.grazings) {
    const skip = (reason: GrazingSkipReason) =>
      result.incompleteRecords.push({ l_id_grazing: grazing.l_id_grazing, reason })

    // A grazing on another field is not about this field: ignored, not reported
    if (grazing.b_id && grazing.b_id !== field.b_id) continue
    if (!grazing.b_id) {
      skip("no_field")
      continue
    }
    if (!(field.b_area > 0)) {
      skip("no_area")
      continue
    }
    if (!grazing.l_grazing_hours || grazing.l_grazing_hours <= 0) {
      skip("no_hours")
      continue
    }
    const herd = herdsById.get(grazing.l_id_herd)
    if (!herd) {
      skip("no_herd")
      continue
    }
    const group = getAnimalGroup(herd)
    if (!group) {
      skip("no_defaults")
      continue
    }

    const firstDay = max([startOfDay(grazing.l_grazing_start, DUTCH_DAYS), timeFrameStart])
    const lastDay = grazing.l_grazing_end
      ? min([startOfDay(grazing.l_grazing_end, DUTCH_DAYS), timeFrameEnd])
      : timeFrameEnd
    if (firstDay > lastDay) continue

    const animalCountPeriods = toAnimalCountPeriods(herd)
    // The days of a grazing that use the defaults of one year, summed
    const byDefaultsYear = new Map<number, GrazingActivity>()
    let grassIntakeKgDm = new Decimal(0)

    for (const day of eachDayOfInterval({ start: firstDay, end: lastDay }, DUTCH_DAYS)) {
      const animals = countAnimalsOnDay(animalCountPeriods, day.getTime())
      if (animals <= 0) continue

      const defaults = getGrazingDefaults(getYear(day, DUTCH_DAYS))
      const factors = defaults.groups[group]
      const rates = getGrazingRatesPerHour(factors)
      yearsUsed.add(defaults.year)

      // The hours of excretion on pasture, up to the most hours per day of the group
      const hours = Math.min(grazing.l_grazing_hours, factors.maxHoursPerDay)
      const animalHours = new Decimal(animals).times(hours)
      // The grass eaten has its own rule per day instead
      const intake = new Decimal(grassIntakePerDay(factors, grazing.l_grazing_hours)).times(animals)
      const nExcreted = animalHours.times(rates.nExcretionG).div(1000)

      let activity = byDefaultsYear.get(defaults.year)
      if (!activity) {
        activity = {
          l_id_grazing: grazing.l_id_grazing,
          b_id: field.b_id,
          l_grazing_start: grazing.l_grazing_start,
          group,
          defaultsYear: defaults.year,
          grassIntake: new Decimal(0),
          nExcreted: new Decimal(0),
          p2o5Excreted: new Decimal(0),
          tan: new Decimal(0),
          volatileSolids: new Decimal(0),
        }
        byDefaultsYear.set(defaults.year, activity)
      }
      activity.grassIntake = activity.grassIntake.add(intake)
      activity.nExcreted = activity.nExcreted.add(nExcreted)
      activity.p2o5Excreted = activity.p2o5Excreted.add(
        animalHours.times(rates.p2o5ExcretionG).div(1000),
      )
      activity.tan = activity.tan.add(nExcreted.times(factors.tanShare))
      activity.volatileSolids = activity.volatileSolids.add(
        new Decimal(animals).times(factors.vsKgPerDay).times(hours / 24),
      )
      grassIntakeKgDm = grassIntakeKgDm.add(intake)
    }

    if (byDefaultsYear.size === 0) continue

    // Per hectare of the whole field
    for (const activity of byDefaultsYear.values()) {
      result.activity.push({
        ...activity,
        grassIntake: activity.grassIntake.div(field.b_area),
        nExcreted: activity.nExcreted.div(field.b_area),
        p2o5Excreted: activity.p2o5Excreted.div(field.b_area),
        tan: activity.tan.div(field.b_area),
        volatileSolids: activity.volatileSolids.div(field.b_area),
      })
    }

    // The grass regrows on every day of the grazing, also on days without animals
    const windowDays = differenceInCalendarDays(lastDay, firstDay, DUTCH_DAYS) + 1
    const check = checkGrass(grazing, field, windowDays, grassIntakeKgDm)
    if (check) result.grassCheckWarnings.push(check)
  }

  result.defaultsUsed = { years: [...yearsUsed].sort((a, b) => a - b) }
  return result
}

/**
 * Grass check: compares the grass eaten during a grazing with the estimated grass on offer on the
 * grazed area, the grass at in-grazing plus the regrowth during the grazing (see
 * `calculateGrazingAllocationArea`).
 */
function checkGrass(
  grazing: GrazingBalanceGrazing,
  field: GrazingBalanceField,
  days: number,
  grassIntakeKgDm: Decimal,
): GrazingGrassCheck | null {
  const areaGrazed = grazing.l_grazing_area_grazed
  const area =
    areaGrazed != null && areaGrazed > 0 ? Math.min(areaGrazed, field.b_area) : field.b_area
  const { grassOnOfferKgDmPerHa } = calculateGrazingAllocationArea({
    animals: 0,
    grassIntakeKgDmPerAnimalPerDay: 0,
    days,
  })
  const grassOnOfferKgDm = grassOnOfferKgDmPerHa * area
  const intake = grassIntakeKgDm.toNumber()
  if (intake <= grassOnOfferKgDm) return null
  return {
    l_id_grazing: grazing.l_id_grazing,
    b_id: field.b_id,
    grassIntakeKgDm: Math.round(intake),
    grassOnOfferKgDm: Math.round(grassOnOfferKgDm),
  }
}

export {
  grassIntakePerDay,
  getGrazingDefaults,
  getGrazingRatesPerHour,
  GRAZING_ANIMAL_GROUP_BY_CATEGORY,
  GRAZING_DEFAULTS_BY_YEAR,
  GRAZING_FIGURES_BY_YEAR,
  resolveGrazingDefaults,
  GRAZING_MANURE_COEFFICIENTS_BY_GROUP,
} from "./constants"
export type {
  GrazingAnimalGroup,
  GrazingDefaults,
  GrazingGroupFactors,
  GrazingManureCoefficients,
  GrazingRatesPerHour,
  GrazingYearFigures,
} from "./constants"
export type {
  GrazingActivity,
  GrazingActivityInput,
  GrazingActivityResult,
  GrazingBalanceField,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
  GrazingBalanceInfo,
  GrazingBalanceTerm,
  GrazingBalanceTermNumeric,
  GrazingFlagCode,
  GrazingGrassCheck,
  GrazingSkipReason,
} from "./types"
