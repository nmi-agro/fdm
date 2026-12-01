import type { FdmType, PrincipalId, Timeframe } from "@nmi-agro/fdm-core"
import {
  getAnimalAssignmentsForFarm,
  getGrazingForFarm,
  getHerdsForFarmInPeriod,
} from "@nmi-agro/fdm-core"
import type { GrazingBalanceGrazing, GrazingBalanceHerd } from "./types"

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
}

/**
 * The grazing of all fields of a farm; see {@link selectGrazingInputForField}.
 */
export type FarmGrazingInput = FieldGrazingInput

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
  const period = { start: timeframe.start, end: timeframe.end }

  const grazingRows = (
    (await getGrazingForFarm(fdm, principal_id, b_id_farm, period)) ?? []
  ).filter((g) => b_id === undefined || g.b_id === b_id)
  if (grazingRows.length === 0) {
    return { grazings: [], herds: [], today }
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

  return { grazings, herds, today }
}

/**
 * Selects the grazing input of one field from the grazing input of its farm.
 *
 * @param farm - The grazing input of the farm.
 * @param b_id - The field.
 * @param timeFrame - Optional: only the grazings that overlap this timeframe (for example one year
 *   of a longer collected period).
 * @returns The grazings on the field with their herds, or `undefined` when the field has no
 *   grazing, so that the field input stays as it was.
 */
export function selectGrazingInputForField(
  farm: FarmGrazingInput,
  b_id: string,
  timeFrame?: { start: Date; end: Date },
): FieldGrazingInput | undefined {
  const grazings = farm.grazings.filter(
    (g) =>
      g.b_id === b_id &&
      (!timeFrame ||
        (g.l_grazing_start.getTime() <= timeFrame.end.getTime() &&
          (g.l_grazing_end == null || g.l_grazing_end.getTime() >= timeFrame.start.getTime()))),
  )
  if (grazings.length === 0) return undefined
  const herdIds = new Set(grazings.map((g) => g.l_id_herd))
  return {
    grazings,
    herds: farm.herds.filter((h) => herdIds.has(h.l_id_herd)),
    today: farm.today,
  }
}
