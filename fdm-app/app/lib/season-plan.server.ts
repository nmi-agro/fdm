import type { Params } from "react-router"
import { isNormsYear, isProvisionalNormsYear, NORMS_YEARS } from "@nmi-agro/fdm-calculator"
import {
  addFertilizerApplication,
  type CultivationCatalogue,
  type FdmType,
  type FertilizerApplication,
  type Field,
  getCultivationsFromCatalogue,
  getFertilizerApplications,
  type PrincipalId,
  shiftDateToYear,
  startOfDayInFdmTimeZone,
} from "@nmi-agro/fdm-core"
import { getLastCultivationAvailabilityYear } from "@nmi-agro/fdm-data"
import {
  calculateFarmNorms,
  collectFarmNormsContext,
  type FarmNormsResult,
} from "~/integrations/farm-norms.server"
import { getCalendar, getTimeframeForYears } from "~/lib/calendar"
import { reportError } from "~/lib/error"
import { parseDateInput } from "~/lib/farm-groups"

/** Key of a fertilizer application for the duplicate check when copying. */
function getApplicationKey(
  application: Pick<FertilizerApplication, "p_id" | "p_app_amount_display" | "p_app_method">,
  p_app_date: Date,
): string {
  return `${application.p_id}|${p_app_date.getTime()}|${application.p_app_amount_display}|${application.p_app_method}`
}

/**
 * Copies fertilizer applications of an earlier year to a field in the planned year, with their
 * dates moved to that year. An application is skipped when the field already has one with the
 * same fertilizer, date, amount and method, so copying twice adds nothing; split applications
 * (the same fertilizer twice on one day) are each copied once. All applications of the field are
 * added in one transaction.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The ID of the principal.
 * @param b_id - The field that receives the applications.
 * @param applications - The applications to copy.
 * @param year - The planned year.
 * @returns The number of applications added.
 */
export async function copyFertilizerApplicationsToYear(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id: string,
  applications: FertilizerApplication[],
  year: number,
): Promise<number> {
  return fdm.transaction(async (tx) => {
    const existing = await getFertilizerApplications(
      tx,
      principal_id,
      b_id,
      getTimeframeForYears(year, year),
    )
    const existingCounts = new Map<string, number>()
    for (const application of existing) {
      const key = getApplicationKey(application, application.p_app_date)
      existingCounts.set(key, (existingCounts.get(key) ?? 0) + 1)
    }

    let added = 0
    for (const application of applications) {
      if (application.p_app_amount_display === null) continue
      const p_app_date = shiftDateToYear(application.p_app_date, year)
      const key = getApplicationKey(application, p_app_date)
      const count = existingCounts.get(key) ?? 0
      if (count > 0) {
        existingCounts.set(key, count - 1)
        continue
      }
      await addFertilizerApplication(
        tx,
        principal_id,
        b_id,
        application.p_id,
        application.p_app_amount_display,
        application.p_app_method,
        p_app_date,
      )
      added++
    }
    return added
  })
}

/**
 * Parses a calendar date posted by a form (`YYYY-MM-DD`) as the start of that day in
 * Europe/Amsterdam, the time cultivation dates are stored at. Validation is that of
 * `parseDateInput`, which returns midnight UTC instead.
 *
 * @param value - The form value.
 * @returns The date, or `null` when the value is missing or not a calendar date.
 */
export function parseFormDate(value: FormDataEntryValue | null): Date | null {
  const date = parseDateInput(value)
  if (!date) return null
  return startOfDayInFdmTimeZone(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

/**
 * Returns the year planned in the wizard: the calendar in the URL, when it is a year with norms.
 * The layout of the wizard also checks that the farm can plan it.
 *
 * @param params - The route params.
 * @returns The year, or `null` when the calendar is not a year with norms.
 */
export function getPlanYear(params: Params): number | null {
  const calendar = getCalendar(params)
  return isNormsYear(calendar) ? Number(calendar) : null
}

/**
 * Returns the cultivations of the catalogues enabled for the farm that can be chosen in a year.
 *
 * The catalogue lists per cultivation the years in which its code is available (`b_lu_ya`). For a
 * year after the last availability year of the catalogue, such as a year planned ahead, that last
 * year is used, as on the other cultivation pages; otherwise only the few cultivations without
 * availability years would be offered. fdm-core checks the availability of a new cultivation in
 * the same way.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The ID of the principal.
 * @param b_id_farm - The ID of the farm.
 * @param year - The year that is planned.
 * @returns The cultivations that can be chosen.
 */
export async function getCultivationCatalogueForPlanYear(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  year: number,
): Promise<CultivationCatalogue[]> {
  const availabilityYear = Math.min(await getLastCultivationAvailabilityYear(), year)
  const catalogue = await getCultivationsFromCatalogue(
    fdm,
    principal_id,
    b_id_farm,
    availabilityYear,
  )
  return catalogue.filter(
    (entry) => entry.b_lu_ya === null || entry.b_lu_ya.includes(availabilityYear),
  )
}

/**
 * Returns the year whose norms are used for a year with provisional norms, such as `"2026"` for
 * 2027, or `null` when the year has its own norms.
 *
 * @param calendar - The planned year.
 */
export function getProvisionalNormsBase(calendar: string): string | null {
  if (!isProvisionalNormsYear(calendar)) return null
  return NORMS_YEARS.filter((year) => !isProvisionalNormsYear(year)).at(-1) ?? null
}

/** The farm norms and fillings shown in the wizard, with the messages per field. */
export type SeasonPlanNorms = Omit<FarmNormsResult, "fieldNorms">

/**
 * Calculates the norms and fillings of the farm in the planned year with the recorded fertilizer
 * applications, as on the Gebruiksruimte page. Errors are reported, and `null` is returned.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The ID of the principal.
 * @param b_id_farm - The ID of the farm.
 * @param calendar - The planned year.
 * @param fields - The fields of the farm in the planned year.
 * @returns The norms and fillings, or `null` when they could not be calculated.
 */
export async function getSeasonPlanNorms(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  calendar: string,
  fields: Pick<Field, "b_id" | "b_name" | "b_area">[],
): Promise<SeasonPlanNorms | null> {
  if (!isNormsYear(calendar)) return null
  try {
    const context = await collectFarmNormsContext({
      fdm,
      principal_id,
      b_id_farm,
      calendar,
      fields,
    })
    const { fieldNorms: _fieldNorms, ...result } = await calculateFarmNorms(fdm, context)
    return result
  } catch (error) {
    reportError(
      error,
      { page: "farm/{b_id_farm}/{calendar}/plan-next", scope: "loader" },
      { b_id_farm, calendar },
    )
    return null
  }
}
