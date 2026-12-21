import type { RvoClient } from "@nmi-agro/rvo-connector"
import { animalCoatColorOptions } from "@nmi-agro/fdm-core"
import { parseCattleEartag } from "@nmi-agro/fdm-data"
import { z } from "zod"

/**
 * The I&R species codes that the animals import supports, with the FDM species they map to.
 * Pigs, poultry and other species without an individual registration in I&R are not supported.
 */
export const RVO_ANIMAL_SPECIES = {
  "1": "cattle",
  "3": "sheep",
  "4": "goat",
  "7": "horse",
} as const

/** An I&R species code that the animals import supports. */
export type RvoAnimalSpeciesCode = keyof typeof RVO_ANIMAL_SPECIES

/** The FDM species of an animal from I&R. */
export type RvoAnimalSpecies = (typeof RVO_ANIMAL_SPECIES)[RvoAnimalSpeciesCode]

const SPECIES_CODES = Object.keys(RVO_ANIMAL_SPECIES) as RvoAnimalSpeciesCode[]

/** I&R warning that `raadplegenDieren` gives when it cut off the list at its maximum. */
const IENR_LIST_TRUNCATED = "IRD-01545"

/**
 * Reden einde codes that mean the registration was withdrawn: `GI` (geboorte ingetrokken) and
 * `II` (import ingetrokken). Such an animal is not imported.
 */
const WITHDRAWN_REASONS = new Set(["GI", "II"])

/** How many `raadplegenDierDetails` requests run at the same time, by default. */
const DEFAULT_DETAILS_CONCURRENCY = 4

/**
 * A UBN (meldingeenheid) to request the animals of, with the relatienummer of its houder and the
 * species kept there. The relatienummer is only used for the requests and is never returned.
 */
interface Meldingeenheid {
  ubn: string
  relatienummer: string
  species: RvoAnimalSpeciesCode[]
}

/** A UBN entered by the user, for when the KvK number gives no UBN. */
export interface RvoUbnInput {
  /** The UBN (meldingeenheid). */
  ubn: string
  /** The relatienummer of the houder; looked up at I&R when left out. */
  relatienummer?: string
}

/** What to request from I&R. */
export interface RvoAnimalRequest {
  /** The year to request; the period runs from 1 January to 31 December, or to today. */
  year: number
  /** The KvK number of the farm, to look up its UBNs. */
  kvkNumber?: string
  /** UBNs to request instead of those of the KvK number. */
  ubns?: RvoUbnInput[]
}

/** A stay of an animal on the farm: on one of its UBNs, or on several that follow each other. */
export interface RvoAnimalStay {
  /** The day the animal arrived (`aanvoerDatumME`). */
  arrival: Date
  /** The day the animal left (`afvoerDatumME`), or `null` when it is still there. */
  departure: Date | null
}

/** An animal at I&R, with its stays on the farm. */
export interface RvoAnimalRecord {
  /** The life number: land code and levensnummer; for cattle normalised like fdm-core does. */
  l_id_eartag: string
  /** The work number on the UBN, if any. */
  l_id_worknumber: string | null
  /** The I&R species code. */
  speciesCode: RvoAnimalSpeciesCode
  /** The FDM species. */
  l_specie: RvoAnimalSpecies
  /** The sex: `V` → `female`, `M` → `male`, anything else → `null`. */
  l_sex: "female" | "male" | null
  /** The birth date. */
  l_birth_date: Date | null
  /**
   * The I&R coat colour code (see `animalCoatColorOptions` in fdm-core), or `null` when I&R has
   * none or a code that is not in that list.
   */
  l_coatcolor: AnimalCoatColor | null
  /** The life number of the mother. */
  l_id_eartag_mother: string | null
  /** The stays on the farm's UBNs that overlap the requested period, oldest first. */
  stays: RvoAnimalStay[]
  /** The day the animal was imported into the Netherlands, if it was. */
  importDate: Date | null
  /** The day the animal's life or registration ended (`dierEinddatum`). */
  endDate: Date | null
  /** The I&R code of the reason it ended (`dierRedenEinde`, domain `IRD_CODE_REDEN_EINDE_DIR`). */
  endReasonCode: string | null
  /** The birth dates of the animal's offspring; only requested for female cattle. */
  offspringBirthDates: Date[]
  /**
   * Whether the details were requested. When `false`, the stays come from the animal list (one
   * stay) and `importDate`, `endDate`, `endReasonCode` and `offspringBirthDates` are unknown.
   */
  detailsRequested: boolean
}

