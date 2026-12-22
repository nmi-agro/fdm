import {
  type Animal,
  type AnimalCategoryCatalogue,
  addAnimal,
  animalCoatColorOptions,
  addHerd,
  type FdmType,
  type Herd,
  removeAnimals,
  startOfDayInFdmTimeZone,
  toFdmDateString,
  updateAnimal,
} from "@nmi-agro/fdm-core"
import { getDefaultHerdName } from "@nmi-agro/fdm-data"
import { createHash } from "node:crypto"
import { z } from "zod"
import type { ImportReviewAction } from "./types"
import {
  type AnimalCoatColor,
  type RvoAnimalRecord,
  type RvoAnimalSpecies,
  type RvoAnimalSpeciesCode,
  type RvoAnimalStay,
  type RvoAnimalWarning,
  type RvoAnimalsResult,
  suggestAnimalCategory,
} from "./animals"

// --- Methods -------------------------------------------------------------------------------

/** The arrival methods of fdm-core (`l_arriving_method`), one per way of arrival in I&R. */
export const RVO_ARRIVING_METHODS = ["born", "transferred", "imported"] as const
/** How an animal arrived on the farm. */
export type RvoArrivingMethod = (typeof RVO_ARRIVING_METHODS)[number]

/** The departure methods of fdm-core (`l_leaving_method`): afvoer and the I&R end reasons. */
export const RVO_LEAVING_METHODS = [
  "transferred",
  "slaughtered",
  "died",
  "exported",
  "culled",
  "missing",
] as const
/** How an animal left the farm. */
export type RvoLeavingMethod = (typeof RVO_LEAVING_METHODS)[number]

/**
 * The departure method for each reden einde code of I&R (domain `IRD_CODE_REDEN_EINDE_DIR`). The
 * codes `GI` and `II` (registration withdrawn) are not here: `fetchRvoAnimals` leaves those
 * animals out.
 */
export const IENR_END_REASON_METHODS: Readonly<Record<string, RvoLeavingMethod>> = {
  SL: "slaughtered",
  ND: "died",
  EX: "exported",
  RM: "culled",
  VM: "missing",
}

// --- Days ----------------------------------------------------------------------------------

/** The calendar day of a moment in the Netherlands, as `YYYY-MM-DD`. */
function dayKey(date: Date): string {
  return toFdmDateString(date)
}

function sameDay(a: Date | null, b: Date | null): boolean {
  if (a === null || b === null) return a === b
  return dayKey(a) === dayKey(b)
}

/**
 * The last moment of a calendar day (midnight UTC) in the Netherlands. A departure is stored at
 * the end of its day, as the app does, so the animal still counts on the day it leaves.
 */
function endOfFarmDay(day: Date): Date {
  const next = startOfDayInFdmTimeZone(
    day.getUTCFullYear(),
    day.getUTCMonth() + 1,
    day.getUTCDate() + 1,
  )
  return new Date(next.getTime() - 1)
}

function daysApart(a: Date, b: Date): number {
  return Math.abs(Date.parse(dayKey(a)) - Date.parse(dayKey(b))) / 86_400_000
}

// --- Mapping -------------------------------------------------------------------------------

/**
 * One stay of an animal from I&R in the shape of an FDM animal record. An animal with two stays
 * on the farm in the period gives two records, as an animal that returns does in FDM.
 */
export interface RvoImportAnimal {
  /** Identifies the stay: the life number and the day of arrival. */
  remote_id: string
  /** The I&R species code. */
  speciesCode: RvoAnimalSpeciesCode
  l_id_eartag: string
  l_id_worknumber: string | null
  l_specie: RvoAnimalSpecies
  l_sex: "female" | "male" | null
  l_birth_date: Date | null
  l_coatcolor: AnimalCoatColor | null
  l_id_eartag_mother: string | null
  /** The day of arrival (midnight UTC). */
  l_arriving_date: Date
  /** `null` when it cannot be told without the details of the animal. */
  l_arriving_method: RvoArrivingMethod | null
  /** The end of the day of departure in the Netherlands, or `null` while the animal is there. */
  l_leaving_date: Date | null
  /** `null` while the animal is there, or when the method cannot be told. */
  l_leaving_method: RvoLeavingMethod | null
  /** The suggested RVO animal category (see `suggestAnimalCategory`), or `null`. */
  suggestedCategory: string | null
}

function arrivingMethod(record: RvoAnimalRecord, stay: RvoAnimalStay): RvoArrivingMethod | null {
  if (record.l_birth_date && sameDay(stay.arrival, record.l_birth_date)) return "born"
  if (!record.detailsRequested) return null
  if (record.importDate && sameDay(stay.arrival, record.importDate)) return "imported"
  return "transferred"
}

/**
 * Turns the animals from `fetchRvoAnimals` into one record per stay, with the arrival and
 * departure methods:
 *
 * - Arrival: `born` when the stay starts on the birth date, `imported` when it starts on the import
 *   date, otherwise `transferred` (aanvoer).
 * - Departure: when the animal ended on the day it left (`dierEinddatum`), the method of its reden
 *   einde code (`SL` slaughtered, `ND` died, `EX` exported, `RM` culled, `VM` missing); otherwise
 *   `transferred` (afvoer). An end reason without a method gives an empty method and a warning
 *   `unknown_end_reason`.
 *
 * For an animal whose details were not requested, the methods that need them stay `null`.
 *
 * @param result - The result of `fetchRvoAnimals`.
 * @param referenceDate - The date to suggest a category on: the end of the period. An animal
 *   that left earlier gets the category it had when it left.
 * @returns One record per stay, and the warnings of the mapping.
 */
