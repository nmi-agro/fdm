import {
  getAnimalAssignmentsForFarm,
  getAnimalCategoriesForFarm,
  getAnimalsForFarmInPeriod,
  getHerdsForFarmInPeriod,
  startOfDayInFdmTimeZone,
} from "@nmi-agro/fdm-core"
import { data } from "react-router"
import { captureEvent } from "~/lib/analytics.server"
import { compareByAnimalCategory } from "~/lib/animal-category-order"
import { fdm } from "~/lib/fdm.server"
import {
  AnimalImportChoiceError,
  type AnimalImportChoiceIssue,
  type AnimalImportChoice,
  applyRvoAnimalImport,
  compareAnimals,
  fetchRvoAnimals,
  getAllowedAnimalImportActions,
  getAnimalReviewHash,
  getRvoAnimalPeriod,
  getRvoErrorDetails,
  type ImportReviewAction,
  isRvoPermissionDeniedError,
  resolveAnimalImportChoices,
  type RvoAnimalRequest,
  type RvoAnimalReviewItem,
  type RvoAnimalWarning,
  type RvoImportAnimal,
  RvoUbnNotFoundError,
  toRvoImportAnimals,
} from "~/lib/rvo.server"

/** The PostHog feature flag of the animals import; off unless PostHog turns it on. */
export const RVO_ANIMAL_IMPORT_FLAG = "rvo-animal-import"

type RvoClient = Parameters<typeof fetchRvoAnimals>[0]

/** The calendar year as a timeframe in the Netherlands. */
function getYearTimeframe(year: number): { start: Date; end: Date } {
  return {
    start: startOfDayInFdmTimeZone(year, 1, 1),
    end: new Date(startOfDayInFdmTimeZone(year + 1, 1, 1).getTime() - 1),
  }
}

/** A herd that a new animal can go to. */
export interface AnimalImportHerdOption {
  l_id_herd: string
  l_herd_name: string | null
  l_id_category: string
  l_category: string | null
  l_specie: string | null
  l_sex_options: string[] | null
  l_start: Date | null
  l_end: Date | null
}

/** A category that a new herd of the import can have. */
export interface AnimalImportCategoryOption {
  l_id_category: string
  l_category: string | null
  l_specie: string
  l_sex_options: string[] | null
}

/** The review of an animals import, as the page shows it. */
export interface AnimalImportReview {
  items: RvoAnimalReviewItem[]
  /** The allowed actions per item ID, the default first. */
  allowedActions: Record<string, ImportReviewAction[]>
  /** The default choice per item ID. */
  defaultChoices: Record<string, AnimalImportChoice>
  /** The animals from I&R, to send back with the choices. */
  remoteAnimals: RvoImportAnimal[]
  reviewHash: string
  herds: AnimalImportHerdOption[]
  categories: AnimalImportCategoryOption[]
  warnings: RvoAnimalWarning[]
  ubnCount: number
}

/**
 * Compares the animals from I&R with the farm's animals of the year: the animals, the herds that
 * run in the year, the categories, and the day each animal first moved to another herd.
 */
async function compareWithFarm(
  principal_id: string,
  b_id_farm: string,
  year: number,
  remoteAnimals: RvoImportAnimal[],
) {
  const timeframe = getYearTimeframe(year)
  const [localAnimals, herds, categories, assignments] = await Promise.all([
    getAnimalsForFarmInPeriod(fdm, principal_id, b_id_farm, timeframe),
    getHerdsForFarmInPeriod(fdm, principal_id, b_id_farm, timeframe),
    getAnimalCategoriesForFarm(fdm, principal_id, b_id_farm),
    // Every assignment up to the end of the year, to find the first move of each animal
    getAnimalAssignmentsForFarm(fdm, principal_id, b_id_farm, {
      start: new Date(0),
      end: timeframe.end,
    }),
  ])

  // Ordered by animal and start: the second assignment of an animal starts at its first move
  const firstMoveDates = new Map<string, Date>()
  for (let i = 1; i < assignments.length; i++) {
    const { l_id_animal, l_assigning_start } = assignments[i]
    if (assignments[i - 1].l_id_animal === l_id_animal && !firstMoveDates.has(l_id_animal)) {
      firstMoveDates.set(l_id_animal, l_assigning_start)
    }
  }

  const items = compareAnimals(localAnimals, remoteAnimals, herds, { firstMoveDates })
  return { items, localAnimals, herds, categories, reviewHash: getAnimalReviewHash(items) }
}

