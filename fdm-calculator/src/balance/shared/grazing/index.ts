import Decimal from "decimal.js"
import type {
  GrazingBalanceField,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
  GrazingFieldTerms,
  GrazingFlagCode,
  GrazingGrassCheck,
  GrazingTerm,
  GrazingTermsInput,
  GrazingTermsResult,
} from "./types"
import { calculateGrazingAllocationArea } from "../../../grazing/allocation"
import { farmDay } from "../../../shared/day"
import {
  EF_N2O_GRAZING,
  getGrazingDefaults,
  getGrazingRatesPerHour,
  GRAZING_ANIMAL_GROUP_BY_CATEGORY,
  GRAZING_MANURE_COEFFICIENTS_BY_GROUP,
} from "./constants"

/** Most hours on pasture that count on one day. */
const MAX_HOURS_PER_DAY = 24

const MS_PER_DAY = 86_400_000

type TermKey = Exclude<keyof GrazingFieldTerms, "b_id">

const TERM_KEYS: TermKey[] = [
  "grassIntake",
  "nSupply",
  "nSupplyEffective",
  "p2o5Supply",
  "tan",
  "ammoniaN",
  "nitrousOxideN",
  "eom",
  "nRemoval",
  "p2o5Removal",
]

// The balances import the Dutch calendar day from here
export { farmDay }

function emptyTerm(): GrazingTerm {
  return { total: new Decimal(0), grazings: [] }
}

function emptyFieldTerms(b_id: string): GrazingFieldTerms {
  const terms = { b_id } as GrazingFieldTerms
  for (const key of TERM_KEYS) terms[key] = emptyTerm()
  return terms
}

interface AnimalCountPeriod {
  start: number
  end: number
  count: number
}

