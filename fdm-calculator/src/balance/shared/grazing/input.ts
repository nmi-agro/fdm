import type { Cultivation, FdmType, Harvest, PrincipalId, Timeframe } from "@nmi-agro/fdm-core"
import {
  getAnimalAssignmentsForFarm,
  getCultivations,
  getCultivationsForFarm,
  getGrazingForFarm,
  getHarvests,
  getHarvestsForFarm,
  getHerdsForFarmInPeriod,
} from "@nmi-agro/fdm-core"
import { subYears } from "date-fns"
import type { GrazingBalanceGrazing, GrazingBalanceHerd } from "./types"
import { PHOSPHATE_HISTORY_YEARS } from "../../phosphate/long-term"
import { farmDay } from "./index"

/**
 * The grazing of a field, as the balances take it in their field input: the grazings on the field,
 * the herds of these grazings with their number of animals over time, and the current date.
 */
export interface FieldGrazingInput {
  /** The grazings on the field that overlap the timeframe. */
  grazings: GrazingBalanceGrazing[]
  /** The herds of these grazings, with the number of animals over time. */
  herds: GrazingBalanceHerd[]
  /**
   * The current date (midnight UTC of the calendar day in the Netherlands): days after it count as
   * planned. It is part of the input, so that a cached balance is recalculated on a new day.
   */
  today: Date
  /**
   * Optional: the analysed grass contents of the grassland harvests of the field, from the
   * timeframe and the {@link GRASS_ANALYSIS_LOOKBACK_YEARS} years before it. An analysis of an
   * earlier year counts when management and weather are similar; the most recent one on or before
   * the start of a grazing is used.
   */
  grassAnalyses?: GrazingFieldGrassAnalysis[]
  /**
   * Optional: the dates of the grassland harvests (cuts) of the field, through the end of the last
   * Dutch day of the timeframe. A cut on a grazing day skips the grazing removal of that day; these
   * dates also cover a cut later on the last day when the timeframe ends at its midnight.
   */
  grassCutDates?: GrazingFieldGrassCut[]
}

/** A grassland harvest (cut) of a field. */
export interface GrazingFieldGrassCut {
  b_id: string
  /** Date of the harvest. */
  date: Date
}

/** The analysed grass contents of a grassland harvest of a field. */
export interface GrazingFieldGrassAnalysis {
  b_id: string
  /** Date of the harvest. */
  date: Date
  /** N content of the grass (g N / kg DM). */
  b_lu_n_harvestable: number | null
  /** P content of the grass (g P₂O₅ / kg DM). */
  b_lu_p_harvestable: number | null
}

/**
 * The number of years before the timeframe in which the input collection looks for grass analyses
 * of a grazed field, as for the long-term phosphate balance.
 */
export const GRASS_ANALYSIS_LOOKBACK_YEARS = 4

/**
 * The grazing of all fields of a farm; see {@link selectGrazingInputForField}.
 */
export type FarmGrazingInput = FieldGrazingInput

/** Options of the balance input collections for grazing. */
export interface GrazingInputOptions {
  /**
   * The grazing input from {@link collectGrazingInputForBalances}, when one request calculates
   * more than one balance: the input collection then selects its timeframe from it and reads no
   * grazing data itself. It must be collected for the same farm, and for the same field when the
   * input is collected for one field.
   */
  grazing?: FarmGrazingInput
}

/**
 * The timeframe to select from a shared grazing input, or `undefined` when the timeframe is open.
 */
export function grazingFrame(timeframe: Timeframe): { start: Date; end: Date } | undefined {
  return timeframe.start && timeframe.end
    ? { start: timeframe.start, end: timeframe.end }
    : undefined
}

const dutchDayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Amsterdam",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/**
 * The current calendar day in the Netherlands, as midnight UTC of that day.
 *
 * @param now - The current moment. Defaults to now.
 * @returns Midnight UTC of the current day in the Netherlands.
 */
export function getGrazingToday(now: Date = new Date()): Date {
  return new Date(`${dutchDayFormat.format(now)}T00:00:00.000Z`)
}