export function toRvoImportAnimals(
  result: Pick<RvoAnimalsResult, "animals">,
  referenceDate: Date,
): { animals: RvoImportAnimal[]; warnings: RvoAnimalWarning[] } {
  const mothers = new Set(
    result.animals
      .map((animal) => animal.l_id_eartag_mother)
      .filter((mother): mother is string => mother !== null),
  )
  const animals: RvoImportAnimal[] = []
  const warnings: RvoAnimalWarning[] = []

  for (const record of result.animals) {
    for (const stay of record.stays) {
      let l_leaving_method: RvoLeavingMethod | null = null
      if (stay.departure && record.detailsRequested) {
        if (record.endDate && sameDay(record.endDate, stay.departure)) {
          const code = record.endReasonCode
          l_leaving_method = (code && IENR_END_REASON_METHODS[code]) || null
          if (!l_leaving_method) {
            warnings.push({
              code: "unknown_end_reason",
              ienrCode: code ?? undefined,
              l_id_eartag: record.l_id_eartag,
              speciesCode: record.speciesCode,
            })
          }
        } else {
          l_leaving_method = "transferred"
        }
      }

      const categoryDate =
        stay.departure && stay.departure < referenceDate ? stay.departure : referenceDate
      animals.push({
        remote_id: `${record.l_id_eartag}@${dayKey(stay.arrival)}`,
        speciesCode: record.speciesCode,
        l_id_eartag: record.l_id_eartag,
        l_id_worknumber: record.l_id_worknumber,
        l_specie: record.l_specie,
        l_sex: record.l_sex,
        l_birth_date: record.l_birth_date,
        l_coatcolor: record.l_coatcolor,
        l_id_eartag_mother: record.l_id_eartag_mother,
        l_arriving_date: stay.arrival,
        l_arriving_method: arrivingMethod(record, stay),
        l_leaving_date: stay.departure ? endOfFarmDay(stay.departure) : null,
        l_leaving_method,
        suggestedCategory: suggestAnimalCategory(record, categoryDate, mothers),
      })
    }
  }
  return { animals, warnings }
}

// --- Compare -------------------------------------------------------------------------------

/** Status of an animal in the review of an import. */
export enum RvoAnimalReviewStatus {
  /** At I&R, and no local animal was found for it. */
  NEW_REMOTE = "NEW_REMOTE",
  /** At I&R, linked to a local animal without a life number in a fitting herd and period. */
  LINK_SUGGESTED = "LINK_SUGGESTED",
  /** Same life number, same values. */
  MATCH = "MATCH",
  /** Same life number, different values. */
  CONFLICT = "CONFLICT",
  /** A local animal that I&R does not list for the period. */
  NEW_LOCAL = "NEW_LOCAL",
}

/** A property that differs between a local animal and the animal at I&R. */
export type AnimalDiff =
  | "l_id_worknumber"
  | "l_birth_date"
  | "l_sex"
  | "l_coatcolor"
  | "l_id_eartag_mother"
  | "l_arriving_date"
  | "l_arriving_method"
  | "l_leaving_date"
  | "l_leaving_method"

/**
 * Why a local animal was linked to an animal at I&R: by `life_number`, by `herd_and_period` (an
 * animal without a life number), or `manual` (chosen by the user, see
 * {@link AnimalImportChoiceValues.l_id_animal}).
 */
export type AnimalMatchReason = "life_number" | "herd_and_period" | "manual"

/** The properties of a local animal that the import compares and changes. */
export type LocalAnimal = Pick<
  Animal,
  | "l_id_animal"
  | "l_id_eartag"
  | "l_id_worknumber"
  | "l_specie"
  | "l_sex"
  | "l_birth_date"
  | "l_coatcolor"
  | "l_id_eartag_mother"
  | "l_arriving_date"
  | "l_arriving_method"
  | "l_leaving_date"
  | "l_leaving_method"
  | "l_id_herd"
  | "l_id_category"
  | "l_sex_options"
>

/** The properties of a herd of the farm that the import needs. */
export type ImportHerd = Pick<
  Herd,
  "l_id_herd" | "l_herd_name" | "l_id_category" | "l_specie" | "l_sex_options" | "l_start" | "l_end"
>

/** An animal category that a new herd of the import can have. */
export type ImportAnimalCategory = Pick<
  AnimalCategoryCatalogue,
  "l_id_category" | "l_category" | "l_specie" | "l_sex_options"
>

/** One animal in the review of an import. */
export interface RvoAnimalReviewItem {
  /** `rvo:<remote_id>` for an animal at I&R, `local:<l_id_animal>` for a local animal only. */
  item_id: string
  status: RvoAnimalReviewStatus
  /** Why the local animal was linked; `null` when there is no link. */
  matchReason: Exclude<AnimalMatchReason, "manual"> | null
  /** The local animal, if any. */
  local?: LocalAnimal
  /** The animal at I&R, if any. */
  remote?: RvoImportAnimal
  /** The properties that differ, for a linked animal. */
  diffs: AnimalDiff[]
  /**
   * For a new animal: an existing herd of the suggested category that runs during its stay, or
   * `null` when there is none (a new herd of that category is then proposed).
   */
  suggestedHerd: string | null
  /**
   * Why a linked animal keeps its local arrival, because the arrival at I&R cannot be stored:
   * `herd_start` when its herd starts after that arrival, `later_move` when the animal moved to
   * another herd before it. `null` when the arrival can follow I&R.
   */
  localArrivalKept: "herd_start" | "later_move" | null
}

/** Options of {@link compareAnimals}. */
export interface CompareAnimalsOptions {
  /**
   * Per local animal, the day it first moved to another herd, if it did. An animal whose arrival
   * at I&R comes after that move keeps its local arrival.
   */
  firstMoveDates?: ReadonlyMap<string, Date>
}

