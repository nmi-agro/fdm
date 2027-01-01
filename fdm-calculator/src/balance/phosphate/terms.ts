import Decimal from "decimal.js"
import type {
  PhosphateCultivationDetail,
  PhosphateFertilizerDetail,
  PhosphateFieldInput,
} from "./types"
import { getMainCultivation } from "../../mineralization/prepare"
import { isCultivationGrasland } from "../../shared/grassland"
import { findHoofdteelt } from "../../shared/hoofdteelt"
import { calculateGrazingActivityOfField, toGrazingBalanceInfo } from "../shared/grazing/balance"
import { emptyPhosphateLeaching, type preparePhosphateLeaching } from "./leaching"
import { calculatePrecipitationSurplus, toPrecipitationSurplusYear } from "./precipitation-surplus"
import { calculatePhosphateRemoval } from "./removal"
import { calculatePhosphateSupply } from "./supply"
import { yearsInTimeframe } from "./supply/deposition"

/** Calendar year of a timeframe (taken at its middle, so time zones do not shift it). */
export function yearOfTimeFrame(timeFrame: { start: Date; end: Date }): number {
  return new Date((timeFrame.start.getTime() + timeFrame.end.getTime()) / 2).getFullYear()
}

/**
 * Main cultivation of a field in a year (see `getMainCultivation`), with its dates as `Date`.
 * Only cultivations on the field in that year count, so a multi-year timeframe does not give a year
 * the crop of another year; a cultivation without a start date counts for every year.
 */
export function getMainCultivationOfField(
  fieldInput: Pick<PhosphateFieldInput, "cultivations">,
  year: number,
): PhosphateFieldInput["cultivations"][number] | undefined {
  const yearStart = new Date(year, 0, 1)
  const nextYearStart = new Date(year + 1, 0, 1)
  const main = getMainCultivation(
    fieldInput.cultivations
      .map((c) => ({
        ...c,
        b_lu_start: c.b_lu_start ? new Date(c.b_lu_start) : null,
        b_lu_end: c.b_lu_end ? new Date(c.b_lu_end) : null,
      }))
      .filter(
        (c) =>
          (!c.b_lu_start || c.b_lu_start < nextYearStart) &&
          (!c.b_lu_end || c.b_lu_end >= yearStart),
      ),
    year,
  )
  return main ? fieldInput.cultivations.find((c) => c.b_lu === main.b_lu) : undefined
}

/**
 * Whether a field is grassland in a year, as the phosphate application standards decide it: its
 * hoofdteelt (the cultivation present longest between 15 May and 15 July, see `findHoofdteelt`) is
 * grassland (see `isCultivationGrasland`). A grass catch crop or a sward that ends in spring does
 * not make an arable field grassland, so the sampling depth (0–10 cm) and the mineralisation factor
 * stay those of arable land.
 */
export function isGrasslandInYear(
  fieldInput: Pick<PhosphateFieldInput, "cultivations">,
  year: number,
): boolean {
  const hoofdteelt = findHoofdteelt(
    fieldInput.cultivations.map((c) => ({
      b_lu_catalogue: c.b_lu_catalogue,
      b_lu_start: c.b_lu_start ? new Date(c.b_lu_start) : null,
      b_lu_end: c.b_lu_end ? new Date(c.b_lu_end) : null,
    })),
    year,
    true,
  )
  return hoofdteelt !== null && isCultivationGrasland(hoofdteelt.b_lu_catalogue)
}

/**
 * The PLEASE leaching of a field for a precipitation surplus (`preparePhosphateLeaching`): its soil
 * and groundwater are the same for every year of the long-term balance. The soil P status is the
 * current one, and the groundwater levels are those of the selected year.
 */
export type PhosphateLeachingContext = ReturnType<typeof preparePhosphateLeaching>

/**
 * PLEASE leaching of a field in a year (see `calculatePhosphateLeaching`), with the precipitation
 * surplus of the main cultivation of that year and of a catch crop next to it. Without a main
 * cultivation the surplus is unknown and the leaching is not calculated.
 */
function calculatePhosphateLeachingOfYear(
  fieldInput: Pick<PhosphateFieldInput, "cultivations">,
  year: number,
  context: PhosphateLeachingContext,
) {
  const main = getMainCultivationOfField(fieldInput, year)
  if (!main) {
    return emptyPhosphateLeaching([
      "Uitspoeling niet berekend: zonder hoofdteelt is het neerslagoverschot onbekend.",
    ])
  }
  return context(calculatePrecipitationSurplus(toPrecipitationSurplusYear(fieldInput, main, year)))
}