/**
 * The first moment of the calendar day in the Netherlands that contains `date`: the Dutch midnight
 * that starts it. `calculateGrazingTerms` counts whole Dutch days, so a grazing that ends on the
 * first day of a timeframe counts that day, also when it ends before the timeframe's own start.
 */
export function getStartOfDutchDay(date: Date): Date {
  const day = dutchDayFormat.format(date)
  // Noon UTC of the calendar day before is always on the Dutch day before
  const dayBefore = new Date(Date.parse(`${day}T12:00:00.000Z`) - 86_400_000)
  return new Date(getEndOfDutchDay(dayBefore).getTime() + 1)
}

/**
 * The last moment of the calendar day in the Netherlands that contains `date`: 1 ms before the next
 * Dutch midnight. `calculateGrazingTerms` counts whole Dutch days, so the queries for its input
 * should include the whole last day of the timeframe.
 */
export function getEndOfDutchDay(date: Date): Date {
  const day = dutchDayFormat.format(date)
  const nextUtcMidnight = Date.parse(`${day}T00:00:00.000Z`) + 86_400_000
  // The Netherlands is 1 (winter) or 2 (summer) hours ahead of UTC
  for (const offsetHours of [1, 2]) {
    const nextDutchMidnight = nextUtcMidnight - offsetHours * 3_600_000
    if (
      dutchDayFormat.format(new Date(nextDutchMidnight)) !== day &&
      dutchDayFormat.format(new Date(nextDutchMidnight - 1)) === day
    ) {
      return new Date(nextDutchMidnight - 1)
    }
  }
  return new Date(nextUtcMidnight - 1)
}

/**
 * Collects the grazings of a farm that overlap a timeframe, with the herds that grazed and their
 * number of animals over time (one period with count 1 per herd assignment of an animal), and the
 * grass analyses of the grazed fields from the timeframe and the
 * {@link GRASS_ANALYSIS_LOOKBACK_YEARS} years before it.
 *
 * Call it inside the transaction of the balance input collection.
 *
 * @param fdm - The FDM instance or transaction.
 * @param principal_id - The principal that collects the input.
 * @param b_id_farm - The farm.
 * @param timeframe - The timeframe of the balance. Without a start or end, no grazing is collected.
 * @param b_id - Optional field: collect only the grazings on this field, so that a field without
 *   grazing needs no queries for herds and animals.
 * @returns The grazings, herds and current date of the farm.
 */
