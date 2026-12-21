/**
 * The facts on the farm dashboard that come from the database only: the header, the farm map,
 * the "Gegevens" strip, "Weidegang", the new-farm checklist and the attention rules that need no
 * calculation. Everything here is read in one batch of fdm-core reads per farm, so the dashboard
 * loader stays fast and can be prefetched; calculated figures load after render.
 */
import type { Geometry } from "geojson"
import {
  type FieldExclusionReason,
  getFieldExclusionReason,
  WEIDEMELK_CATEGORY_CODE,
  WEIDEMELK_MIN_HOURS_PER_DAY,
} from "@nmi-agro/fdm-calculator"
import {
  type Cultivation,
  checkPermission,
  getCultivationsForFarm,
  getDefaultDatesOfCultivations,
  getFarm,
  getFertilizerApplicationsForFarm,
  getFields,
  getGrazingIntentions,
  getHarvestsForFarm,
  getSoilAnalysesForFarm,
  listDerogations,
  listOrganicCertifications,
  listPrincipalsForFarm,
} from "@nmi-agro/fdm-core"
import { simplify } from "@turf/simplify"
import { getEffectiveHarvestable } from "~/components/blocks/harvest/utils"
import { isBcsAnalysis } from "~/lib/bcs"
import { getTimeframe } from "~/lib/calendar"
import { SOIL_ANALYSIS_MAX_AGE_YEARS } from "~/lib/farm-attention"
import { fdm } from "~/lib/fdm.server"
import { fetchGrazingCalendarMatrix } from "~/lib/grazing-calendar.server"
import { farmTodayKey } from "~/lib/grazing-dates"
import { shiftDay } from "~/lib/grazing-map"
import { GRAZING_SEASON_FIRST_MONTH, GRAZING_SEASON_LAST_MONTH } from "~/lib/grazing-status"
import { getMainCultivation } from "~/lib/hoofdteelt.server"
import { serverNow } from "~/lib/server-now.server"

/** The days before and after today in the grazing window, as on the "Melkvee" page. */
const WINDOW_DAYS_BACK = 6
const WINDOW_DAYS_AHEAD = 7

/** A soil analysis that is an NMI estimate, created by the system. */
const ESTIMATE_SOURCE = "nl-other-nmi"

const ROLE_LABELS: Record<string, string> = {
  owner: "Eigenaar",
  advisor: "Adviseur",
  researcher: "Onderzoeker",
}

/** Days of the grazing season after `todayKey` in `year` (the whole season for a later year). */
function remainingSeasonDays(year: number, todayKey: string): number {
  const seasonStart = `${year}-${String(GRAZING_SEASON_FIRST_MONTH).padStart(2, "0")}-01`
  const seasonEnd = new Date(Date.UTC(year, GRAZING_SEASON_LAST_MONTH, 0))
  const seasonEndKey = seasonEnd.toISOString().slice(0, 10)
  const from = todayKey >= seasonStart ? shiftDay(todayKey, 1) : seasonStart
  if (from > seasonEndKey) return 0
  const days = (Date.parse(seasonEndKey) - Date.parse(from)) / 86_400_000 + 1
  return Math.round(days)
}

/**
 * Reads the database facts of the farm dashboard.
 *
 * @param principal_id - The principal of the session.
 * @param b_id_farm - The farm.
 * @param calendar - The selected year (`"2026"`).
 * @param pathname - The path of the request, for the permission check.
 * @returns The facts for the header, map, data strip, grazing block, checklist and the attention
 *   rules that need no calculation.
 */
