import {
  findHoofdteelt,
  getFieldStatus,
  getFollowCrops,
  getMainCultivationHistory,
  getSeasonPlanData,
  groupMeasures,
  isArable,
  isCatchCrop,
  isHarvestExpected,
  isNormsYear,
  isUnfertilized,
  SEASON_PLAN_HISTORY_YEARS,
  type SeasonPlanData,
  type SeasonPlanFieldStatus,
} from "@nmi-agro/fdm-calculator"
import { type FdmType, getYearInFdmTimeZone, type PrincipalId } from "@nmi-agro/fdm-core"
import { createContext, type RouterContextProvider } from "react-router"
import { PLAN_NEXT_STEPS, type SeasonPlanStep } from "~/components/blocks/plan-next/steps"

/**
 * The season plan calculations of the current request, so the loaders of the wizard layout and of
 * the step calculate them once. Only loaders use it: an action changes the data the calculations
 * are based on.
 */
const seasonPlanRequestCache = createContext<Map<string, Promise<unknown>> | null>(null)

/**
 * Starts the cache of season plan calculations for a request. Call it from the middleware of the
 * wizard layout.
 *
 * @param context - The router context of the request.
 */
export function startSeasonPlanRequestCache(context: Readonly<RouterContextProvider>): void {
  context.set(seasonPlanRequestCache, new Map())
}

/** Returns the cached result of a calculation of this request, or runs it and caches it. */
function cached<T>(
  context: Readonly<RouterContextProvider> | undefined,
  key: string,
  calculate: () => Promise<T>,
): Promise<T> {
  const cache = context?.get(seasonPlanRequestCache)
  if (!cache) return calculate()
  const hit = cache.get(key) as Promise<T> | undefined
  if (hit) return hit
  const result = calculate()
  cache.set(key, result)
  return result
}

/** The progress of a single step of the season planning wizard. */
export type SeasonPlanStepProgress = {
  step: SeasonPlanStep
  /** `true` when nothing is open that blocks completion of the plan. */
  done: boolean
  /** IDs of the items that block completion (field IDs, or cultivation IDs for harvests). */
  pending: string[]
  /** IDs of items that do not block completion but should be shown to the user. */
  notices: string[]
}

/** The progress of the season plan of a farm for a year. */
export type SeasonPlanProgress = {
  targetYear: number
  /** `true` when something has been recorded for the planned year. */
  started: boolean
  /** `true` when all steps are done. */
  complete: boolean
  /** The first step that is not done, or `null` when the plan is complete. */
  firstIncompleteStep: SeasonPlanStep | null
  steps: SeasonPlanStepProgress[]
  /** Status of each field that is active in the planned year or the year before. */
  fieldStatus: Map<string, SeasonPlanFieldStatus>
}

/** The year the wizard opens by default and the years that can be planned. */
export type SeasonPlanTarget = {
  targetYear: number
  /** `true` when the plan for the target year is complete. */
  complete: boolean
  /** The years that can be planned. */
  availableYears: number[]
}

/** Returns whether a moment lies in a calendar year (Europe/Amsterdam). */
function isInYear(date: Date | null | undefined, year: number): boolean {
  return !!date && getYearInFdmTimeZone(date) === year
}

/**
 * Evaluates the progress of the season plan for a year, from the data only. A step is done when
 * nothing that blocks completion is open:
 *
 * - `start`, `fields`, `catch_crops` and `measures` never block. Arable fields without a catch
 *   crop and expired measures that were not renewed are returned as notices. The catch crop notice
 *   does not depend on the soil region; the reduction on sand and loess is shown in the step.
 * - `cultivations`: each field in use in the planned year has a main cultivation.
 * - `fertilizers`: each field for which a fertilizer plan is expected has a fertilizer application
 *   in the planned year, unless it had none in the year before.
 * - `harvests`: each main cultivation that is expected to be harvested in the year has a harvest.
 *
 * The plan counts as started when the planned year has a new field, a cultivation, fertilizer
 * application or measure that starts in it, or a harvest. A field that ends in the year before
 * does not count, because that is also recorded outside the planning.
 *
 * @param data - The farm data of the planned year and the year before.
 * @param targetYear - The planned year.
 * @returns The progress.
 */
