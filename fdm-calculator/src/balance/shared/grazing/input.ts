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
import type { GrazingBalanceGrazing, GrazingBalanceHerd } from "./types"
import { farmDay, getEndOfDutchDay, getStartOfDutchDay } from "../../../shared/day"

/**
 * The grazing of a field, as the balances take it in their field input: the grazings on the field
 * and the herds of these grazings with their number of animals over time.
 */
export interface FieldGrazingInput {
  /** The grazings on the field that overlap the timeframe. */
  grazings: GrazingBalanceGrazing[]
  /** The herds of these grazings, with the number of animals over time. */
  herds: GrazingBalanceHerd[]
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

// The Dutch calendar days of the queries are shared with the balances
export { getEndOfDutchDay, getStartOfDutchDay }

/**
 * Collects the grazings of a farm that overlap a timeframe, with the herds that grazed and their
 * number of animals over time (one period with count 1 per herd assignment of an animal), and the
 * dates of the grassland harvests (cuts) of the grazed fields.
 *
 * Call it inside the transaction of the balance input collection.
 *
 * @param fdm - The FDM instance or transaction.
 * @param principal_id - The principal that collects the input.
 * @param b_id_farm - The farm.
 * @param timeframe - The timeframe of the balance. Without a start or end, no grazing is collected.
 * @param b_id - Optional field: collect only the grazings on this field, so that a field without
 *   grazing needs no queries for herds and animals.
 * @returns The grazings and herds of the farm.
 */
export async function collectGrazingInputForFarm(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  timeframe: Timeframe,
  b_id?: string,
): Promise<FarmGrazingInput> {
  if (!timeframe.start || !timeframe.end) {
    return { grazings: [], herds: [] }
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
    return { grazings: [], herds: [] }
  }

  const grazedFieldIds = new Set(
    grazingRows.map((g) => g.b_id).filter((id): id is string => id != null),
  )
  const [herdRows, assignments, grassHarvests] = await Promise.all([
    getHerdsForFarmInPeriod(fdm, principal_id, b_id_farm, period),
    getAnimalAssignmentsForFarm(fdm, principal_id, b_id_farm, period),
    readGrassHarvests(fdm, principal_id, b_id_farm, grazedFieldIds, period, b_id),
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

  // The cut dates of the harvests of the grassland cultivations of the grazed fields
  const grassCutDates: GrazingFieldGrassCut[] = []
  for (const { b_id: fieldId, harvests } of grassHarvests) {
    for (const harvest of harvests) {
      if (harvest.b_lu_harvest_date) {
        grassCutDates.push({ b_id: fieldId, date: harvest.b_lu_harvest_date })
      }
    }
  }

  return { grazings, herds, ...(grassCutDates.length > 0 ? { grassCutDates } : {}) }
}

/**
 * Reads the harvests of the grassland cultivations of the grazed fields in a period, for their
 * cut dates. For one field (`b_id`) it reads only that field and its grassland cultivations;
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
 *   collected period): the grazings, herd assignments and cuts that overlap it. The selection then
 *   equals a collection for the timeframe itself.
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
  // Cuts only matter on grazing days, so only those within the (whole-day) timeframe
  const grassCutDates = farm.grassCutDates?.filter(
    (c) =>
      c.b_id === b_id &&
      (!frame || (c.date.getTime() >= frame.start && c.date.getTime() <= frame.end)),
  )
  return {
    grazings,
    herds,
    ...(grassCutDates && grassCutDates.length > 0 ? { grassCutDates } : {}),
  }
}