/**
 * The leaching of a field over a timeframe (kg P2O5 / ha, negative): the PLEASE leaching of each
 * calendar year that the timeframe covers (`calculatePhosphateLeachingOfYear`), times the part of
 * that year in the timeframe, in years:
 *
 * L_timeframe = Σ_y L_y · t_y
 *
 * - L_y: PLEASE leaching of calendar year y with its main cultivation (kg P2O5 / ha / year)
 * - t_y: the part of year y in the timeframe (years, `yearsInTimeframe`), in local time
 *
 * Implementation, not from PLEASE, which gives a leaching per year. For one calendar year this is its leaching per year times
 * 365 or 366 / 365, as the deposition. Returns the warnings of the other years, with their year, so a
 * year whose leaching is not calculated stays visible next to the leaching of the timeframe.
 */
function calculatePhosphateLeachingInTimeframe(
  fieldInput: Pick<PhosphateFieldInput, "cultivations">,
  timeFrame: { start: Date; end: Date },
  context: PhosphateLeachingContext,
  known: { year: number; leaching: ReturnType<typeof calculatePhosphateLeachingOfYear> },
) {
  let total = new Decimal(0)
  const warnings: string[] = []
  for (let y = timeFrame.start.getFullYear(); y <= timeFrame.end.getFullYear(); y++) {
    const start = new Date(Math.max(timeFrame.start.getTime(), new Date(y, 0, 1).getTime()))
    // Until the end of 31 December, so a timeframe that ends later that day keeps its last day
    const end = new Date(
      Math.min(timeFrame.end.getTime(), new Date(y, 11, 31, 23, 59, 59, 999).getTime()),
    )
    if (end < start) continue
    const leaching =
      y === known.year ? known.leaching : calculatePhosphateLeachingOfYear(fieldInput, y, context)
    total = total.add(leaching.total.times(yearsInTimeframe({ start, end })))
    if (y !== known.year) warnings.push(...leaching.warnings.map((w) => `${y}: ${w}`))
  }
  return { total, warnings }
}

/**
 * The balance terms of a field for one timeframe (kg P2O5 / ha): supply, removal, leaching and
 * balance.
 *
 * balance = supply + removal + leaching (removal and leaching negative)
 *
 * The leaching is the PLEASE leaching of each calendar year of the timeframe, with the main
 * cultivation of that year (see `calculatePhosphateLeaching`), times the part of the year in the
 * timeframe (see `calculatePhosphateLeachingInTimeframe`).
 * Unlike nitrate in the nitrogen balance it is part of the balance: it is estimated from the P
 * status of the soil and the water flux, not from the surplus, so it does not depend on the balance
 * itself. Supply and removal include grazing (see
 * `calculateGrazingActivity`). Used for the selected year and for each earlier year of the
 * long-term average.
 *
 * @param fieldInput - The field input of the timeframe.
 * @param fertilizerDetails - The fertilizer details by `p_id_catalogue`.
 * @param cultivationDetails - The cultivation details by `b_lu_catalogue`.
 * @param timeFrame - The timeframe.
 * @param leachingContext - The leaching of the field for a precipitation surplus.
 * @param warnings - Receives the missing data that make the balance incomplete.
 * @returns The supply, removal, leaching and balance of the timeframe. `leaching` is the leaching
 *   per year of the year of the timeframe (its middle), with its details; `leachingInTimeframe` is
 *   the leaching over the whole timeframe, the part of `balance`.
 */
export function calculatePhosphateFieldTerms(
  fieldInput: PhosphateFieldInput,
  fertilizerDetails: Map<string, PhosphateFertilizerDetail>,
  cultivationDetails: Map<string, PhosphateCultivationDetail>,
  timeFrame: { start: Date; end: Date },
  leachingContext: PhosphateLeachingContext,
  warnings: string[],
) {
  const year = yearOfTimeFrame(timeFrame)
  const isGrassland = isGrasslandInYear(fieldInput, year)
  // What grazing animals ate and excreted on the field in the timeframe
  const grazing = calculateGrazingActivityOfField(fieldInput, timeFrame)
  const grazingActivity = grazing?.activity ?? []
  const supply = calculatePhosphateSupply(
    fieldInput,
    fertilizerDetails,
    cultivationDetails,
    isGrassland,
    timeFrame,
    grazingActivity,
  )
  const removal = calculatePhosphateRemoval(
    fieldInput,
    cultivationDetails,
    timeFrame,
    warnings,
    grazingActivity,
  )
  const leachingOfYear = calculatePhosphateLeachingOfYear(fieldInput, year, leachingContext)
  const inTimeframe = calculatePhosphateLeachingInTimeframe(
    fieldInput,
    timeFrame,
    leachingContext,
    {
      year,
      leaching: leachingOfYear,
    },
  )
  const leaching = {
    ...leachingOfYear,
    warnings: [...new Set([...leachingOfYear.warnings, ...inTimeframe.warnings])],
  }
  const leachingInTimeframe = inTimeframe.total
  const balance = supply.total.add(removal.total).add(leachingInTimeframe)
  return {
    isGrassland,
    supply,
    removal,
    leaching,
    leachingInTimeframe,
    balance,
    grazingInfo: grazing ? toGrazingBalanceInfo(grazing) : undefined,
  }
}