export function evaluateSeasonPlanProgress(
  data: SeasonPlanData,
  targetYear: number,
): SeasonPlanProgress {
  const fieldStatus = new Map<string, SeasonPlanFieldStatus>()
  const progress = new Map<SeasonPlanStep, SeasonPlanStepProgress>(
    PLAN_NEXT_STEPS.map(({ key }) => [key, { step: key, done: true, pending: [], notices: [] }]),
  )
  /** Returns the progress of a step. */
  const stepOf = (step: SeasonPlanStep) => progress.get(step) as SeasonPlanStepProgress
  /** Records an item that blocks completion of a step. */
  const block = (step: SeasonPlanStep, id: string) => {
    stepOf(step).pending.push(id)
    stepOf(step).done = false
  }

  let started = false
  for (const field of data.fields) {
    const status = getFieldStatus(field, targetYear)
    if (!status) continue
    fieldStatus.set(field.b_id, status)
    if (status === "new") started = true
    if (status === "dropped") continue

    const cultivations = data.cultivations.get(field.b_id) ?? []
    const applications = data.fertilizerApplications.get(field.b_id) ?? []
    const measures = data.measures.get(field.b_id) ?? []
    const appliedInTarget = applications.some((a) => isInYear(a.p_app_date, targetYear))
    if (
      appliedInTarget ||
      cultivations.some((c) => isInYear(c.b_lu_start, targetYear)) ||
      measures.some((m) => isInYear(m.m_start, targetYear))
    ) {
      started = true
    }

    const main = findHoofdteelt(cultivations, targetYear, true)
    if (!main) block("cultivations", field.b_id)

    if (
      main &&
      isArable(main) &&
      !getFollowCrops(cultivations, main, targetYear).some((c) => isCatchCrop(c, targetYear))
    ) {
      stepOf("catch_crops").notices.push(field.b_id)
    }

    for (const measure of groupMeasures(measures, targetYear).expiring) {
      stepOf("measures").notices.push(measure.b_id_measure)
    }

    const appliedBefore = applications.some((a) => isInYear(a.p_app_date, targetYear - 1))
    if (!isUnfertilized(field, main) && !appliedInTarget && (status === "new" || appliedBefore)) {
      block("fertilizers", field.b_id)
    }

    if (main && isHarvestExpected(main, targetYear)) {
      const harvests = data.harvests.get(main.b_lu) ?? []
      if (harvests.some((h) => isInYear(h.b_lu_harvest_date, targetYear))) {
        started = true
      } else {
        block("harvests", main.b_lu)
      }
    }
  }

  const steps = PLAN_NEXT_STEPS.map(({ key }) => stepOf(key))
  const firstIncomplete = steps.find((step) => !step.done)
  return {
    targetYear,
    started,
    complete: !firstIncomplete,
    firstIncompleteStep: firstIncomplete?.step ?? null,
    steps,
    fieldStatus,
  }
}

/**
 * Determines the year the wizard opens by default. The candidates are the current year and the
 * next year that have norms (`NORMS_YEARS`) and in which the farm has at least one main
 * cultivation in the history years. The first candidate whose plan is not complete is returned; if
 * all are complete, the last one, so the wizard stays accessible.
 *
 * @param data - The farm data of the history years up to the next year.
 * @param currentYear - The current year.
 * @returns The default year and the years that can be planned, or `null` when there are none.
 */
