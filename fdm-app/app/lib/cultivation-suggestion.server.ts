import { getCultivationSuggestionResultsForFarm } from "@nmi-agro/fdm-calculator"
import {
  addCultivation,
  checkPermission,
  getCultivationsForFarm,
  getFields,
  updateCultivation,
} from "@nmi-agro/fdm-core"
import { data } from "react-router"
import { getNmiApiKey } from "~/integrations/nmi.server"
import { captureEvent } from "~/lib/analytics.server"
import { getTimeframe, getTimeframeForYears } from "~/lib/calendar"
import {
  findCultivationToContinue,
  getMainCultivationYear,
  getYearsAfterLastCultivation,
  getYearsToFill,
  yearInNetherlands,
} from "~/lib/cultivation-years"
import { fdm } from "~/lib/fdm.server"
import { getMainCultivation } from "~/lib/hoofdteelt.server"

export {
  type CultivationSuggestion,
  type CultivationSuggestionResult,
  getCultivationSuggestion,
  getCultivationSuggestionResult,
  getCultivationSuggestionResultsForFarm,
} from "@nmi-agro/fdm-calculator"

/** Maximum number of simultaneous NMI API requests for the cultivation suggestions of a farm. */
export const CULTIVATION_SUGGESTION_CONCURRENCY = 4

/** Splits an array into consecutive chunks of at most `size` items each. */
function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

/** Outcome of {@link acceptCultivationSuggestions}. */
export interface AcceptedCultivationSuggestions {
  acceptedCount: number
  failedCount: number
  /** The fields that got their suggestion as main cultivation. */
  acceptedBIds: string[]
}

/**
 * Adds the BRP-based cultivation suggestion as the main cultivation of each selected field of a
 * farm that has no main cultivation in the year. Fields that got a main cultivation in the meantime,
 * or have no suggestion, are left alone. When the field grew the same crop without a default end
 * date (such as grassland) until the year before or earlier in the year, that cultivation runs on
 * without an end date instead (see {@link findCultivationToContinue}), so a grassland of several
 * years stays one cultivation.
 *
 * @param principal_id - The user who accepts the suggestions; needs write access to the farm.
 * @param b_id_farm - The farm of the fields.
 * @param year - The calendar year of the suggestions.
 * @param b_ids - The selected fields.
 * @param source - Where the suggestions were accepted, for analytics.
 * @returns How many suggestions were added and how many failed.
 * @throws A 403 response when the user may not write to the farm.
 */
