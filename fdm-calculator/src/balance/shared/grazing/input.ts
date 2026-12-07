import type { FdmType, PrincipalId, Timeframe } from "@nmi-agro/fdm-core"
import {
  getAnimalAssignmentsForFarm,
  getGrazingForFarm,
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
 * number of animals over time (one period with count 1 per herd assignment of an animal).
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

  const [herdRows, assignments] = await Promise.all([
    getHerdsForFarmInPeriod(fdm, principal_id, b_id_farm, period),
    getAnimalAssignmentsForFarm(fdm, principal_id, b_id_farm, period),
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

  return { grazings, herds }
}

/**
 * Selects the grazing input of one field from the grazing input of its farm.
 *
 * @param farm - The grazing input of the farm.
 * @param b_id - The field.
 * @param timeFrame - Optional: only the part of this timeframe (for example one year of a longer
 *   collected period): the grazings and herd assignments that overlap it. The selection then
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
  return { grazings, herds }
}
