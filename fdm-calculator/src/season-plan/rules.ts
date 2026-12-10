/**
 * Agronomic rules of the season plan, without database access.
 *
 * They are evaluated on {@link SeasonPlanData} collected by `./index.ts`, so they can be tested
 * without a database. The steps and progress of the planning wizard are not part of this package;
 * the app derives them from these rules.
 *
 * In this module, a crop sequence is the order of main cultivations on one field over the years.
 * It is not the crop rotation (bouwplan) of a farm in one year.
 *
 * @module
 */
import {
  adjustEndDateAtYearStart,
  shiftDateToYear,
  startOfDayInFdmTimeZone,
} from "@nmi-agro/fdm-core"
import type {
  SeasonPlanCropRotation,
  SeasonPlanCultivation,
  SeasonPlanData,
  SeasonPlanFertilizerTemplate,
  SeasonPlanField,
  SeasonPlanFieldProposal,
  SeasonPlanFieldStatus,
  SeasonPlanFieldType,
  SeasonPlanHistoryEntry,
  SeasonPlanMeasure,
  SeasonPlanMeasureGroups,
  SeasonPlanProposal,
  SeasonPlanSequenceWarning,
} from "./types"
import { isVanggewas } from "../norms/nl/2025/value/vanggewas-winterteelt"
import { findHoofdteelt } from "../shared/hoofdteelt"

/** Number of years before the planned year used as history (crop sequence, fertilizer examples). */
export const SEASON_PLAN_HISTORY_YEARS = 6

/** Crop sequence cycle lengths, in years, that are recognised in the history of a field. */
const SEQUENCE_CYCLES = [3, 4, 5]

/** Crop rotation categories that are not arable land, so no catch crop is asked for. */
const NON_ARABLE: SeasonPlanCropRotation[] = ["grass", "nature"]

/** Crop rotation categories for which no fertilizer plan is expected. */
const UNFERTILIZED: SeasonPlanCropRotation[] = ["nature"]

/**
 * Minimum number of years between two main cultivations of the same crop rotation category,
 * used for crop sequence advice only. A value of 2 means "not in two consecutive years".
 */
const MIN_YEARS_BETWEEN: Partial<Record<SeasonPlanCropRotation, number>> = {
  potato: 3,
  sugarbeet: 3,
  rapeseed: 3,
  starch: 3,
  maize: 2,
  cereal: 2,
}

/** Returns the timeframe of a calendar year in Europe/Amsterdam. */
function yearTimeframe(year: number): { start: Date; end: Date } {
  return {
    start: startOfDayInFdmTimeZone(year, 1, 1),
    end: new Date(startOfDayInFdmTimeZone(year + 1, 1, 1).getTime() - 1),
  }
}

/** Returns whether a moment lies within a timeframe (inclusive); `false` for a missing moment. */
function isWithin(date: Date | null | undefined, timeframe: { start: Date; end: Date }): boolean {
  if (!date) return false
  const time = date.getTime()
  return time >= timeframe.start.getTime() && time <= timeframe.end.getTime()
}

/**
 * Returns whether a field is managed during (a part of) a calendar year.
 *
 * @param field - The start and end date of the field.
 * @param year - The calendar year.
 * @returns `true` when the field is managed during (a part of) the year.
 */
export function isFieldActiveInYear(
  field: Pick<SeasonPlanField, "b_start" | "b_end">,
  year: number,
): boolean {
  const { start, end } = yearTimeframe(year)
  if (field.b_start && field.b_start.getTime() > end.getTime()) return false
  if (field.b_end && adjustEndDateAtYearStart(field.b_end).getTime() < start.getTime()) return false
  return true
}

/**
 * Returns the status of a field in the planned year compared to the year before.
 *
 * @param field - The start and end date of the field.
 * @param targetYear - The planned year.
 * @returns `kept`, `new` or `dropped`, or `null` when the field is active in neither year.
 */
export function getFieldStatus(
  field: Pick<SeasonPlanField, "b_start" | "b_end">,
  targetYear: number,
): SeasonPlanFieldStatus | null {
  const activeInTarget = isFieldActiveInYear(field, targetYear)
  const activeBefore = isFieldActiveInYear(field, targetYear - 1)
  if (activeInTarget) return activeBefore ? "kept" : "new"
  return activeBefore ? "dropped" : null
}

