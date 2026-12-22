import {
  checkPermission,
  getAnimalAssignmentsForFarm,
  getAnimalCategoriesForFarm,
  getAnimalsForFarmInPeriod,
  getHerdsForFarmInPeriod,
  startOfDayInFdmTimeZone,
} from "@nmi-agro/fdm-core"
import { data } from "react-router"
import {
  createConfiguredRvoClient,
  getRvoCredentials,
  getRvoIenrDevClient,
  parseRvoToken,
} from "~/integrations/rvo.server"
import { captureEvent } from "~/lib/analytics.server"
import { compareByAnimalCategory } from "~/lib/animal-category-order"
import { fdm } from "~/lib/fdm.server"
import {
  AnimalImportChoiceError,
  type AnimalImportChoiceIssue,
  type AnimalImportChoice,
  applyRvoAnimalImport,
  compareAnimals,
  type FetchRvoAnimalsOptions,
  fetchRvoAnimals,
  getAllowedAnimalImportActions,
  getAnimalReviewHash,
  getRvoAnimalPeriod,
  getRvoErrorDetails,
  type ImportReviewAction,
  isRvoPermissionDeniedError,
  resolveAnimalImportChoices,
  RVO_ANIMAL_SPECIES,
  type RvoAnimalRequest,
  type RvoAnimalSpeciesCode,
  type RvoAnimalReviewItem,
  type RvoAnimalWarning,
  type RvoImportAnimal,
  RvoUbnNotFoundError,
  toRvoImportAnimals,
} from "~/lib/rvo.server"
import { isFeatureFlagEnabled } from "~/posthog.server"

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

/**
 * The FDM species whose list from I&R is complete: requested on a UBN, without a list that I&R
 * cut off, an animal left out for a withdrawn registration, or another I&R warning on a list.
 */
function getCompleteSpecies(
  ubns: { speciesCodes: RvoAnimalSpeciesCode[] }[],
  warnings: RvoAnimalWarning[],
): Set<string> {
  const gaps = warnings.filter(
    (w) => w.code === "truncated" || w.code === "withdrawn" || w.code === "ienr_warning",
  )
  // A gap without a species could be in any species
  if (gaps.some((w) => !w.speciesCode)) return new Set()
  const incomplete = new Set(gaps.map((w) => w.speciesCode))
  const species = new Set<string>()
  for (const code of ubns.flatMap((u) => u.speciesCodes)) {
    if (incomplete.has(code)) continue
    species.add(RVO_ANIMAL_SPECIES[code])
    // I&R registers horses and ponies as one species
    if (RVO_ANIMAL_SPECIES[code] === "horse") species.add("pony")
  }
  return species
}

/** The default choice of an item: the first allowed action, with the suggested herd. */
function getDefaultChoice(
  item: RvoAnimalReviewItem,
  invalidLifeNumbers: Set<string>,
  completeSpecies: Set<string>,
): AnimalImportChoice {
  const allowed = getAllowedAnimalImportActions(item)
  // A local animal that I&R lacks is only removed by default when I&R listed its species in full
  if (
    allowed[0] === "REMOVE_LOCAL" &&
    !(item.local && completeSpecies.has(item.local.l_specie)) &&
    allowed.includes("KEEP_LOCAL")
  ) {
    return { action: "KEEP_LOCAL" }
  }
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
 * @param options - `onProgress` to show how far the request is, and `signal` to stop it when the
 *   user leaves the page.
 */
export async function fetchAnimalImportReview(
  rvoClient: RvoClient,
  principal_id: string,
  b_id_farm: string,
  request: RvoAnimalRequest,
  source: "eherkenning" | "development",
  options: Pick<FetchRvoAnimalsOptions, "onProgress" | "signal"> = {},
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
      onProgress: options.onProgress,
      signal: options.signal,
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
    const completeSpecies = getCompleteSpecies(result.ubns, warnings)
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
          items.map((item) => [
            item.item_id,
            getDefaultChoice(item, invalidLifeNumbers, completeSpecies),
          ]),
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
    // The user left the page: nobody waits for the result, and nothing went wrong
    if (options.signal?.aborted) {
      return { status: "error", accessDenied: false, ubnNotFound: false, message: "aborted" }
    }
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

/**
 * Checks what the animals import needs from the user: the feature flag and write permission on
 * the farm. Throws a 403 otherwise.
 */
export async function assertCanImportAnimals(
  request: Request,
  principal_id: string,
  b_id_farm: string,
): Promise<void> {
  assertAnimalImportEnabled(await isFeatureFlagEnabled(principal_id, RVO_ANIMAL_IMPORT_FLAG, false))
  const canWrite = await checkPermission(
    fdm,
    "farm",
    "write",
    b_id_farm,
    principal_id,
    new URL(request.url).pathname,
    false,
  )
  if (!canWrite) {
    throw data("U heeft geen schrijfrechten op dit bedrijf.", { status: 403 })
  }
}

/** The search parameter that fetches in I&R development mode instead of with eHerkenning. */
export const RVO_IENR_DEV_PARAM = "ienr_dev"

/** The calendar year to import, or a 400 for "all years". */
export function getAnimalImportYear(calendar: string): number {
  const year = Number(calendar)
  if (!Number.isInteger(year)) {
    throw data("Kies een jaar om dieren bij RVO op te halen.", { status: 400 })
  }
  return year
}

/** How the animals of a request can be fetched, with the client and what to ask. */
export interface AnimalFetch {
  source: "eherkenning" | "development"
  client: RvoClient
  request: RvoAnimalRequest
}

/**
 * Works out how this request can fetch the animals: with the token of an eHerkenning login for
 * the animals import, or in I&R development mode when the URL asks for it. `null` when neither
 * applies, so the page shows how to connect.
 *
 * @param request - The request, for the token cookie and the URL.
 * @param kvkNumber - The farm's KvK number, needed with eHerkenning.
 * @param year - The calendar year to fetch.
 */
export async function getAnimalFetch(
  request: Request,
  kvkNumber: string | null,
  year: number,
): Promise<AnimalFetch | null> {
  const token = await parseRvoToken(request.headers.get("Cookie"), "animals")
  const credentials = getRvoCredentials()
  if (token && credentials && kvkNumber) {
    const client = createConfiguredRvoClient(credentials)
    client.setAccessToken(token.accessToken)
    return { source: "eherkenning", client, request: { year, kvkNumber } }
  }
  const dev = getRvoIenrDevClient()
  if (dev && new URL(request.url).searchParams.has(RVO_IENR_DEV_PARAM)) {
    return {
      source: "development",
      client: dev.client,
      request: {
        year,
        kvkNumber: dev.kvkNumber,
        ubns: dev.ubn ? [{ ubn: dev.ubn }] : undefined,
      },
    }
  }
  return null
}