export function resolveSeasonPlanTargetFromData(
  data: SeasonPlanData,
  currentYear: number,
): SeasonPlanTarget | null {
  const candidates: { year: number; complete: boolean }[] = []
  for (const year of [currentYear, currentYear + 1]) {
    if (!isNormsYear(String(year))) continue
    const hasHistory = data.fields.some(
      (field) =>
        getMainCultivationHistory(
          data.cultivations.get(field.b_id) ?? [],
          year - SEASON_PLAN_HISTORY_YEARS,
          year - 1,
        ).length > 0,
    )
    if (!hasHistory) continue
    candidates.push({ year, complete: evaluateSeasonPlanProgress(data, year).complete })
  }
  if (candidates.length === 0) return null
  const selected = candidates.find((c) => !c.complete) ?? candidates[candidates.length - 1]
  return {
    targetYear: selected.year,
    complete: selected.complete,
    availableYears: candidates.map((c) => c.year),
  }
}

/**
 * Returns the progress of the season plan of a farm for a year.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the request.
 * @param b_id_farm - The farm.
 * @param year - The planned year.
 * @param context - The router context of a loader, to share the result with the other loaders of
 *   the request. Leave it out in an action.
 * @returns The progress.
 */
export function getSeasonPlanProgress(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  year: number,
  context?: Readonly<RouterContextProvider>,
): Promise<SeasonPlanProgress> {
  return cached(context, `progress:${b_id_farm}:${year}`, async () => {
    const data = await getSeasonPlanData(fdm, principal_id, b_id_farm, year - 1, year)
    return evaluateSeasonPlanProgress(data, year)
  })
}

/**
 * Returns the year the wizard opens by default and the years that can be planned.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the request.
 * @param b_id_farm - The farm.
 * @param context - The router context of a loader, to share the result with the other loaders of
 *   the request. Leave it out in an action.
 * @param now - The moment used as "now". Defaults to the current time.
 * @returns The default year and the years that can be planned, or `null` when the farm has no
 *   main cultivations to plan from.
 */
export function resolveSeasonPlanTarget(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  context?: Readonly<RouterContextProvider>,
  now: Date = new Date(),
): Promise<SeasonPlanTarget | null> {
  const currentYear = getYearInFdmTimeZone(now)
  return cached(context, `target:${b_id_farm}:${currentYear}`, async () => {
    const data = await getSeasonPlanData(
      fdm,
      principal_id,
      b_id_farm,
      currentYear - SEASON_PLAN_HISTORY_YEARS,
      currentYear + 1,
    )
    return resolveSeasonPlanTargetFromData(data, currentYear)
  })
}

/** The progress of one step, reduced to what the app shows. */
export type SeasonPlanStepSummary = {
  step: SeasonPlanStep
  done: boolean
  /** Number of items that block completion of the step. */
  pending: number
  /** Number of items to review that do not block completion. */
  notices: number
}

/** The progress of the season plan of a year, reduced to what the app shows. */
export type SeasonPlanSummary = {
  year: number
  complete: boolean
  started: boolean
  firstIncompleteStep: SeasonPlanStep | null
  /** Total number of blocking items. */
  openItems: number
  steps: SeasonPlanStepSummary[]
}

/**
 * Reduces the progress of a season plan to plain, serializable data for a loader.
 *
 * @param progress - The progress.
 * @returns The summary.
 */
export function summarizeSeasonPlanProgress(progress: SeasonPlanProgress): SeasonPlanSummary {
  const steps = progress.steps.map((step) => ({
    step: step.step,
    done: step.done,
    pending: step.pending.length,
    notices: step.notices.length,
  }))
  return {
    year: progress.targetYear,
    complete: progress.complete,
    started: progress.started,
    firstIncompleteStep: progress.firstIncompleteStep,
    openItems: steps.reduce((total, step) => total + step.pending, 0),
    steps,
  }
}

/**
 * Returns the step the wizard opens for a year: the start step when nothing has been recorded
 * for the year yet, else the first incomplete step, or the last step when the plan is complete.
 *
 * @param summary - The summary of the progress.
 * @returns The step to open.
 */
export function getResumeStep(summary: SeasonPlanSummary): SeasonPlanStep {
  if (!summary.started) return "start"
  return summary.firstIncompleteStep ?? "harvests"
}