/** Something the user should know about the data from I&R; never contains personal data. */
export interface RvoAnimalWarning {
  /**
   * - `truncated`: I&R cut off the list of a single day, so animals may be missing.
   * - `ienr_warning`: another I&R warning on a list.
   * - `invalid_life_number`: a cattle life number that fdm-core does not accept.
   * - `details_failed`: the details of an animal could not be requested; its stay comes from
   *   the list.
   * - `withdrawn`: the registration of the animal was withdrawn (reden einde `GI` or `II`), so
   *   the animal is left out.
   * - `unknown_end_reason`: the animal ended on the farm with a reden einde that FDM has no
   *   departure method for; the method stays empty (see `toRvoImportAnimals`).
   */
  code:
    | "truncated"
    | "ienr_warning"
    | "invalid_life_number"
    | "details_failed"
    | "withdrawn"
    | "unknown_end_reason"
  /** The I&R code, for `ienr_warning`, `details_failed`, `withdrawn` and `unknown_end_reason`. */
  ienrCode?: string
  ubn?: string
  speciesCode?: RvoAnimalSpeciesCode
  l_id_eartag?: string
}

/** The result of {@link fetchRvoAnimals}. */
export interface RvoAnimalsResult {
  /** The UBNs that were requested, with the species requested on each. */
  ubns: { ubn: string; speciesCodes: RvoAnimalSpeciesCode[] }[]
  /** The animals that were on the farm during the period, each with its stays. */
  animals: RvoAnimalRecord[]
  /** Warnings to show in the review. */
  warnings: RvoAnimalWarning[]
}

/** An animal that is already in FDM, to skip its details request when nothing changed. */
export interface KnownRvoAnimal {
  l_id_eartag: string
  l_arriving_date: Date | null
  l_arriving_method: string | null
  l_leaving_date: Date | null
  l_leaving_method: string | null
}

/**
 * How far {@link fetchRvoAnimals} is, to show progress:
 * - `ubns`: looking up the farm's UBNs (`done` and `total` are 0 until they are known, then 1).
 * - `lists`: requesting the animal list per UBN and species, `done` of `total` lists.
 * - `details`: requesting the details per animal, `done` of `total` animals; a known animal
 *   whose stay did not change counts as done without a request.
 */
export interface RvoAnimalsProgress {
  step: "ubns" | "lists" | "details"
  done: number
  total: number
}

/** Options of {@link fetchRvoAnimals}. */
export interface FetchRvoAnimalsOptions {
  /** Animals already in FDM: their details are not requested again when their stay is the same. */
  knownAnimals?: KnownRvoAnimal[]
  /** How many details requests run at the same time. Defaults to 4. */
  concurrency?: number
  /** The current date, for the end of the period in the current year. Defaults to now. */
  today?: Date
  /** Called as the fetch moves on; see {@link RvoAnimalsProgress}. Errors in it are ignored. */
  onProgress?: (progress: RvoAnimalsProgress) => void
  /**
   * Stops the fetch: no new request starts once it is aborted, and the fetch rejects with the
   * signal's reason. Requests that already started run to their end.
   */
  signal?: AbortSignal
}

// --- Response schemas: only the fields the import uses -------------------------------------

const ienrValue = z.string().nullish()

const VerwerkingsresultaatSchema = z
  .object({
    foutcode: ienrValue,
    soortFoutIndicator: ienrValue,
    overigeControleResultaten: z
      .array(z.object({ foutcode: ienrValue, soortFoutIndicator: ienrValue }))
      .default([]),
  })
  .nullish()

