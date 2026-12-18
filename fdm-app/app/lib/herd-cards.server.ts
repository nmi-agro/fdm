import type { Timeframe } from "@nmi-agro/fdm-core"
import { calculateAverageLivestockUnits } from "@nmi-agro/fdm-calculator"
import {
  getAnimalsForFarm,
  getCensusForFarm,
  getGrazingCalendarForFarm,
  getHerdsForFarm,
} from "@nmi-agro/fdm-core"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { compareByAnimalCategory } from "~/lib/animal-category-order"
import { fdm } from "~/lib/fdm.server"
import { farmTodayKey, toDayKey } from "~/lib/grazing-dates"
import { getHerdMoveTargets, type HerdMoveTarget } from "~/lib/herd-moves.server"
import { getAssignmentsForPeriod, livestockUnitPeriodForYear } from "~/lib/livestock-units.server"
import { serverNow } from "~/lib/server-now.server"

/** What a herd card shows about the grazing of its herd today. */
export interface HerdGrazingStatus {
  type: "grazing_now" | "planned" | "idle"
  /** The field the herd grazes now (`grazing_now`). */
  fieldName?: string | null
  /** The first day of the next planned grazing, e.g. "3 mei" (`planned`). */
  dateStr?: string | null
}

/**
 * Whether a herd grazes today, and otherwise its next planned grazing. Grazing dates are calendar
 * days (midnight UTC), so days are compared, not moments: a grazing of one day ends at the start
 * of that day and still runs all day.
 *
 * @param grazings - The grazings of the herd.
 * @param todayKey - Today's calendar day (`YYYY-MM-DD`) in the Netherlands.
 * @returns The status for the herd card.
 */
export function herdGrazingStatus(
  grazings: Array<{
    l_grazing_start: Date | string
    l_grazing_end?: Date | string | null
    b_name?: string | null
  }>,
  todayKey: string,
): HerdGrazingStatus {
  const dayKey = (date: Date | string) => toDayKey(new Date(date))
  const current = grazings.find(
    (g) =>
      dayKey(g.l_grazing_start) <= todayKey &&
      dayKey(g.l_grazing_end ?? g.l_grazing_start) >= todayKey,
  )
  if (current) return { type: "grazing_now", fieldName: current.b_name ?? "onbekend perceel" }
  const planned = grazings
    .filter((g) => dayKey(g.l_grazing_start) > todayKey)
    .sort(
      (a, b) => new Date(a.l_grazing_start).getTime() - new Date(b.l_grazing_start).getTime(),
    )[0]
  if (planned) {
    return {
      type: "planned",
      // The stored calendar day, read from its key, so it is the same day in any time zone
      dateStr: format(new Date(`${dayKey(planned.l_grazing_start)}T12:00:00`), "d MMM", {
        locale: nl,
      }),
    }
  }
  return { type: "idle" }
}

/** A herd as its card on the Melkvee overview and the Vee page shows it. */
export interface HerdCardData {
  l_id_herd: string
  l_herd_name: string
  l_id_category: string
  l_category: string | null
  /** Species of the herd's category, e.g. `cattle`. */
  l_specie: string | null
  /** Number of animals in the herd now. */
  count: number
  /**
   * Of those, the animals with a life number. A herd with such animals is kept per animal, so its
   * card offers no quick count of −/+.
   */
  identified: number
  /**
   * Livestock units (GVE) of the herd, unrounded: averaged over the calendar year (up to today
   * this year), or of today for a future year, see `lsuBasis`.
   */
  lsu: number
  /** What `lsu` covers: the average over the year, or today (for a future year). */
  lsuBasis: "year" | "today"
  /** Livestock units (GVE) of the herd today, unrounded; `null` outside the current year. */
  lsuToday: number | null
  status: HerdGrazingStatus
  /** The other herds that all animals of this herd can move to together. */
  moveTargets: HerdMoveTarget[]
}

/**
 * The herds of a farm with their number of animals, their livestock units and whether they graze
 * today, for the herd cards. A herd grazes now when a grazing covers this moment; otherwise its
 * next planned grazing in the timeframe is shown.
 *
 * @param principal_id - The user who asks.
 * @param b_id_farm - The farm.
 * @param timeframe - The calendar year whose grazings count.
 * @param year - The calendar year whose average livestock units the cards show.
 * @returns One entry per herd, ordered by animal category (RVO code, `rvo_100` first) and name.
 */
export async function getHerdCards(
  principal_id: string,
  b_id_farm: string,
  timeframe: Timeframe,
  year: number,
): Promise<HerdCardData[]> {
  const period = livestockUnitPeriodForYear(year)
  const [herds, census, grazings, animals, assignments] = await Promise.all([
    getHerdsForFarm(fdm, principal_id, b_id_farm),
    // The animals now, as fdm-core counts them when a count is changed
    getCensusForFarm(fdm, principal_id, b_id_farm),
    getGrazingCalendarForFarm(fdm, principal_id, b_id_farm, timeframe),
    // The sex of each animal decides which herds its herd can move to
    getAnimalsForFarm(fdm, principal_id, b_id_farm),
    getAssignmentsForPeriod(principal_id, b_id_farm, period),
  ])
  const censusMap = new Map(census.map((c) => [c.l_id_herd, c.count]))
  const { byHerd: lsuByHerd } = calculateAverageLivestockUnits({ assignments, period })

  const todayKey = farmTodayKey(serverNow())
  // A future year has no elapsed days, so its period is today only
  const lsuBasis = period.start === `${year}-01-01` ? "year" : "today"
  // In the current year the cards can also show the livestock units of today
  const lsuTodayByHerd =
    lsuBasis === "year" && period.end === todayKey
      ? calculateAverageLivestockUnits({
          assignments,
          period: { start: todayKey, end: todayKey },
        }).byHerd
      : null
  const ordered = [...herds].sort((a, b) =>
    compareByAnimalCategory(
      { l_id_category: a.l_id_category, name: a.l_herd_name },
      { l_id_category: b.l_id_category, name: b.l_herd_name },
    ),
  )
  return ordered.map((h) => {
    const status = herdGrazingStatus(
      grazings.filter((g) => g.l_id_herd === h.l_id_herd),
      todayKey,
    )
    const members = animals.filter((a) => a.l_id_herd === h.l_id_herd)
    return {
      l_id_herd: h.l_id_herd,
      l_herd_name: h.l_herd_name ?? "Koppel",
      l_id_category: h.l_id_category,
      l_category: h.l_category ?? null,
      l_specie: h.l_specie ?? null,
      count: censusMap.get(h.l_id_herd) ?? 0,
      identified: members.filter((a) => a.l_id_eartag).length,
      lsu: lsuByHerd[h.l_id_herd] ?? 0,
      lsuBasis,
      lsuToday: lsuTodayByHerd ? (lsuTodayByHerd[h.l_id_herd] ?? 0) : null,
      status,
      moveTargets: getHerdMoveTargets(
        h.l_id_category,
        members.map((a) => a.l_sex),
        herds.filter((other) => other.l_id_herd !== h.l_id_herd),
      ),
    }
  })
}