export async function acceptCultivationSuggestions(
  principal_id: string,
  b_id_farm: string,
  year: string,
  b_ids: string[],
  source: string,
): Promise<AcceptedCultivationSuggestions> {
  const farmWritePermission = await checkPermission(
    fdm,
    "farm",
    "write",
    b_id_farm,
    principal_id,
    "acceptCultivationSuggestions",
    false,
  )
  if (!farmWritePermission) {
    throw data("U heeft geen schrijfrechten op dit bedrijf.", { status: 403 })
  }

  const timeframe = getTimeframe({ calendar: year })
  const [fields, cultivationsByField] = await Promise.all([
    getFields(fdm, principal_id, b_id_farm, timeframe),
    // Also the year before, for a cultivation that the suggestion continues
    getCultivationsForFarm(
      fdm,
      principal_id,
      b_id_farm,
      getTimeframeForYears(Number(year) - 1, Number(year)),
    ),
  ])

  const fieldsMissingCultivation = fields
    .filter((field) => b_ids.includes(field.b_id))
    .filter((field) => !getMainCultivation(cultivationsByField.get(field.b_id) ?? [], year))

  // The suggestions of all selected fields, with one database read for the farm and a limited
  // number of NMI API requests at the same time
  const suggestions = await getCultivationSuggestionResultsForFarm(
    fdm,
    principal_id,
    b_id_farm,
    fieldsMissingCultivation.map((field) => field.b_id),
    year,
    getNmiApiKey(),
    { concurrency: CULTIVATION_SUGGESTION_CONCURRENCY },
  )
  const suggestedFields = fieldsMissingCultivation.flatMap((field) => {
    const result = suggestions.get(field.b_id)
    return result?.status === "suggested" ? [{ b_id: field.b_id, ...result.suggestion }] : []
  })

  let failedCount = 0
  const acceptedBIds: string[] = []
  for (const fieldsChunk of chunk(suggestedFields, CULTIVATION_SUGGESTION_CONCURRENCY)) {
    const results = await Promise.allSettled(
      fieldsChunk.map(async (suggestion) => {
        const continued = findCultivationToContinue(
          cultivationsByField.get(suggestion.b_id) ?? [],
          suggestion.b_lu_catalogue,
          year,
        )
        if (continued) {
          // The crop runs on: without an end date, as the suggestion of such a crop has none
          await updateCultivation(fdm, principal_id, continued.b_lu, undefined, undefined, null)
        } else {
          await addCultivation(
            fdm,
            principal_id,
            suggestion.b_lu_catalogue,
            suggestion.b_id,
            suggestion.b_lu_start,
            suggestion.b_lu_end,
          )
        }

        captureEvent(principal_id, "cultivation_added", {
          b_id_farm,
          b_id: suggestion.b_id,
          b_lu_catalogue: suggestion.b_lu_catalogue,
          calendar: year,
          source,
          continued: continued !== undefined,
        })
      }),
    )

    results.forEach((res, index) => {
      if (res.status === "fulfilled") {
        acceptedBIds.push(fieldsChunk[index].b_id)
      } else {
        failedCount++
      }
    })
  }

  return { acceptedCount: acceptedBIds.length, failedCount, acceptedBIds }
}

/** Dutch toast message for the outcome of {@link acceptCultivationSuggestions}. */
export function acceptedCultivationSuggestionsMessage({
  acceptedCount,
  failedCount,
}: AcceptedCultivationSuggestions): string {
  if (failedCount > 0) {
    if (acceptedCount > 0) {
      return `${acceptedCount} ${acceptedCount === 1 ? "hoofdteelt" : "hoofdteelten"} toegevoegd, ${failedCount} ${failedCount === 1 ? "perceel" : "percelen"} mislukt.`
    }
    return `Het toevoegen van BRP-hoofdteelten is mislukt voor ${failedCount} ${failedCount === 1 ? "perceel" : "percelen"}.`
  }
  if (acceptedCount > 0) {
    return `${acceptedCount} ${acceptedCount === 1 ? "hoofdteelt" : "hoofdteelten"} succesvol toegevoegd! 🎉`
  }
  return "Geen BRP-voorstellen beschikbaar om toe te voegen."
}

/** A year in which fields of the farm have no main cultivation. */
export interface YearWithoutCultivations {
  year: string
  fields: { b_id: string; b_name: string }[]
}

/**
 * The years after the farm's last cultivation (see {@link getYearsAfterLastCultivation}) in which
 * fields of the farm have no main cultivation, with those fields. This is the case for a farm
 * imported from NMI Portal for the years after its data ends.
 *
 * Cultivations added for those years move the last cultivation forward, so a caller that lets the
 * user fill them in passes the first year it found as `firstYear`: then the years stay the same and
 * only the fields that got a main cultivation drop out.
 *
 * @param principal_id - The user; needs read access to the farm.
 * @param b_id_farm - The farm.
 * @param calendar - The calendar year the user works in.
 * @param firstYear - Optional. The first year to look at, instead of the year after the last
 *   cultivation.
 * @param maxYears - Optional. With `firstYear`, the most years to look at, counted back from the
 *   calendar year (see {@link getYearsToFill}).
 */