type Day = string | null

function localStay(local: LocalAnimal): [Day, Day] {
  return [
    local.l_arriving_date ? dayKey(new Date(local.l_arriving_date)) : null,
    local.l_leaving_date ? dayKey(new Date(local.l_leaving_date)) : null,
  ]
}

function remoteStay(remote: RvoImportAnimal): [Day, Day] {
  return [
    dayKey(remote.l_arriving_date),
    remote.l_leaving_date ? dayKey(remote.l_leaving_date) : null,
  ]
}

/** Whether two stays share a day; `null` is an open start or end. */
function overlaps([aStart, aEnd]: [Day, Day], [bStart, bEnd]: [Day, Day]): boolean {
  return (
    (aStart === null || bEnd === null || aStart <= bEnd) &&
    (bStart === null || aEnd === null || bStart <= aEnd)
  )
}

/** Whether two species are the same animal kind; a horse at I&R may be a pony in FDM. */
function sameKind(a: string, b: string): boolean {
  const kind = (s: string) => (s === "pony" ? "horse" : s)
  return kind(a) === kind(b)
}

function allowsSex(sexOptions: readonly string[] | null, sex: string | null): boolean {
  return sex === null || sexOptions === null || sexOptions.includes(sex)
}

function normaliseEartag(eartag: string): string {
  return eartag.replace(/\s/g, "").toUpperCase()
}

function arrivalDistance(local: LocalAnimal, remote: RvoImportAnimal): number {
  return local.l_arriving_date
    ? daysApart(new Date(local.l_arriving_date), remote.l_arriving_date)
    : Number.MAX_SAFE_INTEGER
}

/** Whether a herd runs during a stay: started by its arrival and not ended before it left. */
function herdRunsDuring(
  herd: Pick<ImportHerd, "l_start" | "l_end">,
  arrival: Date,
  leaving: Date | null,
): boolean {
  if (herd.l_start && dayKey(new Date(herd.l_start)) > dayKey(arrival)) return false
  if (herd.l_end && (!leaving || dayKey(new Date(herd.l_end)) < dayKey(leaving))) return false
  return true
}

function findSuggestedHerd(remote: RvoImportAnimal, herds: ImportHerd[]): string | null {
  if (!remote.suggestedCategory) return null
  const candidates = herds
    .filter(
      (herd) =>
        herd.l_id_category === remote.suggestedCategory &&
        herdRunsDuring(herd, remote.l_arriving_date, remote.l_leaving_date),
    )
    .sort((a, b) => (a.l_herd_name ?? "").localeCompare(b.l_herd_name ?? ""))
  return candidates[0]?.l_id_herd ?? null
}

function differs(local: unknown, remote: unknown): boolean {
  if (local instanceof Date || remote instanceof Date) {
    return !sameDay(local ? new Date(local as Date) : null, (remote as Date | null) ?? null)
  }
  return (local ?? null) !== (remote ?? null)
}

/**
 * The properties that differ between a local animal and the animal at I&R. A value that I&R does
 * not have never counts as a difference, except the departure: no departure at I&R means the
 * animal is still on the farm.
 */
function getAnimalDiffs(local: LocalAnimal, remote: RvoImportAnimal): AnimalDiff[] {
  const diffs: AnimalDiff[] = []
  const check = (key: AnimalDiff, remoteValue: unknown, compareNull = false) => {
    if ((remoteValue !== null || compareNull) && differs(local[key], remoteValue)) diffs.push(key)
  }
  check("l_id_worknumber", remote.l_id_worknumber)
  check("l_birth_date", remote.l_birth_date)
  check("l_sex", remote.l_sex)
  check("l_coatcolor", remote.l_coatcolor)
  check("l_id_eartag_mother", remote.l_id_eartag_mother)
  check("l_arriving_date", remote.l_arriving_date)
  check("l_arriving_method", remote.l_arriving_method)
  check("l_leaving_date", remote.l_leaving_date, true)
  check("l_leaving_method", remote.l_leaving_method)
  return diffs
}

/**
 * Compares the animals of a farm with the animals at I&R, in two tiers:
 *
 * 1. **Life number.** A local animal with the same life number. When the life number has several
 *    stays or local records, a stay is linked to a record that overlaps it first, then to the
 *    remaining record with the nearest arrival.
 * 2. **Animals without a life number.** A remaining animal at I&R is linked to a local animal
 *    without a life number of the same species, whose herd category allows its sex and whose stay
 *    overlaps. A herd of the suggested category goes first, then the nearest arrival. Each local
 *    animal is linked once.
 *
 * Pass the local animals of the same period (`getAnimalsForFarmInPeriod`), so departed animals are
 * compared too.
 *
 * A linked animal keeps its local arrival when the arrival at I&R cannot be stored: when its herd
 * starts later, or when it moved to another herd before that arrival (see
 * {@link RvoAnimalReviewItem.localArrivalKept}).
 *
 * @param localAnimals - The animals of the farm in the period.
 * @param rvoAnimals - The animals at I&R, from {@link toRvoImportAnimals}.
 * @param herds - The herds of the farm, to suggest a herd for new animals.
 * @param options - The first moves of the local animals.
 * @returns One review item per animal at I&R and per local animal that is not linked.
 */
