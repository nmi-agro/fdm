import type { LivestockUnitFactor, LivestockUnitMethod } from "./types"
import { toDayKey } from "./day"
import { getLivestockUnitMethod } from "./methods"

/**
 * The livestock units (GVE) of one animal of a category on a day.
 *
 * With a birth date and a day, the factor follows the animal's age on that calendar day where the
 * method classes animals by age (cattle in the Dutch method). Without either, it is the
 * category's value for an animal of unknown age, which is also the value to show per animal of a
 * category.
 *
 * @param input.method - The livestock-unit method; the default is `nl-rvo`.
 * @param input.l_id_category - Animal category identifier (e.g. `rvo_101`).
 * @param input.l_birth_date - Birth date of the animal, if known.
 * @param input.date - The day to weigh the animal on, if known.
 * @returns The factor with its source and class.
 *
 * @example
 * ```ts
 * getLivestockUnitFactor({ l_id_category: "rvo_102" }).factor // 0.6
 * getLivestockUnitFactor({
 *   l_id_category: "rvo_102",
 *   l_birth_date: new Date("2024-03-01"),
 *   date: new Date("2026-06-01"),
 * }).factor // 1
 * ```
 */
export function getLivestockUnitFactor(input: {
  method?: LivestockUnitMethod
  l_id_category: string
  l_birth_date?: Date | null
  date?: Date | null
}): LivestockUnitFactor {
  const method = getLivestockUnitMethod(input.method)
  const birthDay = input.l_birth_date ? toDayKey(input.l_birth_date, method.timeZone) : null
  const day = input.date ? toDayKey(input.date, method.timeZone) : null
  return method.getFactor(input.l_id_category, birthDay, day)
}