/** The default choice of an item: the first allowed action, with the suggested herd. */
function getDefaultChoice(
  item: RvoAnimalReviewItem,
  invalidLifeNumbers: Set<string>,
): AnimalImportChoice {
  const allowed = getAllowedAnimalImportActions(item)
  // A life number that fdm-core refuses would fail the whole save
  if (
    item.remote &&
    invalidLifeNumbers.has(item.remote.l_id_eartag) &&
    allowed.includes("IGNORE")
  ) {
    return { action: "IGNORE" }
  }
  const action = allowed[0]
  if (action !== "ADD_REMOTE" || !item.remote) return { action }
  if (item.suggestedHerd) return { action, values: { l_id_herd: item.suggestedHerd } }
  if (item.remote.suggestedCategory) {
    return { action, values: { l_id_category: item.remote.suggestedCategory } }
  }
  return { action }
}

/** The outcome of requesting the animals at I&R, for the page. */
export type AnimalImportFetchResult =
  | { status: "ok"; review: AnimalImportReview }
  | { status: "error"; accessDenied: boolean; ubnNotFound: boolean; message: string }

/**
 * Requests the animals of a year at I&R and compares them with the farm. Never throws: an error
 * comes back as a result, so the page can show it after streaming.
 *
 * @param rvoClient - A client logged in for the I&R services.
 * @param principal_id - The user.
 * @param b_id_farm - The farm.
 * @param request - The year, and the KvK number or UBNs to request.
 * @param source - How the user logged in, for analytics.
 */
export async function fetchAnimalImportReview(
  rvoClient: RvoClient,
  principal_id: string,
  b_id_farm: string,
  request: RvoAnimalRequest,
  source: "eherkenning" | "development",
): Promise<AnimalImportFetchResult> {
  const year = request.year
  try {
    captureEvent(principal_id, "animals_requested_rvo", { b_id_farm, calendar: year, source })

    // Animals that are already on the farm with the same stay need no details request
    const known = await getAnimalsForFarmInPeriod(
      fdm,
      principal_id,
      b_id_farm,
      getYearTimeframe(year),
    )
    const result = await fetchRvoAnimals(rvoClient, request, {
      knownAnimals: known.flatMap((animal) =>
        animal.l_id_eartag
          ? [
              {
                l_id_eartag: animal.l_id_eartag,
                l_arriving_date: animal.l_arriving_date,
                l_arriving_method: animal.l_arriving_method,
                l_leaving_date: animal.l_leaving_date,
                l_leaving_method: animal.l_leaving_method,
              },
            ]
          : [],
      ),
    })

    const { to } = getRvoAnimalPeriod(year)
    const mapped = toRvoImportAnimals(result, to)
    const warnings = [...result.warnings, ...mapped.warnings]
    const { items, herds, categories, reviewHash } = await compareWithFarm(
      principal_id,
      b_id_farm,
      year,
      mapped.animals,
    )

    const invalidLifeNumbers = new Set(
      warnings.flatMap((w) =>
        w.code === "invalid_life_number" && w.l_id_eartag ? [w.l_id_eartag] : [],
      ),
    )
    captureEvent(principal_id, "animals_requested_rvo_successful", {
      b_id_farm,
      calendar: year,
      source,
      ubn_count: result.ubns.length,
      rvo_animal_count: result.animals.length,
      warning_count: warnings.length,
    })

    return {
      status: "ok",
      review: {
        items,
        allowedActions: Object.fromEntries(
          items.map((item) => [item.item_id, getAllowedAnimalImportActions(item)]),
        ),
        defaultChoices: Object.fromEntries(
          items.map((item) => [item.item_id, getDefaultChoice(item, invalidLifeNumbers)]),
        ),
        remoteAnimals: mapped.animals,
        reviewHash,
        // In the order of the RVO table, so the choices read like the herds on Melkvee
        herds: [...herds]
          .sort((a, b) =>
            compareByAnimalCategory(
              { l_id_category: a.l_id_category, name: a.l_herd_name },
              { l_id_category: b.l_id_category, name: b.l_herd_name },
            ),
          )
          .map((herd) => ({
            l_id_herd: herd.l_id_herd,
            l_herd_name: herd.l_herd_name,
            l_id_category: herd.l_id_category,
            l_category: herd.l_category,
            l_specie: herd.l_specie,
            l_sex_options: herd.l_sex_options,
            l_start: herd.l_start,
            l_end: herd.l_end,
          })),
        categories: [...categories].sort(compareByAnimalCategory).map((category) => ({
          l_id_category: category.l_id_category,
          l_category: category.l_category,
          l_specie: category.l_specie,
          l_sex_options: category.l_sex_options,
        })),
        warnings,
        ubnCount: result.ubns.length,
      },
    }
  } catch (error) {
    const { status_code, edi_code } = getRvoErrorDetails(error)
    const accessDenied = isRvoPermissionDeniedError(error)
    const ubnNotFound = error instanceof RvoUbnNotFoundError
    captureEvent(principal_id, "animals_requested_rvo_failed", {
      b_id_farm,
      calendar: year,
      source,
      status_code,
      edi_code,
      access_denied: accessDenied,
    })
    if (!accessDenied && !ubnNotFound) {
      console.error("Error with requesting animals from RVO:", error)
    }
    return {
      status: "error",
      accessDenied,
      ubnNotFound,
      message: error instanceof Error ? error.message : String(error),
    }
  }
}