/** The animal counts of a herd as day numbers (see {@link farmDay}); `end` is exclusive. */
function toAnimalCountPeriods(herd: GrazingBalanceHerd): AnimalCountPeriod[] {
  return herd.animalCounts.map((period) => ({
    start: farmDay(period.start),
    end: period.end ? farmDay(period.end) : Number.POSITIVE_INFINITY,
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

/**
 * The catalogue N or P₂O₅ content of the grass, as for a harvest without its own analysis: the
 * value of the grassland cultivation that applies at the start of the grazing (the latest started
 * one), else the value of the field.
 */
function selectGrassContent(
  field: GrazingBalanceField,
  grazingStart: number,
  key: "b_lu_n_harvestable" | "b_lu_p_harvestable",
): number | null {
  const cultivations = (field.grassCultivations ?? [])
    .filter(
      (c) =>
        c[key] != null &&
        (c.start == null || farmDay(c.start) <= grazingStart) &&
        (c.end == null || grazingStart <= farmDay(c.end)),
    )
    .sort(
      (a, b) =>
        (b.start?.getTime() ?? Number.MIN_SAFE_INTEGER) -
        (a.start?.getTime() ?? Number.MIN_SAFE_INTEGER),
    )
  return cultivations[0]?.[key] ?? field[key] ?? null
}

/**
 * Calculates the grazing terms of the nitrogen, phosphate and organic matter balances: what the
 * animals eat on a field and what they excrete on it, with the emissions from urine and dung on
 * pasture. Pure: it needs no database and runs in the browser.
 *
 * Per grazing and per day of the grazing inside the timeframe, with n animals on that day and h
 * hours on pasture (at most 24):
 *
 * - grass eaten (kg DM) = n × h × grass intake per hour
 * - N and P₂O₅ excreted = n × h × excretion per hour
 * - effective N = N excreted × agronomic N working coefficient of the manure of the animal group
 * - TAN = N excreted × TAN share of the animal group
 * - NH₃-N = TAN × national emission factor of the year (4,0 % in 2025), as applied manure gets the
 *   national factor of its application method without a soil correction
 * - N₂O-N = N excreted × 0,025 (mineral soils) or 0,060 (peat, `veen`)
 * - EOM = n × volatile solids per day × h / 24 × humification coefficient of the animal group
 * - N and P₂O₅ removal = grass eaten × N or P₂O₅ content of the grass
 *
 * The rates per hour come from the WUM factors of the animal group (see `GRAZING_DEFAULTS_BY_YEAR`),
 * the working and humification coefficients from `GRAZING_MANURE_COEFFICIENTS_BY_GROUP`. The grass
 * content is the catalogue value of the grassland cultivation at the start of the grazing (else of
 * the field), as for a harvest without its own analysis; without it, that removal is 0 while the
 * excreta still count (flagged). All terms are divided by the area of the whole field, also when
 * only a zone was grazed, because the balance is a field average.
 *
 * Days are calendar days in the Netherlands (Europe/Amsterdam): a date-only value (midnight UTC)
 * and a moment in Dutch time both count on their Dutch calendar day, so a timeframe from 1 January
 * 00:00 to 31 December 23:59:59.999 in Amsterdam covers exactly that year.
 *
 * Grazings without a field, on a field without an area, without hours, on a field without grassland,
 * of an unknown herd or of an animal category without defaults get no terms and are listed in
 * `incompleteRecords`. On a day with a recorded harvest (cut) of the field, the removal of that day
 * is skipped to avoid double counting; the other days of the grazing still count.
 *
 * @param input - Fields, herds, grazings and timeframe.
 * @returns The terms per field (per hectare, positive values) with the contribution per grazing,
 *   the skipped grazings, flags, grass-check warnings and the defaults used.
 */
export function calculateGrazingTerms(input: GrazingTermsInput): GrazingTermsResult {
  const fieldsById = new Map(input.fields.map((f) => [f.b_id, f]))
  const herdsById = new Map(input.herds.map((h) => [h.l_id_herd, h]))
  const timeFrameStart = farmDay(input.timeFrame.start)
  const timeFrameEnd = farmDay(input.timeFrame.end)

  const result: GrazingTermsResult = {
    // No prototype, so a field id such as `constructor` is an ordinary key
    fields: Object.create(null) as GrazingTermsResult["fields"],
    incompleteRecords: [],
    flags: [],
    grassCheckWarnings: [],
    defaultsUsed: { years: [] },
  }
  const yearsUsed = new Set<number>()

  for (const grazing of input.grazings) {
    const skip = (reason: GrazingTermsResult["incompleteRecords"][number]["reason"]) =>
      result.incompleteRecords.push({ l_id_grazing: grazing.l_id_grazing, reason })

    const field = grazing.b_id ? fieldsById.get(grazing.b_id) : undefined
    if (!field) {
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
    if (!field.isGrassland) {
      skip("no_grassland")
      continue
    }
    const herd = herdsById.get(grazing.l_id_herd)
    if (!herd) {
      skip("no_herd")
      continue
    }
    // Own keys only, so that a category such as `constructor` gets no inherited value
    const group =
      herd.l_id_category &&
      Object.prototype.hasOwnProperty.call(GRAZING_ANIMAL_GROUP_BY_CATEGORY, herd.l_id_category)
        ? GRAZING_ANIMAL_GROUP_BY_CATEGORY[herd.l_id_category]
        : undefined
    if (!group) {
      skip("no_defaults")
      continue
    }

    const grazingStart = farmDay(grazing.l_grazing_start)
    const grazingEnd = grazing.l_grazing_end ? farmDay(grazing.l_grazing_end) : timeFrameEnd
    const firstDay = Math.max(grazingStart, timeFrameStart)
    const lastDay = Math.min(grazingEnd, timeFrameEnd)
    if (firstDay > lastDay) continue

    const flag = (code: GrazingFlagCode) =>
      result.flags.push({ l_id_grazing: grazing.l_id_grazing, b_id: field.b_id, code })

    const hours = Math.min(grazing.l_grazing_hours, MAX_HOURS_PER_DAY)
    const manure = GRAZING_MANURE_COEFFICIENTS_BY_GROUP[group]
    const nContent = selectGrassContent(field, grazingStart, "b_lu_n_harvestable")
    const pContent = selectGrassContent(field, grazingStart, "b_lu_p_harvestable")
    // On the day of a cut the grass is harvested, so the grazing removal of that day is skipped;
    // the other days of the grazing still count
    const cutDays = new Set((field.harvestDates ?? []).map((date) => farmDay(date)))
    let removalSkipped = false
    const efN2O = field.b_soiltype_agr === "veen" ? EF_N2O_GRAZING.peat : EF_N2O_GRAZING.mineral
    const animalCountPeriods = toAnimalCountPeriods(herd)

    const sums = Object.fromEntries(TERM_KEYS.map((key) => [key, new Decimal(0)])) as Record<
      TermKey,
      Decimal
    >
    let grassIntakeKgDm = new Decimal(0)
    let days = 0

    for (let day = firstDay; day <= lastDay; day += MS_PER_DAY) {
      const animals = countAnimalsOnDay(animalCountPeriods, day)
      if (animals <= 0) continue
      days++

      const year = new Date(day).getUTCFullYear()
      const defaults = getGrazingDefaults(year)
      const factors = defaults.groups[group]
      const rates = getGrazingRatesPerHour(factors)
      yearsUsed.add(defaults.year)

      const animalHours = new Decimal(animals).times(hours)
      const intake = animalHours.times(rates.grassIntakeKgDm)
      const nExcreted = animalHours.times(rates.nExcretionG).div(1000)
      const p2o5Excreted = animalHours.times(rates.p2o5ExcretionG).div(1000)
      const tan = nExcreted.times(factors.tanShare)
      const eom = new Decimal(animals)
        .times(factors.vsKgPerDay)
        .times(hours / 24)
        .times(manure.humificationCoefficient)
      const isCutDay = cutDays.has(day)
      if (isCutDay) removalSkipped = true
      const nRemoval = isCutDay ? new Decimal(0) : intake.times(nContent ?? 0).div(1000)
      const p2o5Removal = isCutDay ? new Decimal(0) : intake.times(pContent ?? 0).div(1000)

      const values: Record<TermKey, Decimal> = {
        grassIntake: intake,
        nSupply: nExcreted,
        nSupplyEffective: nExcreted.times(manure.nWorkingCoefficient),
        p2o5Supply: p2o5Excreted,
        tan,
        ammoniaN: tan.times(defaults.efNh3National),
        nitrousOxideN: nExcreted.times(efN2O),
        eom,
        nRemoval,
        p2o5Removal,
      }
      for (const key of TERM_KEYS) sums[key] = sums[key].add(values[key])
      grassIntakeKgDm = grassIntakeKgDm.add(intake)
    }

    if (days === 0) continue
    if (removalSkipped) flag("removal_skipped_harvest")
    if (nContent == null) flag("n_content_missing")
    if (pContent == null) flag("p_content_missing")

    const fieldTerms = (result.fields[field.b_id] ??= emptyFieldTerms(field.b_id))
    for (const key of TERM_KEYS) {
      const value = sums[key].div(field.b_area)
      const term = fieldTerms[key]
      term.total = term.total.add(value)
      term.grazings.push({ l_id_grazing: grazing.l_id_grazing, value })
    }

    // The grass regrows on every day of the grazing, also on days without animals
    const windowDays = (lastDay - firstDay) / MS_PER_DAY + 1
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
  getGrazingDefaults,
  getGrazingRatesPerHour,
  EF_N2O_GRAZING,
  GRAZING_ANIMAL_GROUP_BY_CATEGORY,
  GRAZING_DEFAULTS_BY_YEAR,
  GRAZING_MANURE_COEFFICIENTS_BY_GROUP,
} from "./constants"
export type {
  GrazingAnimalGroup,
  GrazingDefaults,
  GrazingGroupFactors,
  GrazingManureCoefficients,
  GrazingRatesPerHour,
} from "./constants"
export type {
  GrazingBalanceField,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
  GrazingBalanceInfo,
  GrazingBalanceTerm,
  GrazingBalanceTermNumeric,
  GrazingFieldTerms,
  GrazingFlagCode,
  GrazingGrassCheck,
  GrazingGrassCultivation,
  GrazingSkipReason,
  GrazingTerm,
  GrazingTermItem,
  GrazingTermsInput,
  GrazingTermsResult,
} from "./types"