export async function getFarmDashboardFacts(
  principal_id: string,
  b_id_farm: string,
  calendar: string,
  pathname: string,
) {
  const year = Number(calendar)
  const timeframe = getTimeframe({ calendar })
  const todayKey = farmTodayKey(serverNow())
  const currentYear = Number(todayKey.slice(0, 4))
  const isCurrentYear = year === currentYear

  const [
    farm,
    fields,
    cultivationsByField,
    harvestsByCultivation,
    applicationsByField,
    soilAnalysesByField,
    organicCertifications,
    grazingIntentions,
    derogations,
    principals,
    canWrite,
  ] = await Promise.all([
    getFarm(fdm, principal_id, b_id_farm),
    getFields(fdm, principal_id, b_id_farm, timeframe),
    getCultivationsForFarm(fdm, principal_id, b_id_farm, timeframe),
    getHarvestsForFarm(fdm, principal_id, b_id_farm, timeframe),
    getFertilizerApplicationsForFarm(fdm, principal_id, b_id_farm, timeframe),
    // All analyses up to the end of the year: an older analysis still describes the soil
    getSoilAnalysesForFarm(fdm, principal_id, b_id_farm, { start: null, end: timeframe.end }),
    listOrganicCertifications(fdm, principal_id, b_id_farm),
    getGrazingIntentions(fdm, principal_id, b_id_farm),
    listDerogations(fdm, principal_id, b_id_farm),
    listPrincipalsForFarm(fdm, principal_id, b_id_farm),
    checkPermission(fdm, "farm", "write", b_id_farm, principal_id, pathname, false),
  ])

  // Main cultivation per field
  const mainByField = new Map<string, Cultivation>()
  for (const field of fields) {
    const main = getMainCultivation(cultivationsByField.get(field.b_id) ?? [], calendar)
    if (main) mainByField.set(field.b_id, main)
  }
  // A buffer strip needs no main cultivation: the calculations leave it out anyway. Other fields
  // without one can't be told apart from production fields yet, so they still count.
  const fieldsMissingMain = fields
    .filter((field) => !mainByField.has(field.b_id) && !field.b_bufferstrip)
    .map((field) => ({ b_id: field.b_id, b_name: field.b_name }))
  const area = fields.reduce((sum, field) => sum + (field.b_area ?? 0), 0)

  // Production fields: everything but buffer strips, nature and landscape elements, which the
  // calculations leave out too. Their soil analyses and harvests are what the counts are about.
  const excluded: Record<FieldExclusionReason, number> = {
    landscape_element: 0,
    nature: 0,
    bufferstrip: 0,
  }
  const excludedArea: Record<FieldExclusionReason, number> = {
    landscape_element: 0,
    nature: 0,
    bufferstrip: 0,
  }
  const productionFields = fields.filter((field) => {
    const main = mainByField.get(field.b_id)
    const reason = getFieldExclusionReason({
      b_bufferstrip: field.b_bufferstrip,
      b_lu_croprotation: main?.b_lu_croprotation,
      b_lu_catalogue: main?.b_lu_catalogue,
    })
    if (reason) {
      excluded[reason]++
      excludedArea[reason] += field.b_area ?? 0
    }
    return reason === null
  })
  const productionArea = productionFields.reduce((sum, field) => sum + (field.b_area ?? 0), 0)

  // Map: fields coloured by the crop group of their main cultivation, with a legend of the area
  // per crop. Simplified as on the field dashboard, so the payload stays small.
  const features = fields
    .filter((field) => field.b_geometry)
    .map((field) => {
      const main = mainByField.get(field.b_id)
      return {
        type: "Feature" as const,
        properties: {
          b_id: field.b_id,
          b_name: field.b_name,
          b_area: field.b_area,
          b_lu_name: main?.b_lu_name ?? null,
          b_lu_croprotation: main?.b_lu_croprotation ?? null,
          hasMainCultivation: !!main,
        },
        geometry: simplify(field.b_geometry as Geometry, { tolerance: 0.00001, highQuality: true }),
      }
    })
  // The legend names the crops themselves; the crop group only sets the colour, as on the map
  const legendByCrop = new Map<string, { name: string; croprotation: string; area: number }>()
  for (const field of fields) {
    const main = mainByField.get(field.b_id)
    if (!main) continue
    const name = main.b_lu_name ?? "Onbekend gewas"
    const croprotation = main.b_lu_croprotation ?? "other"
    const key = `${croprotation}:${name}`
    const entry = legendByCrop.get(key) ?? { name, croprotation, area: 0 }
    entry.area += field.b_area ?? 0
    legendByCrop.set(key, entry)
  }
  const legend = [...legendByCrop.values()].sort((a, b) => b.area - a.area)
  const areaWithoutMain = fields
    .filter((field) => !mainByField.has(field.b_id))
    .reduce((sum, field) => sum + (field.b_area ?? 0), 0)

  // Fertilizer applications of the year, on production fields as the data strip says
  let applicationCount = 0
  let fieldsWithApplication = 0
  let lastApplicationDate: Date | null = null
  for (const field of productionFields) {
    const applications = applicationsByField.get(field.b_id) ?? []
    if (applications.length > 0) fieldsWithApplication++
    applicationCount += applications.length
    for (const application of applications) {
      const date = application.p_app_date ? new Date(application.p_app_date) : null
      if (date && (!lastApplicationDate || date > lastApplicationDate)) lastApplicationDate = date
    }
  }

  // Harvests of the main cultivations. A crop harvested once is "not yet harvested" without a
  // harvest in the year, and "missing" once its usual harvest date has passed. Crops harvested
  // several times (grassland) can be grazed only, so they never count as missing. Only production
  // fields are asked for a harvest; buffer strips, nature and landscape elements are not.
  let harvestCount = 0
  for (const field of productionFields) {
    for (const cultivation of cultivationsByField.get(field.b_id) ?? []) {
      harvestCount += (harvestsByCultivation.get(cultivation.b_lu) ?? []).length
    }
  }
  const unharvested = productionFields
    .map((field) => mainByField.get(field.b_id))
    .filter((main): main is Cultivation => main !== undefined)
    .filter(
      (main) =>
        getEffectiveHarvestable(main.b_lu_harvestable, main.b_lu_croprotation) === "once" &&
        (harvestsByCultivation.get(main.b_lu) ?? []).length === 0,
    )
  const defaultDates =
    unharvested.length > 0
      ? await getDefaultDatesOfCultivations(
          fdm,
          principal_id,
          b_id_farm,
          unharvested.map((main) => main.b_lu_catalogue),
          year,
        )
      : new Map()
  const today = new Date(`${todayKey}T23:59:59.999Z`)
  const harvestMissing = unharvested.filter((main) => {
    const usualEnd = defaultDates.get(main.b_lu_catalogue)?.b_lu_end
    return usualEnd ? usualEnd < today : year < currentYear
  })

  // Soil analyses: a field counts as measured with an analysis that is not an NMI estimate, and
  // as outdated when its latest measured analysis is older than the maximum age at the end of
  // the year (or today, for the current year)
  const reference = year < currentYear ? new Date(Date.UTC(year, 11, 31)) : today
  const oldBefore = new Date(reference)
  oldBefore.setUTCFullYear(oldBefore.getUTCFullYear() - SOIL_ANALYSIS_MAX_AGE_YEARS)
  let fieldsMeasured = 0
  let fieldsWithoutAnalysis = 0
  let fieldsWithOldAnalysis = 0
  for (const field of productionFields) {
    const measured = (soilAnalysesByField.get(field.b_id) ?? []).filter(
      (analysis) => !isBcsAnalysis(analysis) && analysis.a_source !== ESTIMATE_SOURCE,
    )
    if (measured.length === 0) {
      fieldsWithoutAnalysis++
      continue
    }
    const latest = Math.max(
      ...measured.map((analysis) =>
        new Date(analysis.b_sampling_date ?? analysis.a_date ?? 0).getTime(),
      ),
    )
    if (latest < oldBefore.getTime()) fieldsWithOldAnalysis++
    else fieldsMeasured++
  }

  // A farm with a fertilizer application or harvest in any year is under way: it gets the short
  // checklist of the year instead of the one for a new farm. Earlier and later years are read
  // only when the selected year has neither.
  let hasHistory = applicationCount > 0 || harvestCount > 0
  if (!hasHistory) {
    const [allApplications, allHarvests] = await Promise.all([
      getFertilizerApplicationsForFarm(fdm, principal_id, b_id_farm),
      getHarvestsForFarm(fdm, principal_id, b_id_farm),
    ])
    hasHistory =
      [...allApplications.values()].some((applications) => applications.length > 0) ||
      [...allHarvests.values()].some((harvests) => harvests.length > 0)
  }

  // The grazing intention changes the norms only for grassland
  const hasGrassland = productionFields.some(
    (field) => mainByField.get(field.b_id)?.b_lu_croprotation === "grass",
  )

  // Farm characteristics of the year
  const yearStart = timeframe.start ?? new Date(Date.UTC(year, 0, 1))
  const yearEnd = timeframe.end ?? new Date(Date.UTC(year, 11, 31))
  const isOrganic = organicCertifications.some(
    (certification) =>
      (!certification.b_organic_issued || new Date(certification.b_organic_issued) <= yearEnd) &&
      (!certification.b_organic_expires || new Date(certification.b_organic_expires) >= yearStart),
  )
  const grazingIntention = grazingIntentions.find(
    (intention) => intention.b_grazing_intention_year === year,
  )
  const hasGrazingIntention = grazingIntention?.b_grazing_intention === true
  const hasDerogation = derogations.some((derogation) => derogation.b_derogation_year === year)

  // Grazing of a farm with herds: key figures of the year, and around today the past and coming
  // week. The calendar matrix has a cell per day of the season; only the days of the window are
  // sent to the browser.
  let grazing = null
  if (farm.b_farm_livestock) {
    const matrix = await fetchGrazingCalendarMatrix(principal_id, b_id_farm, year)
    const windowStart = shiftDay(todayKey, -WINDOW_DAYS_BACK)
    const windowEnd = shiftDay(todayKey, WINDOW_DAYS_AHEAD)
    const inSeason = matrix.columns.some((column) => column.dateStart === todayKey)
    const showWindow = isCurrentYear && inSeason
    const grazedToday = matrix.fields.some((field) =>
      field.cells.some(
        (cell) =>
          cell.dateStart === todayKey && (cell.grazingEntries ?? []).some((g) => !g.isPlanned),
      ),
    )
    // Today already counts for Weidemelk once one dairy herd grazed at least 6 hours, its hours on
    // all fields added up, as the calculation counts it
    const dairyHerds = new Set(
      matrix.herds
        .filter((herd) => herd.l_id_category === WEIDEMELK_CATEGORY_CODE)
        .map((herd) => herd.l_id_herd),
    )
    const dairyHoursToday = new Map<string, number>()
    for (const field of matrix.fields) {
      for (const cell of field.cells) {
        if (cell.dateStart !== todayKey) continue
        for (const entry of cell.grazingEntries ?? []) {
          if (entry.isPlanned || !dairyHerds.has(entry.l_id_herd)) continue
          dairyHoursToday.set(
            entry.l_id_herd,
            (dairyHoursToday.get(entry.l_id_herd) ?? 0) + (entry.l_grazing_hours ?? 0),
          )
        }
      }
    }
    const todayQualifies = [...dairyHoursToday.values()].some(
      (hours) => hours >= WEIDEMELK_MIN_HOURS_PER_DAY,
    )
    grazing = {
      // Weidemelk counts dairy cows only, so only a dairy farm can miss it
      isDairy: farm.b_farm_dairy,
      summary: {
        weidedagen: matrix.summary.weidedagen,
        weidedagenPlanned: matrix.summary.weidedagenPlanned,
        averageHours: matrix.summary.averageHours,
        weidemelkDays: matrix.summary.weidemelkDays,
        weidemelkPlannedDays: matrix.summary.weidemelkPlannedDays,
      },
      // Today stays open while it does not count yet: more hours can still make it a Weidemelk day
      remainingSeasonDays:
        year < currentYear
          ? 0
          : remainingSeasonDays(year, todayKey) + (showWindow && !todayQualifies ? 1 : 0),
      showWindow,
      todayKey,
      windowFields: showWindow
        ? matrix.fields.map((field) => ({
            b_id: field.b_id,
            b_name: field.b_name,
            cells: field.cells.filter(
              (cell) => cell.dateStart >= windowStart && cell.dateStart <= windowEnd,
            ),
          }))
        : [],
      // The attention rule applies to a farm that intends to graze, in the season, this year
      grazingToday: showWindow && hasGrazingIntention ? { recorded: grazedToday } : null,
    }
  }

  const roles = [...new Set(farm.roles.map((role) => role.role))]
  const role = roles.find((candidate) => ROLE_LABELS[candidate]) ?? roles[0]

  return {
    b_id_farm,
    calendar,
    currentYear,
    canWrite: !!canWrite,
    farm: {
      b_name_farm: farm.b_name_farm,
      roleLabel: role ? (ROLE_LABELS[role] ?? role) : null,
      hasHerds: farm.b_farm_livestock,
      /** Whether the farm has a fertilizer application or harvest in any year. */
      hasHistory,
      hasGrassland,
    },
    accessCount: principals.filter((principal) => principal.status === "active").length,
    characteristics: {
      isOrganic,
      hasGrazingIntention,
      grazingIntentionRecorded: grazingIntention !== undefined,
      // Derogation ended after 2025
      derogation: year <= 2025 ? hasDerogation : null,
    },
    fields: {
      count: fields.length,
      area,
      withMainCultivation: mainByField.size,
      missingMainCultivation: fieldsMissingMain,
      /** Fields the calculations count: not a buffer strip, nature or landscape element. */
      production: {
        count: productionFields.length,
        area: productionArea,
        withMainCultivation: productionFields.filter((field) => mainByField.has(field.b_id)).length,
      },
      excluded,
      /** Area in ha of the fields left out of the calculations, per kind. */
      excludedArea,
    },
    map: {
      geojson: { type: "FeatureCollection" as const, features },
      legend,
      areaWithoutMain,
    },
    fertilizer: {
      applicationCount,
      fieldsWithApplication,
      lastApplicationDate,
    },
    harvest: {
      harvestCount,
      unharvestedCount: unharvested.length,
      missing: {
        count: harvestMissing.length,
        cropName: harvestMissing[0]?.b_lu_name ?? null,
      },
    },
    soil: {
      fieldsMeasured,
      fieldsWithoutAnalysis,
      fieldsWithOldAnalysis,
    },
    grazing,
  }
}

export type FarmDashboardFacts = Awaited<ReturnType<typeof getFarmDashboardFacts>>