/** What the page sends back to save an animals import. */
export interface AnimalImportSubmission {
  remoteAnimals: RvoImportAnimal[]
  choices: Record<string, AnimalImportChoice>
  reviewHash: string
}

/** The outcome of saving an animals import. */
export type AnimalImportSaveResult =
  | { status: "saved"; added: number; updated: number; removed: number; herdsAdded: number }
  | { status: "stale" }
  | { status: "invalid"; issues: AnimalImportChoiceIssue[] }

/**
 * Saves the choices of a review. The farm's animals are read again and compared with the animals
 * from I&R; when the result differs from the review the user saw, nothing is saved.
 */
export async function saveAnimalImport(
  principal_id: string,
  b_id_farm: string,
  year: number,
  submission: AnimalImportSubmission,
): Promise<AnimalImportSaveResult> {
  const { items, herds, categories, reviewHash } = await compareWithFarm(
    principal_id,
    b_id_farm,
    year,
    submission.remoteAnimals,
  )
  if (reviewHash !== submission.reviewHash) return { status: "stale" }

  let plan: ReturnType<typeof resolveAnimalImportChoices>
  try {
    plan = resolveAnimalImportChoices(items, submission.choices, { herds, categories })
  } catch (error) {
    if (error instanceof AnimalImportChoiceError) return { status: "invalid", issues: error.issues }
    throw error
  }

  const result = await applyRvoAnimalImport(fdm, principal_id, b_id_farm, plan)
  captureEvent(principal_id, "animals_imported_rvo", {
    b_id_farm,
    calendar: year,
    added_count: result.added.length,
    updated_count: result.updated.length,
    removed_count: result.removed.length,
    herds_added_count: result.herdsAdded.length,
  })
  return {
    status: "saved",
    added: result.added.length,
    updated: result.updated.length,
    removed: result.removed.length,
    herdsAdded: result.herdsAdded.length,
  }
}

/** The result of a save that did not go through, for the page. */
export type AnimalImportActionResult =
  | { success: false; reason: "stale" | "missing" }
  | { success: false; reason: "invalid"; issues: { item_id: string; code: string }[] }
  | { success: false; reason: "failed"; message: string }

/** Throws a 403 when the animals import is not enabled for the user. */
export function assertAnimalImportEnabled(enabled: boolean): void {
  if (!enabled) {
    throw data("Dieren ophalen bij RVO is niet beschikbaar.", { status: 403 })
  }
}