export async function collectGrazingInputForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  timeframe: Timeframe,
  b_id?: string,
): Promise<FarmGrazingInput> {
  const today = getGrazingToday()
  if (!timeframe.start || !timeframe.end) {
    return { grazings: [], herds: [], today }
  }
  // The queries include the whole first and last Dutch day of the timeframe, as the calculation does
  const period = {
    start: getStartOfDutchDay(timeframe.start),
    end: getEndOfDutchDay(timeframe.end),
  }

  const grazingRows = (
    (await getGrazingForFarm(fdm, principal_id, b_id_farm, period)) ?? []
  ).filter((g) => b_id === undefined || g.b_id === b_id)
  if (grazingRows.length === 0) {
    return { grazings: [], herds: [], today }
  }

  // Grass analyses may come from earlier years: also look back before the timeframe
  const analysisPeriod = {
    start: subYears(period.start, GRASS_ANALYSIS_LOOKBACK_YEARS),
    end: period.end,
  }
  const grazedFieldIds = new Set(
    grazingRows.map((g) => g.b_id).filter((id): id is string => id != null),
  )
  const [herdRows, assignments, grassHarvests] = await Promise.all([
    getHerdsForFarmInPeriod(fdm, principal_id, b_id_farm, period),
    getAnimalAssignmentsForFarm(fdm, principal_id, b_id_farm, period),
    readGrassHarvests(fdm, principal_id, b_id_farm, grazedFieldIds, analysisPeriod, b_id),
  ])

  const grazings: GrazingBalanceGrazing[] = grazingRows.map((g) => ({
    l_id_grazing: g.l_id_grazing,
    l_id_herd: g.l_id_herd,
    b_id: g.b_id ?? null,
    l_grazing_start: g.l_grazing_start,
    l_grazing_end: g.l_grazing_end ?? null,
    l_grazing_hours: g.l_grazing_hours ?? null,
    l_grazing_area_grazed: g.l_grazing_area_grazed,
  }))

  // Only the herds of the collected grazings, with their own assignments
  const grazedHerdIds = new Set(grazings.map((g) => g.l_id_herd))
  const herds: GrazingBalanceHerd[] = (herdRows ?? [])
    .filter((herd) => grazedHerdIds.has(herd.l_id_herd))
    .map((herd) => ({
      l_id_herd: herd.l_id_herd,
      l_id_category: herd.l_id_category,
      animalCounts: (assignments ?? [])
        .filter((a) => a.l_id_herd === herd.l_id_herd)
        .map((a) => ({ start: a.l_assigning_start, end: a.l_assigning_end, count: 1 })),
    }))

  // The analyses and cut dates of the harvests of the grassland cultivations of the grazed fields
  const grassAnalyses: GrazingFieldGrassAnalysis[] = []
  const grassCutDates: GrazingFieldGrassCut[] = []
  for (const { b_id: fieldId, harvests } of grassHarvests) {
    for (const harvest of harvests) {
      if (!harvest.b_lu_harvest_date) continue
      grassCutDates.push({ b_id: fieldId, date: harvest.b_lu_harvest_date })
      for (const analysis of harvest.harvestable?.harvestable_analyses ?? []) {
        if (analysis.b_lu_n_harvestable == null && analysis.b_lu_p_harvestable == null) continue
        grassAnalyses.push({
          b_id: fieldId,
          date: harvest.b_lu_harvest_date,
          b_lu_n_harvestable: analysis.b_lu_n_harvestable ?? null,
          b_lu_p_harvestable: analysis.b_lu_p_harvestable ?? null,
        })
      }
    }
  }

  return {
    grazings,
    herds,
    today,
    ...(grassAnalyses.length > 0 ? { grassAnalyses } : {}),
    ...(grassCutDates.length > 0 ? { grassCutDates } : {}),
  }
}

/**
 * Reads the harvests of the grassland cultivations of the grazed fields in a period, for their
 * grass analyses. For one field (`b_id`) it reads only that field and its grassland cultivations;
 * for a farm it reads all cultivations and harvests of the farm once, which costs fewer queries than
 * reading per grazed field.
 */
async function readGrassHarvests(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  grazedFieldIds: Set<string>,
  period: { start: Date; end: Date },
  b_id?: string,
): Promise<{ b_id: string; harvests: Harvest[] }[]> {
  if (grazedFieldIds.size === 0) return []
  const isGrass = (cultivation: Cultivation) => cultivation.b_lu_croprotation === "grass"

  if (b_id !== undefined) {
    const cultivations = (await getCultivations(fdm, principal_id, b_id, period)).filter(isGrass)
    const harvests = await Promise.all(
      cultivations.map((cultivation) => getHarvests(fdm, principal_id, cultivation.b_lu, period)),
    )
    return [{ b_id, harvests: harvests.flat() }]
  }

  const [cultivationsByField, harvestsByCultivation] = await Promise.all([
    getCultivationsForFarm(fdm, principal_id, b_id_farm, period),
    getHarvestsForFarm(fdm, principal_id, b_id_farm, period),
  ])
  return [...grazedFieldIds].map((fieldId) => ({
    b_id: fieldId,
    harvests: (cultivationsByField.get(fieldId) ?? [])
      .filter(isGrass)
      .flatMap((cultivation) => harvestsByCultivation.get(cultivation.b_lu) ?? []),
  }))
}

/**
 * Selects the grazing input of one field from the grazing input of its farm.
 *
 * @param farm - The grazing input of the farm.
 * @param b_id - The field.
 * @param timeFrame - Optional: only the part of this timeframe (for example one year of a longer
 *   collected period): the grazings and herd assignments that overlap it, and the grass analyses
 *   from it and the {@link GRASS_ANALYSIS_LOOKBACK_YEARS} years before it. The selection then equals
 *   a collection for the timeframe itself.
 * @returns The grazings on the field with their herds, or `undefined` when the field has no
 *   grazing, so that the field input stays as it was.
 */