export function compareAnimals(
  localAnimals: LocalAnimal[],
  rvoAnimals: RvoImportAnimal[],
  herds: ImportHerd[],
  options: CompareAnimalsOptions = {},
): RvoAnimalReviewItem[] {
  const links = new Map<string, { local: LocalAnimal; reason: "life_number" | "herd_and_period" }>()
  const usedLocal = new Set<string>()
  const remotes = [...rvoAnimals].sort(
    (a, b) => a.l_arriving_date.getTime() - b.l_arriving_date.getTime(),
  )

  // Tier 1: life number, overlapping stays first
  const byEartag = new Map<string, LocalAnimal[]>()
  for (const local of localAnimals) {
    if (!local.l_id_eartag) continue
    const key = normaliseEartag(local.l_id_eartag)
    byEartag.set(key, [...(byEartag.get(key) ?? []), local])
  }
  for (const requireOverlap of [true, false]) {
    for (const remote of remotes) {
      if (links.has(remote.remote_id)) continue
      const candidates = (byEartag.get(normaliseEartag(remote.l_id_eartag)) ?? [])
        .filter((local) => !usedLocal.has(local.l_id_animal))
        .filter((local) => !requireOverlap || overlaps(localStay(local), remoteStay(remote)))
        .sort((a, b) => arrivalDistance(a, remote) - arrivalDistance(b, remote))
      const local = candidates[0]
      if (local) {
        links.set(remote.remote_id, { local, reason: "life_number" })
        usedLocal.add(local.l_id_animal)
      }
    }
  }

  // Tier 2: animals without a life number, best pairs first
  const withoutEartag = localAnimals.filter((local) => !local.l_id_eartag)
  const pairs: { remote: RvoImportAnimal; local: LocalAnimal; rank: number; distance: number }[] =
    []
  for (const remote of remotes) {
    if (links.has(remote.remote_id)) continue
    for (const local of withoutEartag) {
      if (
        sameKind(local.l_specie, remote.l_specie) &&
        allowsSex(local.l_sex_options, remote.l_sex) &&
        overlaps(localStay(local), remoteStay(remote))
      ) {
        pairs.push({
          remote,
          local,
          rank: local.l_id_category && local.l_id_category === remote.suggestedCategory ? 0 : 1,
          distance: arrivalDistance(local, remote),
        })
      }
    }
  }
  pairs.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.distance - b.distance ||
      a.remote.remote_id.localeCompare(b.remote.remote_id) ||
      a.local.l_id_animal.localeCompare(b.local.l_id_animal),
  )
  for (const { remote, local } of pairs) {
    if (links.has(remote.remote_id) || usedLocal.has(local.l_id_animal)) continue
    links.set(remote.remote_id, { local, reason: "herd_and_period" })
    usedLocal.add(local.l_id_animal)
  }

  const items: RvoAnimalReviewItem[] = rvoAnimals.map((remote) => {
    const item_id = `rvo:${remote.remote_id}`
    const link = links.get(remote.remote_id)
    if (!link) {
      return {
        item_id,
        status: RvoAnimalReviewStatus.NEW_REMOTE,
        matchReason: null,
        remote,
        diffs: [],
        suggestedHerd: findSuggestedHerd(remote, herds),
        localArrivalKept: null,
      }
    }
    const diffs = getAnimalDiffs(link.local, remote)
    const status =
      link.reason === "herd_and_period"
        ? RvoAnimalReviewStatus.LINK_SUGGESTED
        : diffs.length > 0
          ? RvoAnimalReviewStatus.CONFLICT
          : RvoAnimalReviewStatus.MATCH
    return {
      item_id,
      status,
      matchReason: link.reason,
      local: link.local,
      remote,
      diffs,
      suggestedHerd: null,
      localArrivalKept: diffs.includes("l_arriving_date")
        ? whyLocalArrivalIsKept(link.local, remote, herds, options.firstMoveDates)
        : null,
    }
  })

  for (const local of localAnimals) {
    if (usedLocal.has(local.l_id_animal)) continue
    items.push({
      item_id: `local:${local.l_id_animal}`,
      status: RvoAnimalReviewStatus.NEW_LOCAL,
      matchReason: null,
      local,
      diffs: [],
      suggestedHerd: null,
      localArrivalKept: null,
    })
  }
  return items
}

/**
 * Why the arrival at I&R cannot be stored for a linked animal: fdm-core moves the start of its
 * first herd assignment along, so that herd must run then, and a later move must come after it.
 */
function whyLocalArrivalIsKept(
  local: LocalAnimal,
  remote: RvoImportAnimal,
  herds: ImportHerd[],
  firstMoveDates: ReadonlyMap<string, Date> | undefined,
): RvoAnimalReviewItem["localArrivalKept"] {
  const arrival = dayKey(remote.l_arriving_date)
  const firstMove = firstMoveDates?.get(local.l_id_animal)
  if (firstMove && dayKey(firstMove) < arrival) return "later_move"
  const herd = herds.find((h) => h.l_id_herd === local.l_id_herd)
  if (herd?.l_start && dayKey(new Date(herd.l_start)) > arrival) return "herd_start"
  return null
}

// --- Review --------------------------------------------------------------------------------

/**
 * The actions that can be chosen for a review item; the first one is the default.
 *
 * - `NEW_REMOTE`: `ADD_REMOTE`, `IGNORE`.
 * - `LINK_SUGGESTED`: `UPDATE_FROM_REMOTE` (fills in the life number and the other values from
 *   I&R), `ADD_REMOTE` (adds it as a new animal and leaves the local one), `IGNORE`.
 * - `MATCH`: `KEEP_LOCAL`.
 * - `CONFLICT`: `UPDATE_FROM_REMOTE`, `KEEP_LOCAL`.
 * - `NEW_LOCAL`: without a life number `REMOVE_LOCAL`, `KEEP_LOCAL`: when I&R lists every animal
 *   of the species, a left-over counted animal means the count was too high. The caller keeps
 *   the animal by default when the list of its species is not complete. With a life number
 *   `KEEP_LOCAL`, `REMOVE_LOCAL`.
 *
 * @param item - The review item.
 * @returns The allowed actions, default first.
 */