export async function getYearsWithoutCultivations(
  principal_id: string,
  b_id_farm: string,
  calendar: number,
  firstYear?: number,
  maxYears?: number,
): Promise<YearWithoutCultivations[]> {
  const cultivationsByField = await getCultivationsForFarm(fdm, principal_id, b_id_farm)
  const starts = [...cultivationsByField.values()]
    .flat()
    .flatMap((cultivation) => (cultivation.b_lu_start ? [new Date(cultivation.b_lu_start)] : []))
  const years =
    firstYear === undefined
      ? getYearsAfterLastCultivation(starts, calendar)
      : getYearsToFill(firstYear, calendar, maxYears)

  const fieldsPerYear = await Promise.all(
    years.map((year) =>
      getFields(fdm, principal_id, b_id_farm, getTimeframe({ calendar: String(year) })),
    ),
  )
  return years.flatMap((year, index) => {
    const fields = fieldsPerYear[index]
      .filter(
        (field) => !getMainCultivation(cultivationsByField.get(field.b_id) ?? [], String(year)),
      )
      .map((field) => ({ b_id: field.b_id, b_name: field.b_name }))
    return fields.length > 0 ? [{ year: String(year), fields }] : []
  })
}

/** Outcome of {@link assignMissingMainCultivations}. */
export interface AssignedMainCultivations {
  /** The fields that got a main cultivation, per calendar year; years without any are left out. */
  assigned: Record<string, string[]>
  /** The number of years that had fields without a main cultivation. */
  years: number
  /** The fields still without a main cultivation afterwards, summed over the years. */
  missing: number
  /** The suggestions that could not be added. */
  failed: number
}

/**
 * Gives every field of a farm without a main cultivation its BRP-based suggestion as main
 * cultivation, as the Teeltassistent does, in every year from the farm's first year up to the
 * calendar year. The first year is the earliest start of a field or cultivation of the farm. Used
 * after an import from NMI Portal, whose fields can lack crops in some years.
 *
 * The years go in order, so a cultivation that lasts several years fills the years after it. A
 * field without a suggestion keeps no main cultivation.
 *
 * @param principal_id - The user; needs write access to the farm.
 * @param b_id_farm - The farm.
 * @param calendar - The last year to fill in.
 * @param source - Where the cultivations come from, for analytics.
 * @param onProgress - Optional. Called after each year with the years done and their total.
 */
export async function assignMissingMainCultivations(
  principal_id: string,
  b_id_farm: string,
  calendar: number,
  source: string,
  onProgress?: (completed: number, total: number) => void,
): Promise<AssignedMainCultivations> {
  const [fields, cultivationsByField] = await Promise.all([
    getFields(fdm, principal_id, b_id_farm),
    getCultivationsForFarm(fdm, principal_id, b_id_farm),
  ])
  // A crop sown in the autumn counts for the next year, in which it can be the main cultivation
  const startYears = [
    ...fields.flatMap((field) => (field.b_start ? [yearInNetherlands(field.b_start)] : [])),
    ...[...cultivationsByField.values()]
      .flat()
      .flatMap((cultivation) =>
        cultivation.b_lu_start ? [getMainCultivationYear(cultivation.b_lu_start)] : [],
      ),
  ]
  if (startYears.length === 0) {
    return { assigned: {}, years: 0, missing: 0, failed: 0 }
  }
  const firstYear = Math.min(...startYears)

  const years = await getYearsWithoutCultivations(
    principal_id,
    b_id_farm,
    calendar,
    firstYear,
    Number.POSITIVE_INFINITY,
  )
  const assigned: Record<string, string[]> = {}
  let failed = 0
  for (const [index, { year, fields: fieldsOfYear }] of years.entries()) {
    const result = await acceptCultivationSuggestions(
      principal_id,
      b_id_farm,
      year,
      fieldsOfYear.map((field) => field.b_id),
      source,
    )
    if (result.acceptedBIds.length > 0) assigned[year] = result.acceptedBIds
    failed += result.failedCount
    onProgress?.(index + 1, years.length)
  }

  const remaining =
    years.length === 0
      ? []
      : await getYearsWithoutCultivations(
          principal_id,
          b_id_farm,
          calendar,
          firstYear,
          Number.POSITIVE_INFINITY,
        )
  return {
    assigned,
    years: years.length,
    missing: remaining.reduce((sum, year) => sum + year.fields.length, 0),
    failed,
  }
}