export function selectGrazingInputForField(
  farm: FarmGrazingInput,
  b_id: string,
  timeFrame?: { start: Date; end: Date },
): FieldGrazingInput | undefined {
  // The same window as the queries of collectGrazingInputForFarm: whole Dutch days, so a grazing
  // that ends on the first day (also before the timeframe's own start) or starts on the last day
  // is kept, as calculateGrazingTerms counts these days
  const frame = timeFrame
    ? {
        start: getStartOfDutchDay(timeFrame.start).getTime(),
        end: getEndOfDutchDay(timeFrame.end).getTime(),
      }
    : undefined
  const grazings = farm.grazings.filter(
    (g) =>
      g.b_id === b_id &&
      (!frame ||
        (g.l_grazing_start.getTime() <= frame.end &&
          (g.l_grazing_end == null || g.l_grazing_end.getTime() >= frame.start))),
  )
  if (grazings.length === 0) return undefined
  const herdIds = new Set(grazings.map((g) => g.l_id_herd))
  const herds = farm.herds
    .filter((h) => herdIds.has(h.l_id_herd))
    .map((herd) =>
      frame
        ? {
            ...herd,
            // An assignment runs up to, but not including, its end day, as calculateGrazingTerms
            // counts it per Dutch day: keep those with a day within the timeframe
            animalCounts: herd.animalCounts.filter(
              (c) =>
                farmDay(c.start) <= farmDay(new Date(frame.end)) &&
                (c.end == null || farmDay(c.end) > farmDay(new Date(frame.start))),
            ),
          }
        : herd,
    )
  const analysisStart = frame
    ? subYears(new Date(frame.start), GRASS_ANALYSIS_LOOKBACK_YEARS).getTime()
    : Number.NEGATIVE_INFINITY
  const analysisEnd = frame ? frame.end : Number.POSITIVE_INFINITY
  const grassAnalyses = farm.grassAnalyses?.filter(
    (a) => a.b_id === b_id && a.date.getTime() >= analysisStart && a.date.getTime() <= analysisEnd,
  )
  // Cuts only matter on grazing days, so only those within the (whole-day) timeframe
  const grassCutDates = farm.grassCutDates?.filter(
    (c) =>
      c.b_id === b_id &&
      (!frame || (c.date.getTime() >= frame.start && c.date.getTime() <= frame.end)),
  )
  return {
    grazings,
    herds,
    today: farm.today,
    ...(grassAnalyses && grassAnalyses.length > 0 ? { grassAnalyses } : {}),
    ...(grassCutDates && grassCutDates.length > 0 ? { grassCutDates } : {}),
  }
}

/**
 * Collects the grazing input once for the nitrogen, phosphate and organic matter balances of a farm
 * or one of its fields. Pass it as `options.grazing` to their input collections when one request
 * calculates more than one of these balances, so that the grazings, herds, animals and grass
 * analyses are read once instead of once per balance. It covers the timeframe and the earlier years
 * of the long-term phosphate balance; each balance selects the part of its own timeframe.
 *
 * @param fdm - The FDM instance or transaction.
 * @param principal_id - The principal that collects the input.
 * @param b_id_farm - The farm.
 * @param timeframe - The timeframe of the balances.
 * @param b_id - Optional field: collect only the grazings on this field. Pass the result only to
 *   input collections of this field.
 * @param historyYears - The earlier years of the long-term phosphate balance (default 4).
 * @returns The grazing input of the farm or field.
 * @alpha
 */
export async function collectGrazingInputForBalances(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  timeframe: Timeframe,
  b_id?: string,
  historyYears: number = PHOSPHATE_HISTORY_YEARS,
): Promise<FarmGrazingInput> {
  if (!timeframe.start || !timeframe.end) {
    return { grazings: [], herds: [], today: getGrazingToday() }
  }
  return collectGrazingInputForFarm(
    fdm,
    principal_id,
    b_id_farm,
    { start: subYears(timeframe.start, Math.max(historyYears, 0)), end: timeframe.end },
    b_id,
  )
}