export function getAllowedAnimalImportActions(
  item: Pick<RvoAnimalReviewItem, "status" | "local">,
): ImportReviewAction[] {
  switch (item.status) {
    case RvoAnimalReviewStatus.NEW_REMOTE:
      return ["ADD_REMOTE", "IGNORE"]
    case RvoAnimalReviewStatus.LINK_SUGGESTED:
      return ["UPDATE_FROM_REMOTE", "ADD_REMOTE", "IGNORE"]
    case RvoAnimalReviewStatus.MATCH:
      return ["KEEP_LOCAL"]
    case RvoAnimalReviewStatus.CONFLICT:
      return ["UPDATE_FROM_REMOTE", "KEEP_LOCAL"]
    case RvoAnimalReviewStatus.NEW_LOCAL:
      return item.local?.l_id_eartag
        ? ["KEEP_LOCAL", "REMOVE_LOCAL"]
        : ["REMOVE_LOCAL", "KEEP_LOCAL"]
  }
}

/** Values that refine the action of an {@link AnimalImportChoice}. */
export interface AnimalImportChoiceValues {
  /** `ADD_REMOTE`: an existing herd to add the animal to. */
  l_id_herd?: string
  /** `ADD_REMOTE`: add the animal to a new herd of this category instead. */
  l_id_category?: string
  /** `ADD_REMOTE`: record a horse from I&R as a pony. */
  l_specie?: "horse" | "pony"
  /**
   * `UPDATE_FROM_REMOTE` on a `LINK_SUGGESTED` item: link another local animal without a life
   * number instead of the suggested one.
   */
  l_id_animal?: string
  /** `UPDATE_FROM_REMOTE`: keep the local arrival and departure. */
  keepLocalDates?: boolean
}

/** The choice for one review item. */
export interface AnimalImportChoice {
  action: ImportReviewAction
  values?: AnimalImportChoiceValues
}

/**
 * The default choice for every review item: the first allowed action, with the suggested herd.
 *
 * @param items - The review items.
 * @returns The choices per item ID.
 */
export function getDefaultAnimalImportChoices(
  items: RvoAnimalReviewItem[],
): Record<string, AnimalImportChoice> {
  return Object.fromEntries(
    items.map((item) => [item.item_id, { action: getAllowedAnimalImportActions(item)[0] }]),
  )
}

/**
 * Computes a stable hash of the review items: their IDs, statuses, linked local animals and
 * differences, with the local and I&R values of each difference. Saving with an outdated hash
 * means the farm or I&R changed after the review.
 *
 * @param items - The review items.
 * @returns A hex-encoded SHA-256 hash.
 */
export function getAnimalReviewHash(items: RvoAnimalReviewItem[]): string {
  // Dates by day, so a review whose dates went through JSON still matches
  const value = (v: unknown) => (v instanceof Date ? dayKey(v) : (v ?? null))
  const normalized = [...items]
    .sort((a, b) => a.item_id.localeCompare(b.item_id))
    .map((item) => [
      item.item_id,
      item.status,
      item.local?.l_id_animal ?? null,
      // The compared values too, so a value changed after the review makes the review stale
      [...item.diffs]
        .sort()
        .map((key) => [key, value(item.local?.[key]), value(item.remote?.[key])]),
    ])
  return createHash("sha256").update(JSON.stringify(normalized)).digest("hex")
}

// --- Plan ----------------------------------------------------------------------------------

const SexSchema = z.enum(["female", "male"])
const CoatColorSchema = z.enum(
  animalCoatColorOptions.map((o) => o.value) as [AnimalCoatColor, ...AnimalCoatColor[]],
)

/** Zod schema for an animal that an import adds. */
export const RvoAnimalInitSchema = z.object({
  /** An existing herd, or the `key` of a herd in `herdsToAdd`. */
  l_id_herd: z.string().optional(),
  new_herd: z.string().optional(),
  l_id_eartag: z.string(),
  l_id_worknumber: z.string().nullable(),
  l_specie: z.enum(["cattle", "sheep", "goat", "horse", "pony"]),
  l_sex: SexSchema.nullable(),
  l_birth_date: z.coerce.date().nullable(),
  l_coatcolor: CoatColorSchema.nullable(),
  l_id_eartag_mother: z.string().nullable(),
  l_arriving_date: z.coerce.date(),
  l_arriving_method: z.enum(RVO_ARRIVING_METHODS),
  l_leaving_date: z.coerce.date().nullable(),
  l_leaving_method: z.enum(RVO_LEAVING_METHODS).nullable(),
})

/** Zod schema for a change to a local animal. Only the values that change are present. */
export const RvoAnimalUpdateSchema = z.object({
  l_id_animal: z.string(),
  l_id_eartag: z.string().optional(),
  l_id_worknumber: z.string().optional(),
  l_sex: SexSchema.optional(),
  l_birth_date: z.coerce.date().optional(),
  l_coatcolor: CoatColorSchema.optional(),
  l_id_eartag_mother: z.string().optional(),
  l_arriving_date: z.coerce.date().optional(),
  l_arriving_method: z.enum(RVO_ARRIVING_METHODS).optional(),
  l_leaving_date: z.coerce.date().nullable().optional(),
  l_leaving_method: z.enum(RVO_LEAVING_METHODS).nullable().optional(),
})