const MeldingeenhedenResponseSchema = z.object({
  verwerkingsresultaat: VerwerkingsresultaatSchema,
  meldingeenheidgegevens: z
    .array(
      z.object({
        MEnummer: ienrValue,
        datumEindeME: ienrValue,
        relatienummerHouder: ienrValue,
        diersoortgegevens: z
          .array(z.object({ dierSoort: ienrValue, datumEinde: ienrValue }))
          .default([]),
      }),
    )
    .default([]),
})

const HoudersResponseSchema = z.object({
  houdergegevens: z.array(z.object({ relatienummerHouder: ienrValue })).default([]),
})

const DierSchema = z.object({
  dierLandcode: ienrValue,
  dierLevensnummer: ienrValue,
  dierWerknummer: ienrValue,
  moederLandcode: ienrValue,
  moederLevensnummer: ienrValue,
  dierSoort: ienrValue,
  geboorteDatum: ienrValue,
  dierHaarkleur: ienrValue,
  dierGeslacht: ienrValue,
  dierVerblijfplaats: z.object({ datumIngang: ienrValue, datumEinde: ienrValue }).nullish(),
})

const DierenResponseSchema = z.object({
  verwerkingsresultaat: VerwerkingsresultaatSchema,
  dieren: z.array(DierSchema).default([]),
})

const DierDetailsResponseSchema = z.object({
  dierDetails: z
    .object({
      importDatum: ienrValue,
      dierEinddatum: ienrValue,
      dierRedenEinde: ienrValue,
    })
    .nullish(),
  dierDetailsVerblijfplaatsen: z
    .array(
      z.object({
        meldingeenheid: ienrValue,
        aanvoerDatumME: ienrValue,
        afvoerDatumME: ienrValue,
      }),
    )
    .default([]),
  dierNakomelingen: z.array(z.object({ geboorteDatum: ienrValue })).default([]),
})

type Dier = z.infer<typeof DierSchema>
type DierDetails = z.infer<typeof DierDetailsResponseSchema>

// --- Dates ---------------------------------------------------------------------------------

/**
 * Parses an I&R date (`DD-MM-YYYY`) to midnight UTC of that day, the way FDM stores a calendar
 * day such as a birth date.
 *
 * @returns The date, or `null` when the value is empty or not a valid date.
 */
export function parseIenrDate(value: string | null | undefined): Date | null {
  const match = value?.match(/^(\d{2})-(\d{2})-(\d{4})$/)
  if (!match) return null
  const [, day, month, year] = match.map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCDate() === day && date.getUTCMonth() === month - 1 ? date : null
}

/** Formats a calendar day (midnight UTC) as an I&R date (`DD-MM-YYYY`). */
export function formatIenrDate(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, "0")
  const month = String(date.getUTCMonth() + 1).padStart(2, "0")
  return `${day}-${month}-${date.getUTCFullYear()}`
}

function startOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

function addDays(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days))
}

function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000)
}

function sameDay(a: Date | null, b: Date | null): boolean {
  if (a === null || b === null) return a === b
  return daysBetween(a, b) === 0
}

/**
 * The period of a year: 1 January to 31 December, or to today for the current year, as calendar
 * days (midnight UTC).
 */
export function getRvoAnimalPeriod(year: number, today = new Date()): { from: Date; to: Date } {
  const from = new Date(Date.UTC(year, 0, 1))
  const endOfYear = new Date(Date.UTC(year, 11, 31))
  const to = startOfDay(today) < endOfYear ? startOfDay(today) : endOfYear
  return { from, to: to < from ? from : to }
}

// --- Mapping helpers -----------------------------------------------------------------------

function isSupportedSpecies(code: string | null | undefined): code is RvoAnimalSpeciesCode {
  return code != null && code in RVO_ANIMAL_SPECIES
}

/** Joins a land code and levensnummer to a life number without spaces. */
function joinLifeNumber(
  landcode: string | null | undefined,
  levensnummer: string | null | undefined,
): string | null {
  const number = levensnummer?.replace(/\s/g, "").toUpperCase()
  if (!number) return null
  const land = landcode?.replace(/\s/g, "").toUpperCase() ?? ""
  // Some I&R numbers already start with the land code
  return land && !number.startsWith(land) ? `${land}${number}` : number
}

