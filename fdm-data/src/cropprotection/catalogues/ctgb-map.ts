import type { CtgbAuthorisation, CtgbLabel, CtgbUse, CtgbUserType } from "./ctgb-api.types"

/** How long a product stays in the catalogue after the last day it could be used */
const MONTHS_KEPT_AFTER_LAST_USE = 18

/** Ctgb id of the location "Onbedekt", the open field */
const OPEN_FIELD_LOCATION = 2

/** Dates from this year on are placeholders for "no end date", e.g. 7777-07-06 */
const FIRST_PLACEHOLDER_YEAR = 7000

const dutchDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Amsterdam",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** Why a product is not in the catalogue. */
export type CtgbExclusionReason = "non-professional" | "no open-field use" | "expired"

/**
 * Converts a Ctgb timestamp to the calendar date in the Netherlands.
 *
 * Ctgb gives midnight in the Netherlands as a UTC time, so 2028-10-30T23:00Z is 31 October 2028.
 *
 * @param timestamp - Timestamp from the Ctgb API
 * @returns Date as `YYYY-MM-DD`; `null` when there is none, or when it is a placeholder for no end
 * @throws RangeError when the text is not a date: a wrong date must not turn into "no end date"
 */
export function toDutchDate(timestamp: string | undefined): string | null {
  if (!timestamp || Number(timestamp.slice(0, 4)) >= FIRST_PLACEHOLDER_YEAR) return null
  return dutchDate.format(new Date(timestamp))
}

/**
 * Gives the labels of a product for professional users.
 *
 * @param product - Product from the Ctgb API
 * @param period - `actual` for the current labels, `previous` for the earlier ones
 */
export function getProfessionalLabels(
  product: CtgbAuthorisation,
  period: "actual" | "previous",
): CtgbLabel[] {
  return (product.authorisation[period] ?? [])
    .filter(({ userType }) => isProfessional(userType))
    .flatMap(({ wCodings }) => wCodings ?? [])
}

/**
 * Gives the last day on which stocks may be used after the authorisation ended.
 *
 * Earlier labels have such a date too, while the product is still authorised. It then says nothing
 * about the product, so it only counts without a current label and after the expiry date.
 *
 * @param product - Product from the Ctgb API
 * @returns Date as `YYYY-MM-DD`, or `null` when there is no such period
 */
export function getUseUpEnd(product: CtgbAuthorisation): string | null {
  const expiry = toDutchDate(product.authorisation.expirationDate)
  if (!expiry || getProfessionalLabels(product, "actual").length) return null

  const lastDay = getProfessionalLabels(product, "previous")
    .map(({ graceUsageDate }) => toDutchDate(graceUsageDate))
    .filter((date) => date !== null)
    .sort()
    .at(-1)
  return lastDay && lastDay > expiry ? lastDay : null
}

/**
 * Gives the uses of a product that belong in the catalogue: for professional users, in the open
 * field.
 *
 * @param product - Product from the Ctgb API
 */
export function selectUses(product: CtgbAuthorisation): CtgbUse[] {
  return (product.uses ?? []).filter(
    ({ userType, targetLocations }) =>
      isProfessional(userType) && targetLocations?.some(({ id }) => id === OPEN_FIELD_LOCATION),
  )
}

/**
 * Checks whether a product belongs in the catalogue.
 *
 * A product stays in the catalogue until 18 months after the last day it could be used, so that
 * earlier applications can still be recorded.
 *
 * @param product - Product from the Ctgb API
 * @param date - Day the data was downloaded, as `YYYY-MM-DD`
 * @returns Why the product is left out, or `null` when it belongs in the catalogue
 */
export function getExclusionReason(
  product: CtgbAuthorisation,
  date: string,
): CtgbExclusionReason | null {
  if (!isProfessional(product.userType)) return "non-professional"
  if (!selectUses(product).length) return "no open-field use"

  const expiry = toDutchDate(product.authorisation.expirationDate)
  const lastDay = expiry && (getUseUpEnd(product) ?? expiry)
  if (lastDay && lastDay < subtractMonths(date, MONTHS_KEPT_AFTER_LAST_USE)) return "expired"
  return null
}

/** The user type "Both" includes professional users. */
function isProfessional(userType: CtgbUserType | undefined): boolean {
  return userType?.type !== "NonProfessional"
}

/** Goes back a number of months, to the last day of the month when the day does not exist. */
function subtractMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number)
  const lastDayOfMonth = new Date(Date.UTC(year, month - months, 0)).getUTCDate()
  return new Date(Date.UTC(year, month - 1 - months, Math.min(day, lastDayOfMonth)))
    .toISOString()
    .slice(0, 10)
}