/** Converts the main cultivation of a year to a history entry. */
function toHistoryEntry(cultivation: SeasonPlanCultivation, year: number): SeasonPlanHistoryEntry {
  return {
    year,
    b_lu: cultivation.b_lu,
    b_lu_catalogue: cultivation.b_lu_catalogue,
    b_lu_name: cultivation.b_lu_name,
    b_lu_croprotation: cultivation.b_lu_croprotation,
  }
}

/**
 * Returns the main cultivation (hoofdteelt) of each year in a range.
 *
 * @param cultivations - The cultivations of the field.
 * @param fromYear - The first year.
 * @param toYear - The last year.
 * @returns The main cultivations, oldest first. Years without a main cultivation are left out.
 */
export function getMainCultivationHistory(
  cultivations: SeasonPlanCultivation[],
  fromYear: number,
  toYear: number,
): SeasonPlanHistoryEntry[] {
  const history: SeasonPlanHistoryEntry[] = []
  for (let year = fromYear; year <= toYear; year++) {
    const main = findHoofdteelt(cultivations, year, true)
    if (main) history.push(toHistoryEntry(main, year))
  }
  return history
}

/** Key used to compare main cultivations in a sequence: the category, else the catalogue code. */
function sequenceKey(entry: SeasonPlanHistoryEntry): string {
  return entry.b_lu_croprotation && entry.b_lu_croprotation !== "other"
    ? `category:${entry.b_lu_croprotation}`
    : `catalogue:${entry.b_lu_catalogue}`
}

/**
 * Detects the cycle of the crop sequence of a field from its main cultivation history.
 *
 * A cycle of `k` years is recognised when the history has a main cultivation in year
 * `targetYear - k`, every pair of years `k` apart has the same crop (compared by crop rotation
 * category, or by catalogue code for the category `other`), at least one such pair exists, and the
 * history is not the same crop every year. The shortest matching cycle is returned.
 *
 * @param history - The main cultivation history of the field.
 * @param targetYear - The planned year.
 * @param cycles - The cycle lengths to try, in years.
 * @returns The cycle length in years, or `null`.
 */
export function detectSequenceCycle(
  history: SeasonPlanHistoryEntry[],
  targetYear: number,
  cycles: number[] = SEQUENCE_CYCLES,
): number | null {
  const byYear = new Map(history.map((entry) => [entry.year, entry]))
  if (new Set(history.map(sequenceKey)).size < 2) return null

  for (const cycle of [...cycles].sort((a, b) => a - b)) {
    if (!byYear.has(targetYear - cycle)) continue
    let pairs = 0
    let consistent = true
    for (const entry of history) {
      const earlier = byYear.get(entry.year - cycle)
      if (!earlier) continue
      pairs++
      if (sequenceKey(earlier) !== sequenceKey(entry)) {
        consistent = false
        break
      }
    }
    if (consistent && pairs > 0) return cycle
  }
  return null
}

/**
 * Returns a warning when a crop rotation category comes back sooner than the crop sequence advice
 * allows.
 *
 * @param history - The main cultivation history of the field.
 * @param targetYear - The planned year.
 * @param b_lu_croprotation - The category of the main cultivation in the planned year.
 * @returns The warning, or an empty array.
 */
export function getSequenceWarnings(
  history: SeasonPlanHistoryEntry[],
  targetYear: number,
  b_lu_croprotation: SeasonPlanCropRotation | null,
): SeasonPlanSequenceWarning[] {
  if (!b_lu_croprotation) return []
  const minYearsBetween = MIN_YEARS_BETWEEN[b_lu_croprotation]
  if (!minYearsBetween) return []
  const lastYear = history
    .filter((entry) => entry.b_lu_croprotation === b_lu_croprotation && entry.year < targetYear)
    .reduce<number | null>(
      (last, entry) => (last === null || entry.year > last ? entry.year : last),
      null,
    )
  if (lastYear === null || targetYear - lastYear >= minYearsBetween) return []
  return [{ b_lu_croprotation, minYearsBetween, lastYear }]
}

/**
 * Classifies a field for planning and determines the default source year.
 *
 * - `new`: no main cultivation in the history.
 * - `permanent`: the main cultivation of the previous year continues into the planned year, or the
 *   last three years have the same crop and no cycle is recognised. Source: previous year.
 * - `sequence`: otherwise. Source: one cycle ago when a cycle is recognised, else the previous year
 *   (or the most recent year with data).
 *
 * @param cultivations - The cultivations of the field.
 * @param history - The main cultivation history of the field.
 * @param targetYear - The planned year.
 * @returns The field type, the detected cycle and the default source year.
 */
