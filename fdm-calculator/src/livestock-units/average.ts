import type {
  AverageLivestockUnits,
  LivestockUnitAssignment,
  LivestockUnitMethod,
  LivestockUnitPeriod,
} from "./types"
import { addDays, daysBetween, toDayKey } from "./day"
import { getLivestockUnitMethod } from "./methods"

/**
 * The period to average the livestock units of a year over: 1 January to 31 December for a past
 * year, and 1 January up to today for the current year. A future year has no elapsed days, so its
 * period is today only, which gives the livestock units of today.
 *
 * @param year - The calendar year.
 * @param today - Today's calendar day (`YYYY-MM-DD`) in the time zone of the method.
 * @returns The first and last day of the period, both included.
 */
export function getLivestockUnitPeriod(year: number, today: string): LivestockUnitPeriod {
  const start = `${year}-01-01`
  const end = `${year}-12-31`
  if (today < start) {
    return { start: today, end: today }
  }
  return { start, end: today < end ? today : end }
}

/**
 * Averages the livestock units (GVE) of animals over a period: for every day, the factors of the
 * animals present that day are added up, and the sum over all days is divided by the number of
 * days. An animal that is there half the period counts half.
 *
 * An assignment counts from the calendar day of its start up to, but not including, the calendar
 * day of its end, so an animal that moves between herds counts once on the day of the move, in the
 * herd it joins. The factor of each animal follows the method, for example by age (see
 * {@link getLivestockUnitFactor}).
 *
 * @param input.method - The livestock-unit method; the default is `nl-rvo`.
 * @param input.assignments - The periods in which animals were in herds, as returned by
 *   fdm-core's `getAnimalAssignmentsForFarm`.
 * @param input.period - The days to average over, both included (see
 *   {@link getLivestockUnitPeriod}).
 * @returns The average livestock units of all herds and per herd, unrounded.
 *
 * @example
 * ```ts
 * const average = calculateAverageLivestockUnits({
 *   assignments: await getAnimalAssignmentsForFarm(fdm, principal_id, b_id_farm, timeframe),
 *   period: getLivestockUnitPeriod(2025, "2026-11-30"),
 * })
 * average.total // e.g. 133.0
 * ```
 */
export function calculateAverageLivestockUnits(input: {
  method?: LivestockUnitMethod
  assignments: readonly LivestockUnitAssignment[]
  period: LivestockUnitPeriod
}): AverageLivestockUnits {
  const method = getLivestockUnitMethod(input.method)
  const { period } = input
  const days = daysBetween(period.start, period.end) + 1
  const byHerd: Record<string, number> = {}
  if (days <= 0) {
    return { total: 0, byHerd, days: 0 }
  }
  const periodEnd = addDays(period.end, 1) // exclusive

  // Sum of the factors over all days ("animal-unit days")
  let total = 0
  for (const assignment of input.assignments) {
    const first = toDayKey(assignment.l_assigning_start, method.timeZone)
    const end = assignment.l_assigning_end
      ? toDayKey(assignment.l_assigning_end, method.timeZone)
      : periodEnd
    const from = first > period.start ? first : period.start
    const to = end < periodEnd ? end : periodEnd
    byHerd[assignment.l_id_herd] ??= 0
    if (from >= to) {
      continue
    }

    const birthDay = assignment.l_birth_date
      ? toDayKey(assignment.l_birth_date, method.timeZone)
      : null
    // The factor is constant between the days on which it may change
    const cuts = method
      .getFactorChangeDays(assignment.l_id_category, birthDay)
      .filter((day) => day > from && day < to)
      .sort()
    const bounds = [from, ...cuts, to]
    let sum = 0
    for (let i = 0; i < bounds.length - 1; i++) {
      const { factor } = method.getFactor(assignment.l_id_category, birthDay, bounds[i])
      sum += factor * daysBetween(bounds[i], bounds[i + 1])
    }
    byHerd[assignment.l_id_herd] += sum
    total += sum
  }

  for (const l_id_herd of Object.keys(byHerd)) {
    byHerd[l_id_herd] /= days
  }
  return { total: total / days, byHerd, days }
}