/** Zod schema for the changes of an animals import. */
export const RvoAnimalImportPlanSchema = z.object({
  /** New herds, one per category; `key` is referred to by `new_herd` of an added animal. */
  herdsToAdd: z.array(
    z.object({ key: z.string(), l_id_category: z.string(), l_herd_name: z.string() }),
  ),
  animalsToAdd: z.array(RvoAnimalInitSchema),
  /** Changes to local animals, including the animals without a life number that are linked. */
  animalsToUpdate: z.array(RvoAnimalUpdateSchema),
  /** Local animals to delete. */
  animalsToRemove: z.array(z.string()),
})

/**
 * Zod schema for the animals from {@link toRvoImportAnimals} as they come back from a review
 * page, with their dates as ISO strings.
 */
export const RvoImportAnimalSchema = z.object({
  remote_id: z.string(),
  speciesCode: z.enum(["1", "3", "4", "7"]),
  l_id_eartag: z.string().min(1),
  l_id_worknumber: z.string().nullable(),
  l_specie: z.enum(["cattle", "sheep", "goat", "horse"]),
  l_sex: SexSchema.nullable(),
  l_birth_date: z.coerce.date().nullable(),
  l_coatcolor: CoatColorSchema.nullable(),
  l_id_eartag_mother: z.string().nullable(),
  l_arriving_date: z.coerce.date(),
  l_arriving_method: z.enum(RVO_ARRIVING_METHODS).nullable(),
  l_leaving_date: z.coerce.date().nullable(),
  l_leaving_method: z.enum(RVO_LEAVING_METHODS).nullable(),
  suggestedCategory: z.string().nullable(),
}) satisfies z.ZodType<RvoImportAnimal, unknown>

/** Zod schema for the choices of a review, keyed by item ID (see {@link AnimalImportChoice}). */
export const AnimalImportChoicesSchema = z.record(
  z.string(),
  z.object({
    action: z.enum([
      "ADD_REMOTE",
      "UPDATE_FROM_REMOTE",
      "KEEP_LOCAL",
      "REMOVE_LOCAL",
      "CLOSE_LOCAL",
      "IGNORE",
      "NO_ACTION",
    ]),
    values: z
      .object({
        l_id_herd: z.string().optional(),
        l_id_category: z.string().optional(),
        l_specie: z.enum(["horse", "pony"]).optional(),
        l_id_animal: z.string().optional(),
        keepLocalDates: z.boolean().optional(),
      })
      .optional(),
  }),
) satisfies z.ZodType<Record<string, AnimalImportChoice>, unknown>

/** An animal that an import adds. */
export type RvoAnimalInit = z.infer<typeof RvoAnimalInitSchema>
/** A change to a local animal. */
export type RvoAnimalUpdate = z.infer<typeof RvoAnimalUpdateSchema>
/** The changes of an animals import. */
export type RvoAnimalImportPlan = z.infer<typeof RvoAnimalImportPlanSchema>

/**
 * A problem with the choices for a review item.
 *
 * - `unknown_item`: there is no review item with this ID.
 * - `action_not_allowed`: the action does not fit the status of the item.
 * - `linked_twice`: a local animal would be linked to two animals at I&R, or linked and removed.
 * - `invalid_value`: a value does not fit, such as a herd whose category does not allow the
 *   animal's sex or that does not run during its stay.
 */
export interface AnimalImportChoiceIssue {
  item_id: string
  code: "unknown_item" | "action_not_allowed" | "linked_twice" | "invalid_value"
  message: string
}

/** Thrown by {@link resolveAnimalImportChoices} when choices do not fit the review items. */
export class AnimalImportChoiceError extends Error {
  /** The problems found. */
  readonly issues: AnimalImportChoiceIssue[]

  constructor(issues: AnimalImportChoiceIssue[]) {
    super(`Invalid import choices: ${issues.map((i) => `${i.item_id}: ${i.message}`).join("; ")}`)
    this.name = "AnimalImportChoiceError"
    this.issues = issues
  }
}

/** What {@link resolveAnimalImportChoices} needs besides the items. */
export interface AnimalImportContext {
  /** The herds of the farm. */
  herds: ImportHerd[]
  /** The animal categories that a new herd can have. */
  categories: ImportAnimalCategory[]
}

/** The values of a local animal that `UPDATE_FROM_REMOTE` takes from I&R when they differ. */
const UPDATE_KEYS = [
  "l_id_worknumber",
  "l_birth_date",
  "l_sex",
  "l_coatcolor",
  "l_id_eartag_mother",
  "l_arriving_date",
  "l_arriving_method",
  "l_leaving_date",
  "l_leaving_method",
] as const
const ARRIVAL_KEYS = new Set<string>(["l_arriving_date", "l_arriving_method"])
const LEAVING_KEYS = new Set<string>(["l_leaving_date", "l_leaving_method"])

/**
 * Turns the choices for the review items into the changes to apply with
 * {@link applyRvoAnimalImport}.
 *
 * - `ADD_REMOTE` adds the animal to the herd of the choice: `l_id_herd`, a new herd of
 *   `l_id_category`, the suggested herd, or a new herd of the suggested category.
 * - `UPDATE_FROM_REMOTE` takes every value from I&R that differs; a value I&R does not have is
 *   kept. A linked animal without a life number also gets the life number. With `keepLocalDates`,
 *   the arrival and departure stay as they are.
 * - `REMOVE_LOCAL` deletes the local animal.
 * - `KEEP_LOCAL`, `IGNORE` and `NO_ACTION` change nothing, and so does an item without a choice.
 *
 * @param items - The review items from {@link compareAnimals}.
 * @param choices - The choice per item ID.
 * @param context - The herds and categories of the farm.
 * @returns The changes to apply.
 * @throws {AnimalImportChoiceError} When a choice does not fit its item.
 */