export function classifyField(
  cultivations: SeasonPlanCultivation[],
  history: SeasonPlanHistoryEntry[],
  targetYear: number,
): { fieldType: SeasonPlanFieldType; sequenceCycle: number | null; sourceYear: number | null } {
  if (history.length === 0) {
    return { fieldType: "new", sequenceCycle: null, sourceYear: null }
  }
  const latestYear = history[history.length - 1].year
  const previous = history.find((entry) => entry.year === targetYear - 1)
  if (previous) {
    const cultivation = cultivations.find((c) => c.b_lu === previous.b_lu)
    // Still present at the end of the hoofdteelt period of the planned year (15 July), with the
    // same date convention as findHoofdteelt
    const periodEnd = new Date(`${targetYear}-07-15`)
    if (cultivation && (!cultivation.b_lu_end || cultivation.b_lu_end >= periodEnd)) {
      return { fieldType: "permanent", sequenceCycle: null, sourceYear: previous.year }
    }
  }

  const sequenceCycle = detectSequenceCycle(history, targetYear)
  if (sequenceCycle !== null) {
    return { fieldType: "sequence", sequenceCycle, sourceYear: targetYear - sequenceCycle }
  }

  const lastThree = history.slice(-3)
  if (
    lastThree.length === 3 &&
    lastThree[2].year - lastThree[0].year === 2 &&
    new Set(lastThree.map((entry) => entry.b_lu_catalogue)).size === 1
  ) {
    return { fieldType: "permanent", sequenceCycle: null, sourceYear: latestYear }
  }

  return { fieldType: "sequence", sequenceCycle: null, sourceYear: previous?.year ?? latestYear }
}

/**
 * Proposes a main cultivation for a field without a recognised cycle: the crop of 3, 4, 5, 2 or 6
 * years ago (in that order) that differs from the latest crop and has no sequence warning.
 */
function suggestFromSequence(
  history: SeasonPlanHistoryEntry[],
  targetYear: number,
): SeasonPlanHistoryEntry | null {
  const byYear = new Map(history.map((entry) => [entry.year, entry]))
  for (const offset of [3, 4, 5, 2, 6]) {
    const entry = byYear.get(targetYear - offset)
    if (!entry) continue
    if (sequenceKey(entry) === sequenceKey(history[history.length - 1])) continue
    if (getSequenceWarnings(history, targetYear, entry.b_lu_croprotation).length === 0) {
      return entry
    }
  }
  return null
}

/**
 * Groups the measures of a field for the planned year.
 *
 * @param measures - The measures of the field.
 * @param targetYear - The planned year.
 * @returns `ongoing` (continuing into the planned year), `expiring` (ended in the year before and
 *   not renewed by a measure with the same `m_id`) and `ended` (ended earlier).
 */
export function groupMeasures(
  measures: SeasonPlanMeasure[],
  targetYear: number,
): SeasonPlanMeasureGroups {
  const target = yearTimeframe(targetYear)
  const previous = yearTimeframe(targetYear - 1)
  const groups: SeasonPlanMeasureGroups = { ongoing: [], expiring: [], ended: [] }
  /** Whether a measure applies during (a part of) the planned year. */
  const continues = (measure: SeasonPlanMeasure) =>
    (!measure.m_start || measure.m_start.getTime() <= target.end.getTime()) &&
    (!measure.m_end || adjustEndDateAtYearStart(measure.m_end).getTime() >= target.start.getTime())

  for (const measure of measures) {
    if (continues(measure)) {
      groups.ongoing.push(measure)
      continue
    }
    if (!measure.m_end) continue // starts after the planned year
    const end = adjustEndDateAtYearStart(measure.m_end)
    if (end.getTime() > target.end.getTime()) continue // starts after the planned year
    if (isWithin(end, previous)) {
      const renewed = measures.some(
        (other) =>
          other.b_id_measure !== measure.b_id_measure &&
          other.m_id === measure.m_id &&
          continues(other),
      )
      if (!renewed) groups.expiring.push(measure)
      continue
    }
    if (end.getTime() < previous.start.getTime()) groups.ended.push(measure)
  }
  return groups
}