/**
 * Normalises a life number as fdm-core does: a cattle life number through `parseCattleEartag`.
 *
 * @returns The life number, and whether fdm-core would refuse it.
 */
function normaliseLifeNumber(
  lifeNumber: string,
  speciesCode: RvoAnimalSpeciesCode,
): { l_id_eartag: string; invalid: boolean } {
  if (RVO_ANIMAL_SPECIES[speciesCode] !== "cattle") {
    return { l_id_eartag: lifeNumber, invalid: false }
  }
  const parsed = parseCattleEartag(lifeNumber)
  if (parsed.kind === "invalid") return { l_id_eartag: lifeNumber, invalid: true }
  return { l_id_eartag: parsed.eartag, invalid: false }
}

function toSex(code: string | null | undefined): "female" | "male" | null {
  if (code === "V") return "female"
  if (code === "M") return "male"
  return null
}

/** A coat colour code of the RVO reference list, as fdm-core stores it. */
export type AnimalCoatColor = (typeof animalCoatColorOptions)[number]["value"]

const COAT_COLOR_CODES: ReadonlySet<string> = new Set(animalCoatColorOptions.map((o) => o.value))

/**
 * The coat colour of an I&R code (`ZB` → `rvo_ZB`), if it is in the reference list of fdm-core.
 * A code that RVO added later is left out, as the database would not accept it.
 */
export function toCoatColor(code: string | null | undefined): AnimalCoatColor | null {
  const trimmed = code?.trim().toUpperCase()
  const value = trimmed ? `rvo_${trimmed}` : null
  return value && COAT_COLOR_CODES.has(value) ? (value as AnimalCoatColor) : null
}

/** Runs `fn` over the items, at most `concurrency` at a time, and keeps the order. */
async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = []
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await fn(items[index])
    }
  }
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, worker),
  )
  return results
}

// --- UBNs ----------------------------------------------------------------------------------

/**
 * Looks up the UBNs of a KvK number that are in use during the period, with the relatienummer of
 * the houder and the supported species kept there. Ended UBNs and species are skipped.
 */
async function findMeldingeenhedenForKvk(
  rvoClient: RvoClient,
  kvkNumber: string,
  from: Date,
  to: Date,
): Promise<Meldingeenheid[]> {
  const response = MeldingeenhedenResponseSchema.parse(
    await rvoClient.rdplgnMEUBNWaarvoorGemachtigd({
      selHouderIdAlternatief: kvkNumber,
      selHouderIdAlternatiefType: "KVK",
      selDierSoort: SPECIES_CODES,
      selPeildatum: formatIenrDate(from),
      selPeildatumHoog: formatIenrDate(to),
      outputFormat: "json",
    }),
  )

  const endedBefore = (value: string | null | undefined) => {
    const end = parseIenrDate(value)
    return end !== null && end < from
  }

  const result: Meldingeenheid[] = []
  for (const me of response.meldingeenheidgegevens) {
    if (!me.MEnummer || !me.relatienummerHouder || endedBefore(me.datumEindeME)) continue
    const species = [
      ...new Set(
        me.diersoortgegevens
          .filter((soort) => !endedBefore(soort.datumEinde))
          .map((soort) => soort.dierSoort)
          .filter(isSupportedSpecies),
      ),
    ]
    if (species.length === 0) continue
    result.push({ ubn: me.MEnummer, relatienummer: me.relatienummerHouder, species })
  }
  return result
}