export function resolveAnimalImportChoices(
  items: RvoAnimalReviewItem[],
  choices: Record<string, AnimalImportChoice>,
  context: AnimalImportContext,
): RvoAnimalImportPlan {
  const issues: AnimalImportChoiceIssue[] = []
  const itemsById = new Map(items.map((item) => [item.item_id, item]))

  for (const [item_id, choice] of Object.entries(choices)) {
    const item = itemsById.get(item_id)
    if (!item) {
      issues.push({ item_id, code: "unknown_item", message: "No review item with this ID." })
    } else if (
      choice.action !== "NO_ACTION" &&
      !getAllowedAnimalImportActions(item).includes(choice.action)
    ) {
      issues.push({
        item_id,
        code: "action_not_allowed",
        message: `Action ${choice.action} is not allowed for status ${item.status}.`,
      })
    }
  }
  if (issues.length > 0) throw new AnimalImportChoiceError(issues)

  // Every local animal of the review, to check a manual link
  const locals = new Map<string, LocalAnimal>()
  for (const item of items) if (item.local) locals.set(item.local.l_id_animal, item.local)

  const plan: RvoAnimalImportPlan = {
    herdsToAdd: [],
    animalsToAdd: [],
    animalsToUpdate: [],
    animalsToRemove: [],
  }
  const linkedBy = new Map<string, string[]>()
  const removed = new Map<string, string>()

  for (const item of items) {
    const choice = choices[item.item_id]
    if (!choice) continue
    const values = choice.values ?? {}

    if (choice.action === "REMOVE_LOCAL" && item.local) {
      plan.animalsToRemove.push(item.local.l_id_animal)
      removed.set(item.local.l_id_animal, item.item_id)
      continue
    }

    if (choice.action === "ADD_REMOTE" && item.remote) {
      const init = resolveAddition(item, values, context, plan, issues)
      if (init) plan.animalsToAdd.push(init)
      continue
    }

    if (choice.action === "UPDATE_FROM_REMOTE" && item.remote && item.local) {
      let local = item.local
      if (values.l_id_animal && values.l_id_animal !== local.l_id_animal) {
        if (item.status !== RvoAnimalReviewStatus.LINK_SUGGESTED) {
          issues.push({
            item_id: item.item_id,
            code: "invalid_value",
            message: "Only a suggested link can be changed to another animal.",
          })
          continue
        }
        const chosen = locals.get(values.l_id_animal)
        if (!chosen || !fitsWithoutEartag(chosen, item.remote)) {
          issues.push({
            item_id: item.item_id,
            code: "invalid_value",
            message: "The chosen animal has a life number, or another species or sex.",
          })
          continue
        }
        local = chosen
      }
      linkedBy.set(local.l_id_animal, [...(linkedBy.get(local.l_id_animal) ?? []), item.item_id])

      const update = resolveUpdate(item, local, values, context.herds)
      if (update.l_sex && !allowsSex(local.l_sex_options, update.l_sex)) {
        issues.push({
          item_id: item.item_id,
          code: "invalid_value",
          message: "The herd of the local animal does not allow the sex from I&R.",
        })
        continue
      }
      if (Object.keys(update).length > 1) plan.animalsToUpdate.push(update)
    }
  }

  for (const [l_id_animal, itemIds] of linkedBy) {
    const removing = removed.get(l_id_animal)
    if (itemIds.length > 1 || removing) {
      for (const item_id of [...itemIds, ...(removing ? [removing] : [])]) {
        issues.push({
          item_id,
          code: "linked_twice",
          message: "This local animal is linked to more than one animal, or linked and removed.",
        })
      }
    }
  }

  if (issues.length > 0) throw new AnimalImportChoiceError(issues)
  return plan
}

/** Whether a local animal without a life number can be the animal at I&R. */
function fitsWithoutEartag(local: LocalAnimal, remote: RvoImportAnimal): boolean {
  return (
    !local.l_id_eartag &&
    sameKind(local.l_specie, remote.l_specie) &&
    allowsSex(local.l_sex_options, remote.l_sex)
  )
}

function resolveUpdate(
  item: RvoAnimalReviewItem,
  local: LocalAnimal,
  values: AnimalImportChoiceValues,
  herds: ImportHerd[],
): RvoAnimalUpdate {
  const remote = item.remote as RvoImportAnimal
  // A manually chosen animal is checked here, as the review only checked the suggested one; its
  // moves are not known here, so fdm-core refuses an arrival after a move
  const localArrivalKept =
    local === item.local
      ? item.localArrivalKept !== null
      : whyLocalArrivalIsKept(local, remote, herds, undefined) !== null
  const keepArrival = values.keepLocalDates === true || localArrivalKept
  const update: Record<string, unknown> = { l_id_animal: local.l_id_animal }
  if (!local.l_id_eartag) update.l_id_eartag = remote.l_id_eartag
  for (const key of UPDATE_KEYS) {
    if (keepArrival && ARRIVAL_KEYS.has(key)) continue
    if (values.keepLocalDates && LEAVING_KEYS.has(key)) continue
    const remoteValue = remote[key]
    // A value I&R does not have is kept; no departure at I&R means the animal is still there
    if (remoteValue === null && key !== "l_leaving_date") continue
    if (differs(local[key], remoteValue)) update[key] = remoteValue
  }
  // Clearing the departure clears its method too
  if ("l_leaving_date" in update && update.l_leaving_date === null) update.l_leaving_method = null

  // An animal born on the farm arrives on its birth date. One that keeps another arrival, such as
  // a counted animal (recorded as born, without a birth date), came from another holding.
  const method = update.l_arriving_method ?? local.l_arriving_method
  const birth = (update.l_birth_date ?? local.l_birth_date) as Date | null
  const arrival = (update.l_arriving_date ?? local.l_arriving_date) as Date | null
  if (method === "born" && birth && arrival && !sameDay(new Date(birth), new Date(arrival))) {
    update.l_arriving_method = "transferred"
  }
  return update as RvoAnimalUpdate
}