/**
 * Returns the cultivations recorded after the main cultivation of a year: cultivations that start
 * in the year, not before the main cultivation (undersown crops included), other than the main
 * cultivation itself.
 *
 * @param cultivations - The cultivations of the field.
 * @param main - The main cultivation of the year, or `null`.
 * @param year - The calendar year.
 * @returns The cultivations after the main cultivation.
 */
export function getFollowCrops<T extends SeasonPlanCultivation>(
  cultivations: T[],
  main: SeasonPlanCultivation | null,
  year: number,
): T[] {
  const timeframe = yearTimeframe(year)
  return cultivations.filter(
    (c) =>
      c.b_lu !== main?.b_lu &&
      isWithin(c.b_lu_start, timeframe) &&
      (!main?.b_lu_start || (c.b_lu_start as Date).getTime() >= main.b_lu_start.getTime()),
  )
}

/**
 * Returns whether a main cultivation is arable land, so a catch crop can follow it.
 *
 * @param main - The main cultivation.
 * @returns `false` for grassland and nature, else `true`.
 */
export function isArable(main: SeasonPlanCultivation): boolean {
  return !(main.b_lu_croprotation && NON_ARABLE.includes(main.b_lu_croprotation))
}

/**
 * Returns whether a cultivation counts as a catch crop in the season plan: a crop on the statutory
 * catch crop list of the year (Annex A, table 6 Urm), or a crop of the category `catchcrop` in the
 * cultivation catalogue. Only the statutory list affects the catch crop reduction.
 *
 * @param cultivation - The cultivation.
 * @param year - The year the catch crop is sown.
 * @returns `true` when the cultivation counts as a catch crop.
 */
export function isCatchCrop(
  cultivation: Pick<SeasonPlanCultivation, "b_lu_catalogue" | "b_lu_croprotation">,
  year: number,
): boolean {
  return (
    cultivation.b_lu_croprotation === "catchcrop" || isVanggewas(cultivation.b_lu_catalogue, year)
  )
}

/**
 * Returns whether no fertilizer plan is expected for a field: a buffer strip, or a main cultivation
 * of a category that is not fertilized (nature).
 *
 * @param field - The field.
 * @param main - The main cultivation in the planned year, or `null`.
 * @returns `true` when no fertilizer plan is expected.
 */
export function isUnfertilized(
  field: Pick<SeasonPlanField, "b_bufferstrip">,
  main: SeasonPlanCultivation | null,
): boolean {
  return (
    field.b_bufferstrip ||
    (main?.b_lu_croprotation !== null &&
      main?.b_lu_croprotation !== undefined &&
      UNFERTILIZED.includes(main.b_lu_croprotation))
  )
}

/**
 * Returns whether a harvest is expected in a year for a main cultivation: always for crops that
 * are harvested multiple times, for crops harvested once only when the cultivation ends in that
 * year, and never for crops without a harvest.
 *
 * @param main - The main cultivation.
 * @param year - The calendar year.
 * @returns `true` when a harvest is expected.
 */
export function isHarvestExpected(main: SeasonPlanCultivation, year: number): boolean {
  if (main.b_lu_harvestable === "multiple") return true
  if (main.b_lu_harvestable === "once") return isWithin(main.b_lu_end, yearTimeframe(year))
  return false
}

/**
 * Finds the fertilizer applications to copy for a main cultivation: first those of the same field
 * in the source year (when that year had the same main cultivation), then those of the most recent
 * year in which any field of the farm had this main cultivation (the same field first).
 */
function findFertilizerTemplate(
  data: SeasonPlanData,
  b_id: string,
  b_lu_catalogue: string,
  sourceYear: number | null,
  targetYear: number,
): SeasonPlanFertilizerTemplate | null {
  /** Builds the template of a field and year when that year had the same main cultivation. */
  const build = (fieldId: string, year: number): SeasonPlanFertilizerTemplate | null => {
    const main = findHoofdteelt(data.cultivations.get(fieldId) ?? [], year, true)
    if (!main || main.b_lu_catalogue !== b_lu_catalogue) return null
    const timeframe = yearTimeframe(year)
    const applications = (data.fertilizerApplications.get(fieldId) ?? [])
      .filter((a) => isWithin(a.p_app_date, timeframe))
      .sort((a, b) => a.p_app_date.getTime() - b.p_app_date.getTime())
    if (applications.length === 0) return null
    return {
      b_id: fieldId,
      year,
      b_lu_catalogue,
      applications: applications.map((a) => ({
        p_app_id: a.p_app_id,
        p_id: a.p_id,
        p_app_date: shiftDateToYear(a.p_app_date, targetYear),
      })),
    }
  }

  if (sourceYear !== null) {
    const own = build(b_id, sourceYear)
    if (own) return own
  }
  const otherFields = data.fields.map((f) => f.b_id).filter((id) => id !== b_id)
  for (let year = targetYear - 1; year >= targetYear - SEASON_PLAN_HISTORY_YEARS; year--) {
    for (const fieldId of [b_id, ...otherFields]) {
      const template = build(fieldId, year)
      if (template) return template
    }
  }
  return null
}