/** Completes UBNs entered by the user: looks up a missing relatienummer, requests all species. */
async function completeEnteredUbns(
  rvoClient: RvoClient,
  ubns: RvoUbnInput[],
): Promise<Meldingeenheid[]> {
  const result: Meldingeenheid[] = []
  for (const input of ubns) {
    const ubn = input.ubn.trim()
    if (!ubn) continue
    let relatienummer = input.relatienummer?.trim()
    if (!relatienummer) {
      const response = HoudersResponseSchema.parse(
        await rvoClient.rdplnHoudersWaarvoorGemachtigd({
          selHouderIdAlternatief: ubn,
          selHouderIdAlternatiefType: "UBN",
          outputFormat: "json",
        }),
      )
      relatienummer = response.houdergegevens.find((h) => h.relatienummerHouder)
        ?.relatienummerHouder as string | undefined
    }
    if (!relatienummer) {
      throw new RvoUbnNotFoundError(ubn)
    }
    result.push({ ubn, relatienummer, species: [...SPECIES_CODES] })
  }
  return result
}

/**
 * Thrown when no houder is found for a UBN that the user entered: the user then has to enter the
 * relatienummer too.
 */
export class RvoUbnNotFoundError extends Error {
  constructor(readonly ubn: string) {
    super(`No houder found at I&R for UBN ${ubn}`)
    this.name = "RvoUbnNotFoundError"
  }
}

// --- Animal list ---------------------------------------------------------------------------

/** The codes of the warnings in a processing result. */
function warningCodes(resultaat: z.infer<typeof VerwerkingsresultaatSchema>): string[] {
  if (!resultaat) return []
  const codes: string[] = []
  if (resultaat.soortFoutIndicator === "W" && resultaat.foutcode) codes.push(resultaat.foutcode)
  for (const result of resultaat.overigeControleResultaten) {
    if (result.soortFoutIndicator === "W" && result.foutcode) codes.push(result.foutcode)
  }
  return codes
}

/**
 * Requests the animals on a UBN for one species and a period. When I&R cuts off the list
 * (`IRD-01545`), the period is split in two and both halves are requested, until no half is cut
 * off. Animals that appear in several halves are returned once.
 */
