import type { LivestockUnitFactor, LivestockUnitMethodDefinition } from "../types"
import { addMonths } from "../day"
import { NL_RVO_CATEGORIES } from "./categories"
import { NL_RVO_CLASSES, NL_RVO_SOURCES, type NlRvoClassId } from "./classes"

export { NL_RVO_CATEGORIES, type NlRvoCategory } from "./categories"
export {
  NL_RVO_CLASSES,
  NL_RVO_SOURCES,
  type NlRvoClass,
  type NlRvoClassId,
  type NlRvoSourceId,
} from "./classes"

function fromClass(id: NlRvoClassId): LivestockUnitFactor {
  const { factor, source } = NL_RVO_CLASSES[id]
  return { factor, source, class: id, fallback: false }
}

/** The day a bovine animal turns 6 months: from then on it counts 0.6. */
function sixMonthsOld(birthDay: string): string {
  return addMonths(birthDay, 6)
}

/** The 2nd birthday of a bovine animal: from then on it counts 1.0. */
function twoYearsOld(birthDay: string): string {
  return addMonths(birthDay, 24)
}

/**
 * The Dutch livestock-unit (GVE) method, for the RVO animal categories. It counts calendar days
 * in the Netherlands.
 *
 * - Cattle and water buffalo with a birth date count by their age on the day: 0.4 under 6 months,
 *   0.6 from 6 months up to the 2nd birthday ("jonger dan 2 jaar" in RVO's table), 1.0 from the
 *   2nd birthday. Without a birth date, the category's time-weighted value applies (see
 *   {@link NL_RVO_CATEGORIES}).
 * - Other categories have one value for all ages (see {@link NL_RVO_CLASSES}).
 * - A category without a class counts 0, with `source: null`.
 *
 * See {@link NL_RVO_SOURCES} for the sources and their order.
 */
export const nlRvoMethod: LivestockUnitMethodDefinition = {
  id: "nl-rvo",
  timeZone: "Europe/Amsterdam",
  sources: NL_RVO_SOURCES,
  getFactor(l_id_category, birthDay, day) {
    const category = NL_RVO_CATEGORIES[l_id_category]
    if (!category) {
      return { factor: 0, source: null, class: null, fallback: false }
    }
    if (category.kind === "class") {
      return fromClass(category.class)
    }
    if (!birthDay || !day) {
      return { factor: category.fallback, source: "rvo", class: null, fallback: true }
    }
    if (day < sixMonthsOld(birthDay)) {
      return fromClass("cattle_under_6_months")
    }
    if (day < twoYearsOld(birthDay)) {
      return fromClass("cattle_6_months_to_2_years")
    }
    return fromClass("cattle_2_years_and_over")
  },
  getFactorChangeDays(l_id_category, birthDay) {
    if (!birthDay || NL_RVO_CATEGORIES[l_id_category]?.kind !== "cattle") {
      return []
    }
    return [sixMonthsOld(birthDay), twoYearsOld(birthDay)]
  },
}