/**
 * Builds the proposal of the season plan: for each field in use in the planned year its history,
 * type, source year, proposed main cultivation, crop sequence warnings, fertilizer applications to
 * copy and measures, and the fields that are no longer available.
 *
 * @param data - The farm data of the history years and the planned year.
 * @param targetYear - The planned year.
 * @param sourceYears - Source years chosen by the user per field (`b_id`). Values that are not one
 *   of the available source years of the field are ignored.
 * @returns The proposal.
 */
export function buildSeasonPlanProposal(
  data: SeasonPlanData,
  targetYear: number,
  sourceYears: Map<string, number> = new Map(),
): SeasonPlanProposal {
  const target = yearTimeframe(targetYear)
  const proposal: SeasonPlanProposal = { targetYear, fields: [], droppedFields: [] }

  for (const field of data.fields) {
    const status = getFieldStatus(field, targetYear)
    if (!status) continue
    const cultivations = data.cultivations.get(field.b_id) ?? []
    const measures = groupMeasures(data.measures.get(field.b_id) ?? [], targetYear)
    if (status === "dropped") {
      proposal.droppedFields.push({ b_id: field.b_id, b_name: field.b_name, measures })
      continue
    }

    const history = getMainCultivationHistory(
      cultivations,
      targetYear - SEASON_PLAN_HISTORY_YEARS,
      targetYear - 1,
    )
    const availableSourceYears = history.map((entry) => entry.year)
    const classified = classifyField(cultivations, history, targetYear)
    const chosen = sourceYears.get(field.b_id)
    const overridden = chosen !== undefined && availableSourceYears.includes(chosen)

    let sourceYear = overridden ? chosen : classified.sourceYear
    let suggested: SeasonPlanHistoryEntry | null = null
    if (sourceYear !== null) {
      const sourceEntry = history.find((entry) => entry.year === sourceYear) ?? null
      if (overridden || classified.fieldType === "permanent" || classified.sequenceCycle !== null) {
        suggested = sourceEntry
      } else {
        // Without a recognised cycle the crop comes from the sequence, and so does the source
        // year, so the year shown and the fertilizer template match the suggested crop
        suggested = suggestFromSequence(history, targetYear)
        if (suggested) sourceYear = suggested.year
      }
    }

    const currentMain = findHoofdteelt(cultivations, targetYear, true)
    const current = currentMain ? toHistoryEntry(currentMain, targetYear) : null
    const continuing =
      currentMain !== null &&
      history.some((entry) => entry.year === targetYear - 1 && entry.b_lu === currentMain.b_lu)
    const crop = current ?? suggested
    const sequenceWarnings =
      crop && classified.fieldType !== "permanent"
        ? getSequenceWarnings(history, targetYear, crop.b_lu_croprotation)
        : []
    const fertilizerTemplate = crop
      ? findFertilizerTemplate(data, field.b_id, crop.b_lu_catalogue, sourceYear, targetYear)
      : null
    const existingApplications = (data.fertilizerApplications.get(field.b_id) ?? []).filter((a) =>
      isWithin(a.p_app_date, target),
    ).length

    proposal.fields.push({
      b_id: field.b_id,
      b_name: field.b_name,
      status,
      fieldType: classified.fieldType,
      history,
      sequenceCycle: classified.sequenceCycle,
      sourceYear,
      availableSourceYears,
      current,
      continuing,
      suggested,
      sequenceWarnings,
      fertilizerTemplate,
      existingApplications,
      measures,
    } satisfies SeasonPlanFieldProposal)
  }
  return proposal
}