async function listAnimals(
  rvoClient: RvoClient,
  me: Meldingeenheid,
  speciesCode: RvoAnimalSpeciesCode,
  from: Date,
  to: Date,
  warnings: RvoAnimalWarning[],
): Promise<Dier[]> {
  const response = DierenResponseSchema.parse(
    await rvoClient.raadplegenDieren({
      selRelatienummerHouder: me.relatienummer,
      selMeldingeenheid: me.ubn,
      selDierSoort: speciesCode,
      selPeilDatum: formatIenrDate(from),
      selPeilDatumHoog: formatIenrDate(to),
      outputFormat: "json",
    }),
  )

  const codes = warningCodes(response.verwerkingsresultaat)
  for (const code of codes) {
    if (code !== IENR_LIST_TRUNCATED) {
      warnings.push({ code: "ienr_warning", ienrCode: code, ubn: me.ubn, speciesCode })
    }
  }
  if (!codes.includes(IENR_LIST_TRUNCATED)) return response.dieren

  const days = daysBetween(from, to)
  if (days < 1) {
    warnings.push({ code: "truncated", ubn: me.ubn, speciesCode })
    return response.dieren
  }
  const middle = addDays(from, Math.floor(days / 2))
  const first = await listAnimals(rvoClient, me, speciesCode, from, middle, warnings)
  const second = await listAnimals(rvoClient, me, speciesCode, addDays(middle, 1), to, warnings)
  const seen = new Set<string>()
  return [...first, ...second].filter((dier) => {
    const key = joinLifeNumber(dier.dierLandcode, dier.dierLevensnummer)
    if (!key) return true
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// --- Stays ---------------------------------------------------------------------------------

/**
 * Takes the stays on the farm's UBNs from the details, joins stays that follow each other on the
 * same day, and keeps those that overlap the period.
 */
function getFarmStays(
  details: DierDetails,
  farmUbns: Set<string>,
  from: Date,
  to: Date,
): RvoAnimalStay[] {
  const stays = details.dierDetailsVerblijfplaatsen
    .filter((stay) => stay.meldingeenheid && farmUbns.has(stay.meldingeenheid))
    .map((stay) => ({
      arrival: parseIenrDate(stay.aanvoerDatumME),
      departure: parseIenrDate(stay.afvoerDatumME),
    }))
    .filter((stay): stay is RvoAnimalStay => stay.arrival !== null)
    .sort((a, b) => a.arrival.getTime() - b.arrival.getTime())

  const joined: RvoAnimalStay[] = []
  for (const stay of stays) {
    const previous = joined.at(-1)
    if (previous && previous.departure !== null && sameDay(previous.departure, stay.arrival)) {
      previous.departure = stay.departure
    } else {
      joined.push({ ...stay })
    }
  }

  return joined.filter(
    (stay) => stay.arrival <= to && (stay.departure === null || stay.departure >= from),
  )
}

/** The stay of an animal as the list gives it: one stay on the requested UBN. */
function getListStay(dier: Dier): RvoAnimalStay[] {
  const arrival = parseIenrDate(dier.dierVerblijfplaats?.datumIngang)
  if (!arrival) return []
  return [{ arrival, departure: parseIenrDate(dier.dierVerblijfplaats?.datumEinde) }]
}

/** Whether a known animal has the same stay as the list gives, with its methods filled in. */
function isUnchanged(known: KnownRvoAnimal | undefined, dier: Dier): boolean {
  if (!known) return false
  const [stay] = getListStay(dier)
  if (!stay) return false
  if (!known.l_arriving_method || !sameDay(known.l_arriving_date, stay.arrival)) return false
  if (!sameDay(known.l_leaving_date, stay.departure)) return false
  return stay.departure === null || known.l_leaving_method !== null
}

// --- Fetch ---------------------------------------------------------------------------------

/**
 * Requests the cattle, sheep, goats and horses that were on a farm during a year from I&R.
 *
 * 1. Looks up the farm's UBNs by KvK number, or uses the UBNs that the caller passes.
 * 2. Requests the animal list per UBN and species; a list that I&R cuts off is split.
 * 3. Requests the details of each animal, a few at a time, except for known animals whose stay
 *    did not change.
 * 4. Takes the stays on the farm's UBNs from the details; stays on two UBNs of the farm that
 *    follow each other are one stay.
 *
 * The houder's name, address and relatienummer from the I&R responses are not kept or returned.
 *
 * @param rvoClient - An `RvoClient` that is logged in for the I&R services.
 * @param request - The year, and the KvK number or the UBNs to request.
 * @param options - Known animals, concurrency and the current date.
 * @returns The UBNs requested, the animals with their stays, and warnings for the review.
 * @throws `RvoVerwerkingsresultaatError` for a blocking I&R error, such as `IRD-00213` (no
 *   machtiging); see `isRvoPermissionDeniedError`. {@link RvoUbnNotFoundError} when no houder is
 *   found for an entered UBN.
 */
export async function fetchRvoAnimals(
  rvoClient: RvoClient,
  request: RvoAnimalRequest,
  options: FetchRvoAnimalsOptions = {},
): Promise<RvoAnimalsResult> {
  const { from, to } = getRvoAnimalPeriod(request.year, options.today)
  const warnings: RvoAnimalWarning[] = []
  const { signal } = options
  const report = (progress: RvoAnimalsProgress) => {
    try {
      options.onProgress?.(progress)
    } catch {
      // Progress is only shown; it never stops the fetch
    }
  }

  signal?.throwIfAborted()
  report({ step: "ubns", done: 0, total: 0 })
  const meldingeenheden =
    request.ubns && request.ubns.length > 0
      ? await completeEnteredUbns(rvoClient, request.ubns)
      : request.kvkNumber
        ? await findMeldingeenhedenForKvk(rvoClient, request.kvkNumber, from, to)
        : []
  const farmUbns = new Set(meldingeenheden.map((me) => me.ubn))
  report({ step: "ubns", done: 1, total: 1 })

  // The list per UBN and species; an animal on two UBNs of the farm is requested once
  const listed = new Map<
    string,
    { dier: Dier; me: Meldingeenheid; speciesCode: RvoAnimalSpeciesCode }
  >()
  const listTotal = meldingeenheden.reduce((sum, me) => sum + me.species.length, 0)
  let listsDone = 0
  report({ step: "lists", done: 0, total: listTotal })
  for (const me of meldingeenheden) {
    for (const speciesCode of me.species) {
      signal?.throwIfAborted()
      for (const dier of await listAnimals(rvoClient, me, speciesCode, from, to, warnings)) {
        const lifeNumber = joinLifeNumber(dier.dierLandcode, dier.dierLevensnummer)
        if (lifeNumber && !listed.has(lifeNumber)) listed.set(lifeNumber, { dier, me, speciesCode })
      }
      report({ step: "lists", done: ++listsDone, total: listTotal })
    }
  }

  const known = new Map(
    (options.knownAnimals ?? []).map((animal) => [
      animal.l_id_eartag.replace(/\s/g, "").toUpperCase(),
      animal,
    ]),
  )

  const detailsTotal = listed.size
  let detailsDone = 0
  report({ step: "details", done: 0, total: detailsTotal })
  const animals = await mapWithConcurrency(
    [...listed.entries()],
    options.concurrency ?? DEFAULT_DETAILS_CONCURRENCY,
    async (entry) => {
      signal?.throwIfAborted()
      const animal = await toAnimalRecord(entry)
      report({ step: "details", done: ++detailsDone, total: detailsTotal })
      return animal
    },
  )

  return {
    ubns: meldingeenheden.map((me) => ({ ubn: me.ubn, speciesCodes: me.species })),
    animals: animals.filter((animal): animal is RvoAnimalRecord => animal !== null),
    warnings,
  }

  /** The animal of a list entry, with its details unless it is known and its stay is the same. */
  async function toAnimalRecord([lifeNumber, { dier, me, speciesCode }]: [
    string,
    { dier: Dier; me: Meldingeenheid; speciesCode: RvoAnimalSpeciesCode },
  ]): Promise<RvoAnimalRecord | null> {
    const { l_id_eartag, invalid } = normaliseLifeNumber(lifeNumber, speciesCode)
    if (invalid) warnings.push({ code: "invalid_life_number", l_id_eartag, speciesCode })

    const l_sex = toSex(dier.dierGeslacht)
    const base = {
      l_id_eartag,
      l_id_worknumber: dier.dierWerknummer?.trim() || null,
      speciesCode,
      l_specie: RVO_ANIMAL_SPECIES[speciesCode],
      l_sex,
      l_birth_date: parseIenrDate(dier.geboorteDatum),
      l_coatcolor: toCoatColor(dier.dierHaarkleur),
      l_id_eartag_mother: joinLifeNumber(dier.moederLandcode, dier.moederLevensnummer),
    }
    const fromList: RvoAnimalRecord = {
      ...base,
      stays: getListStay(dier),
      importDate: null,
      endDate: null,
      endReasonCode: null,
      offspringBirthDates: [],
      detailsRequested: false,
    }

    if (isUnchanged(known.get(l_id_eartag), dier)) return fromList

    const withOffspring = speciesCode === "1" && l_sex === "female"
    let details: DierDetails
    try {
      details = DierDetailsResponseSchema.parse(
        await rvoClient.raadplegenDierDetails({
          selRelatienummerHouder: me.relatienummer,
          selDierLandcode: dier.dierLandcode ?? undefined,
          selDierLevensnummer: dier.dierLevensnummer ?? undefined,
          selDierSoort: speciesCode,
          indVerblijfplaatsen: "J",
          indNakomelingen: withOffspring ? "J" : "N",
          indVlaggen: "N",
          indBuitenlandseVerblijven: "N",
          indPaspoorten: "N",
          indMerken: "N",
          indRegistratiesEnInstanties: "N",
          outputFormat: "json",
        }),
      )
    } catch (error) {
      // A blocking I&R error on one animal (not a permission error) keeps the list data
      const foutcode = (error as { foutcode?: unknown })?.foutcode
      if (
        error instanceof Error &&
        error.name === "RvoVerwerkingsresultaatError" &&
        typeof foutcode === "string" &&
        foutcode !== "IRD-00213"
      ) {
        warnings.push({ code: "details_failed", ienrCode: foutcode, l_id_eartag, speciesCode })
        return fromList
      }
      throw error
    }

    const endReasonCode = details.dierDetails?.dierRedenEinde?.trim() || null
    if (endReasonCode && WITHDRAWN_REASONS.has(endReasonCode)) {
      warnings.push({ code: "withdrawn", ienrCode: endReasonCode, l_id_eartag, speciesCode })
      return null
    }

    const stays = getFarmStays(details, farmUbns, from, to)
    if (stays.length === 0) return null
    return {
      ...base,
      stays,
      importDate: parseIenrDate(details.dierDetails?.importDatum),
      endDate: parseIenrDate(details.dierDetails?.dierEinddatum),
      endReasonCode,
      offspringBirthDates: details.dierNakomelingen
        .map((nakomeling) => parseIenrDate(nakomeling.geboorteDatum))
        .filter((date): date is Date => date !== null),
      detailsRequested: true,
    }
  }
}

// --- Category ------------------------------------------------------------------------------

/** The age in whole years on a date, both calendar days (midnight UTC). */
function ageInYears(birthDate: Date, on: Date): number {
  let age = on.getUTCFullYear() - birthDate.getUTCFullYear()
  const beforeBirthday =
    on.getUTCMonth() < birthDate.getUTCMonth() ||
    (on.getUTCMonth() === birthDate.getUTCMonth() && on.getUTCDate() < birthDate.getUTCDate())
  if (beforeBirthday) age--
  return age
}

/**
 * Proposes an RVO Tabel 4 animal category for an animal from I&R, from its species, sex and age
 * on a reference date. Categories that I&R cannot tell apart (suckler cows, veal calves, beef
 * cattle, ponies) are left to the user.
 *
 * | Animal | Category |
 * | --- | --- |
 * | Cattle younger than 1 year | `rvo_101` |
 * | Female cattle of 1 year or older that has not calved | `rvo_102` |
 * | Female cattle that has calved | `rvo_100` |
 * | Male cattle of 1 year or older | `rvo_104` |
 * | Sheep | `rvo_550` |
 * | Female goat of 1 year or older, and male goats | `rvo_600` |
 * | Female goat younger than 1 year | `rvo_602` |
 * | Horse | `rvo_943` |
 *
 * A cow has calved when she has offspring born on or before the reference date, or when another
 * animal names her as mother (`mothers`). The calving date of I&R (`dierKalfdatum`) is not used: it
 * does not always hold the latest calving.
 *
 * @param animal - The animal.
 * @param referenceDate - The date to determine the age and calvings on.
 * @param mothers - Life numbers of animals that are the mother of another animal in the list.
 * @returns The category, or `null` when it cannot be suggested (unknown birth date or sex).
 */
export function suggestAnimalCategory(
  animal: Pick<
    RvoAnimalRecord,
    "l_specie" | "l_sex" | "l_birth_date" | "l_id_eartag" | "offspringBirthDates"
  >,
  referenceDate: Date,
  mothers: ReadonlySet<string> = new Set(),
): string | null {
  switch (animal.l_specie) {
    case "sheep":
      return "rvo_550"
    case "horse":
      return "rvo_943"
    case "goat": {
      if (animal.l_sex === "male") return "rvo_600"
      if (animal.l_sex !== "female" || !animal.l_birth_date) return null
      return ageInYears(animal.l_birth_date, referenceDate) >= 1 ? "rvo_600" : "rvo_602"
    }
    case "cattle": {
      if (!animal.l_birth_date) return null
      if (ageInYears(animal.l_birth_date, referenceDate) < 1) return "rvo_101"
      if (animal.l_sex === "male") return "rvo_104"
      if (animal.l_sex !== "female") return null
      const calved =
        mothers.has(animal.l_id_eartag) ||
        animal.offspringBirthDates.some((date) => date <= referenceDate)
      return calved ? "rvo_100" : "rvo_102"
    }
  }
}