function resolveAddition(
  item: RvoAnimalReviewItem,
  values: AnimalImportChoiceValues,
  context: AnimalImportContext,
  plan: RvoAnimalImportPlan,
  issues: AnimalImportChoiceIssue[],
): RvoAnimalInit | null {
  const remote = item.remote as RvoImportAnimal
  const l_specie: RvoAnimalInit["l_specie"] =
    values.l_specie === "pony" && remote.l_specie === "horse" ? "pony" : remote.l_specie
  const invalid = (message: string) => {
    issues.push({ item_id: item.item_id, code: "invalid_value", message })
    return null
  }

  let herd: { l_id_herd?: string; new_herd?: string }
  const existingId = values.l_id_herd ?? (values.l_id_category ? undefined : item.suggestedHerd)
  if (existingId) {
    const existing = context.herds.find((h) => h.l_id_herd === existingId)
    if (!existing) return invalid("The chosen herd does not exist on this farm.")
    if (existing.l_specie && existing.l_specie !== l_specie) {
      return invalid("The herd is for another species.")
    }
    if (!allowsSex(existing.l_sex_options, remote.l_sex)) {
      return invalid("The category of the herd does not allow the sex of the animal.")
    }
    if (!herdRunsDuring(existing, remote.l_arriving_date, remote.l_leaving_date)) {
      return invalid("The herd does not run during the stay of the animal.")
    }
    herd = { l_id_herd: existing.l_id_herd }
  } else {
    const l_id_category = values.l_id_category ?? remote.suggestedCategory
    if (!l_id_category) return invalid("Choose a herd or a category for the animal.")
    const category = context.categories.find((c) => c.l_id_category === l_id_category)
    if (!category) return invalid("The chosen category is not available for this farm.")
    if (category.l_specie !== l_specie) return invalid("The category is for another species.")
    if (!allowsSex(category.l_sex_options, remote.l_sex)) {
      return invalid("The category does not allow the sex of the animal.")
    }
    if (!plan.herdsToAdd.some((h) => h.key === l_id_category)) {
      plan.herdsToAdd.push({
        key: l_id_category,
        l_id_category,
        // A short name such as "Melkkoeien"; the category label is shown next to it
        l_herd_name: getDefaultHerdName(l_id_category, category.l_category),
      })
    }
    herd = { new_herd: l_id_category }
  }

  return {
    ...herd,
    l_id_eartag: remote.l_id_eartag,
    l_id_worknumber: remote.l_id_worknumber,
    l_specie,
    l_sex: remote.l_sex,
    l_birth_date: remote.l_birth_date,
    l_coatcolor: remote.l_coatcolor,
    l_id_eartag_mother: remote.l_id_eartag_mother,
    l_arriving_date: remote.l_arriving_date,
    // Without the details, an animal that was not born on the farm came from another holding
    l_arriving_method: remote.l_arriving_method ?? "transferred",
    l_leaving_date: remote.l_leaving_date,
    l_leaving_method: remote.l_leaving_method,
  }
}

// --- Apply ---------------------------------------------------------------------------------

/** What an animals import changed. */
export interface RvoAnimalImportResult {
  /** IDs of the herds that were added. */
  herdsAdded: string[]
  /** IDs of the animals that were added. */
  added: string[]
  /** IDs of the animals that were updated. */
  updated: string[]
  /** IDs of the animals that were removed. */
  removed: string[]
}

/**
 * Applies the changes of an animals import in one transaction, through the fdm-core functions,
 * so their permission checks, farm lock and identifier checks apply. Animals are removed first,
 * so their numbers are free, then herds are added, animals updated and animals added. When one
 * change fails, nothing is saved.
 *
 * New herds get no start date, so they run on every arrival date.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal performing the import; needs write access to the farm.
 * @param b_id_farm - The farm.
 * @param plan - The changes, from {@link resolveAnimalImportChoices}.
 * @returns The IDs of the herds and animals that were added, updated and removed.
 */
export async function applyRvoAnimalImport(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
  plan: RvoAnimalImportPlan,
): Promise<RvoAnimalImportResult> {
  const result: RvoAnimalImportResult = { herdsAdded: [], added: [], updated: [], removed: [] }

  await fdm.transaction(async (tx) => {
    if (plan.animalsToRemove.length > 0) {
      await removeAnimals(tx, principal_id, plan.animalsToRemove)
      result.removed.push(...plan.animalsToRemove)
    }

    const newHerds = new Map<string, string>()
    for (const herd of plan.herdsToAdd) {
      const l_id_herd = await addHerd(tx, principal_id, b_id_farm, {
        l_herd_name: herd.l_herd_name,
        l_id_category: herd.l_id_category,
      })
      newHerds.set(herd.key, l_id_herd)
      result.herdsAdded.push(l_id_herd)
    }

    for (const { l_id_animal, ...properties } of plan.animalsToUpdate) {
      await updateAnimal(tx, principal_id, l_id_animal, properties)
      result.updated.push(l_id_animal)
    }

    for (const { l_id_herd, new_herd, ...animal } of plan.animalsToAdd) {
      const herdId = l_id_herd ?? (new_herd ? newHerds.get(new_herd) : undefined)
      if (!herdId) throw new Error("An added animal has no herd")
      const l_id_animal = await addAnimal(tx, principal_id, b_id_farm, herdId, {
        ...animal,
        l_leaving_date: animal.l_leaving_date ?? undefined,
        l_leaving_method: animal.l_leaving_method ?? undefined,
      })
      result.added.push(l_id_animal)
    }
  })

  return result
}
