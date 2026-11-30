import { getLivestockUnitPeriod, type LivestockUnitPeriod } from "@nmi-agro/fdm-calculator"
import { type AnimalAssignmentOfFarm, getAnimalAssignmentsForFarm } from "@nmi-agro/fdm-core"
import { fdm } from "~/lib/fdm.server"
import { farmTodayKey } from "~/lib/grazing-dates"
import { serverNow } from "~/lib/server-now.server"

const MS_PER_DAY = 86_400_000

/**
 * The days a calendar year's average livestock units (GVE) count: the whole year for a past year,
 * 1 January up to today for the current year, and today for a future year.
 *
 * @param year - The calendar year.
 * @returns The first and last day, both included, as `YYYY-MM-DD`.
 */
export function livestockUnitPeriodForYear(year: number): LivestockUnitPeriod {
  return getLivestockUnitPeriod(year, farmTodayKey(serverNow()))
}

/**
 * The herd assignments of a farm that can count in a period, for `calculateAverageLivestockUnits`
 * and `calculateGrazingMetrics`. The read takes a day extra on both sides: the calculator counts
 * calendar days in the Netherlands and leaves out what falls outside the period.
 *
 * @param principal_id - The user who asks.
 * @param b_id_farm - The farm.
 * @param period - The days to count, as `YYYY-MM-DD`.
 * @returns The assignments with the herd's category and the animal's birth date.
 */
export function getAssignmentsForPeriod(
  principal_id: string,
  b_id_farm: string,
  period: LivestockUnitPeriod,
): Promise<AnimalAssignmentOfFarm[]> {
  return getAnimalAssignmentsForFarm(fdm, principal_id, b_id_farm, {
    start: new Date(Date.parse(`${period.start}T00:00:00.000Z`) - MS_PER_DAY),
    end: new Date(Date.parse(`${period.end}T23:59:59.999Z`) + MS_PER_DAY),
  })
}
