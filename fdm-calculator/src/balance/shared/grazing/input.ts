import type {
  AnimalAssignmentOfFarm,
  FdmType,
  Grazing,
  Herd,
  PrincipalId,
  Timeframe,
} from "@nmi-agro/fdm-core"
import {
  getAnimalAssignmentsForFarm,
  getAnimalAssignmentsForFarms,
  getGrazingForFarm,
  getGrazingForFarms,
  getHerdsForFarmInPeriod,
  getHerdsForFarmsInPeriod,
} from "@nmi-agro/fdm-core"
import { addDays, differenceInCalendarDays, subDays } from "date-fns"
import type { GrazingBalanceGrazing, GrazingBalanceHerd } from "./types"
import { DUTCH_DAYS } from "./index"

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

/**
 * Collects the grazings of a farm that overlap a timeframe, with the herds that grazed and their
 * number of animals over time (one period with count 1 per herd assignment of an animal).
 *
 * The queries read one day more on each side of the timeframe, so that they include the whole first
 * and last Dutch day; select the grazing of a field with the timeframe (see
 * {@link selectGrazingInputForField}) to keep exactly the Dutch days of the timeframe.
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
  // A day more on each side covers the whole first and last Dutch day of the timeframe
  const period = { start: subDays(timeframe.start, 1), end: addDays(timeframe.end, 1) }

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

  return toFarmGrazingInput(grazingRows, herdRows, assignments)
}

/**
 * Collects the grazing input of several farms at once, as {@link collectGrazingInputForFarm} does
 * for one farm: the grazings, herds and animals of all farms are read together, and the herds and
 * animals only for the farms with grazings.
 *
 * @param fdm - The FDM instance or transaction.
 * @param principal_id - The principal that collects the input. Needs read access to every farm.
 * @param farmIds - The farms.
 * @param timeframe - The timeframe of the balance. Without a start or end, no grazing is collected.
 * @returns The grazings and herds per farm. Every farm is in the map.
 */
export async function collectGrazingInputForFarms(
  fdm: FdmType,
  principal_id: PrincipalId,
  farmIds: string[],
  timeframe: Timeframe,
): Promise<Map<string, FarmGrazingInput>> {
  const result = new Map<string, FarmGrazingInput>(
    farmIds.map((b_id_farm) => [b_id_farm, { grazings: [], herds: [] }]),
  )
  if (!timeframe.start || !timeframe.end || farmIds.length === 0) {
    return result
  }
  // A day more on each side covers the whole first and last Dutch day of the timeframe
  const period = { start: subDays(timeframe.start, 1), end: addDays(timeframe.end, 1) }

  const grazingsByFarm = await getGrazingForFarms(fdm, principal_id, farmIds, period)
  const grazedFarmIds = farmIds.filter(
    (b_id_farm) => (grazingsByFarm.get(b_id_farm) ?? []).length > 0,
  )
  if (grazedFarmIds.length === 0) {
    return result
  }

  const [herdsByFarm, assignmentsByFarm] = await Promise.all([
    getHerdsForFarmsInPeriod(fdm, principal_id, grazedFarmIds, period),
    getAnimalAssignmentsForFarms(fdm, principal_id, grazedFarmIds, period),
  ])
  for (const b_id_farm of grazedFarmIds) {
    result.set(
      b_id_farm,
      toFarmGrazingInput(
        grazingsByFarm.get(b_id_farm) ?? [],
        herdsByFarm.get(b_id_farm) ?? [],
        assignmentsByFarm.get(b_id_farm) ?? [],
      ),
    )
  }
  return result
}

/**
 * Builds the grazing input of a farm from its grazings, herds and herd assignments: only the herds
 * of the grazings, each with one period with count 1 per assignment of an animal.
 */
function toFarmGrazingInput(
  grazingRows: Grazing[],
  herdRows: Herd[],
  assignments: AnimalAssignmentOfFarm[],
): FarmGrazingInput {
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
 * @param timeFrame - Optional: only the Dutch days of this timeframe (for example one year of a
 *   longer collected period): the grazings and herd assignments with a day in it. The selection
 *   then equals a collection for the timeframe itself.
 * @returns The grazings on the field with their herds, or `undefined` when the field has no
 *   grazing, so that the field input stays as it was.
 */
export function selectGrazingInputForField(
  farm: FarmGrazingInput,
  b_id: string,
  timeFrame?: { start: Date; end: Date },
): FieldGrazingInput | undefined {
  // Whole Dutch days, as calculateGrazingActivity counts them: a grazing that ends on the first day
  // (also before the timeframe's own start) or starts on the last day is kept
  const days = (later: Date, earlier: Date) => differenceInCalendarDays(later, earlier, DUTCH_DAYS)
  const grazings = farm.grazings.filter(
    (g) =>
      g.b_id === b_id &&
      (!timeFrame ||
        (days(g.l_grazing_start, timeFrame.end) <= 0 &&
          (g.l_grazing_end == null || days(g.l_grazing_end, timeFrame.start) >= 0))),
  )
  if (grazings.length === 0) return undefined
  const herdIds = new Set(grazings.map((g) => g.l_id_herd))
  const herds = farm.herds
    .filter((h) => herdIds.has(h.l_id_herd))
    .map((herd) =>
      timeFrame
        ? {
            ...herd,
            // An assignment runs up to, but not including, its end day: keep those with a day
            // within the timeframe
            animalCounts: herd.animalCounts.filter(
              (c) =>
                days(c.start, timeFrame.end) <= 0 &&
                (c.end == null || days(c.end, timeFrame.start) > 0),
            ),
          }
        : herd,
    )
  return { grazings, herds }
}
