import booleanIntersects from "@turf/boolean-intersects"
import type { DataRequest, DataRequestEligibility } from "./data-request.types"
import type { FdmType } from "./fdm.types"
import { checkPermission } from "./authorization"
import { getCultivationsForFarm } from "./cultivation"
import { startOfDayInFdmTimeZone } from "./date"
import { handleError } from "./error"
import { getFarm } from "./farm"
import { getFieldsForFarms } from "./field"
import { getHerdsForFarmInPeriod } from "./herd"

/** The calendar year in Europe/Amsterdam, from 1 January 00:00 to 31 December 23:59:59.999. */
function yearTimeframe(year: number): { start: Date; end: Date } {
  return {
    start: startOfDayInFdmTimeZone(year, 1, 1),
    end: new Date(startOfDayInFdmTimeZone(year + 1, 1, 1).getTime() - 1),
  }
}

/**
 * A KvK number without spaces and dots, so "1234 5678" and "12345678" match. Internal: used for
 * the farm's own number and for the KvK list of a data request.
 */
export function normalizeBusinessId(value: string): string {
  return value.replace(/[\s.]/g, "")
}

/**
 * Checks whether a farm fits the target group of a data request: per criterion that is set, and
 * whether it meets all of them. A request without criteria fits every farm.
 *
 * The check reads the farm's own data: its fields, cultivations and herds in the requested years
 * and its KvK number. Nothing of it is stored or shown to the organization.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - A user who may read the farm, usually its owner.
 * @param b_id_farm - The farm.
 * @param request - The requested years and the criteria of the target group.
 * @returns Per criterion whether the farm fits, and for a region how many of its fields lie in it.
 */
export async function checkEligibility(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
  request: Pick<
    DataRequest,
    | "b_request_years"
    | "b_request_region"
    | "b_request_cultivations"
    | "b_request_croprotations"
    | "b_request_species"
    | "b_request_businessids"
  >,
): Promise<DataRequestEligibility> {
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "checkEligibility")
    const result: DataRequestEligibility = { fits: true }
    const timeframes = request.b_request_years.map(yearTimeframe)

    if (request.b_request_region) {
      const region = request.b_request_region
      const fields = new Map<string, boolean>()
      for (const timeframe of timeframes) {
        const fieldsOfFarm =
          (await getFieldsForFarms(fdm, principal_id, [b_id_farm], timeframe)).get(b_id_farm) ?? []
        for (const field of fieldsOfFarm) {
          if (fields.get(field.b_id)) continue
          fields.set(
            field.b_id,
            field.b_geometry ? booleanIntersects(field.b_geometry, region) : false,
          )
        }
      }
      const matchingFields = [...fields.values()].filter(Boolean).length
      result.region = { fits: matchingFields > 0, matchingFields, totalFields: fields.size }
    }

    if (request.b_request_cultivations || request.b_request_croprotations) {
      const catalogues = new Set<string>()
      const croprotations = new Set<string>()
      for (const timeframe of timeframes) {
        const cultivations = await getCultivationsForFarm(fdm, principal_id, b_id_farm, timeframe)
        for (const ofField of cultivations.values()) {
          for (const cultivation of ofField) {
            catalogues.add(cultivation.b_lu_catalogue)
            if (cultivation.b_lu_croprotation) croprotations.add(cultivation.b_lu_croprotation)
          }
        }
      }
      if (request.b_request_cultivations) {
        result.cultivations = {
          fits: request.b_request_cultivations.some((code) => catalogues.has(code)),
        }
      }
      if (request.b_request_croprotations) {
        result.croprotations = {
          fits: request.b_request_croprotations.some((group) => croprotations.has(group)),
        }
      }
    }

    if (request.b_request_species) {
      const species = new Set<string>()
      for (const timeframe of timeframes) {
        for (const herd of await getHerdsForFarmInPeriod(fdm, principal_id, b_id_farm, timeframe)) {
          if (herd.l_specie) species.add(herd.l_specie)
        }
      }
      result.species = { fits: request.b_request_species.some((specie) => species.has(specie)) }
    }

    if (request.b_request_businessids) {
      const farm = await getFarm(fdm, principal_id, b_id_farm)
      const own = farm.b_businessid_farm ? normalizeBusinessId(farm.b_businessid_farm) : null
      result.businessids = {
        fits:
          own !== null &&
          request.b_request_businessids.some((value) => normalizeBusinessId(value) === own),
      }
    }

    result.fits = [
      result.region,
      result.cultivations,
      result.croprotations,
      result.species,
      result.businessids,
    ].every((criterion) => criterion === undefined || criterion.fits)
    return result
  } catch (err) {
    throw handleError(err, "Exception for checkEligibility", { principal_id, b_id_farm })
  }
}

/**
 * Lists the fields of a farm in a year that meet the field-level criteria of a data request: for
 * each of these criteria that is set, the field intersects the region, grows one of the
 * cultivations, or grows one of the crop groups in that year. A report of only the matching fields
 * (`b_request_matching_fields_only`) holds these fields. Without field-level criteria, every field
 * of the farm in that year matches.
 *
 * @param fdm - The FDM instance providing the connection to the database.
 * @param principal_id - A user who may read the farm.
 * @param b_id_farm - The farm.
 * @param request - The region and crop criteria of the request.
 * @param year - The calendar year of the report.
 * @returns The IDs (`b_id`) of the matching fields.
 */
export async function getMatchingFieldIds(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
  request: Pick<
    DataRequest,
    "b_request_region" | "b_request_cultivations" | "b_request_croprotations"
  >,
  year: number,
): Promise<string[]> {
  try {
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "getMatchingFieldIds")
    const timeframe = yearTimeframe(year)
    const fields =
      (await getFieldsForFarms(fdm, principal_id, [b_id_farm], timeframe)).get(b_id_farm) ?? []
    const { b_request_region: region, b_request_cultivations, b_request_croprotations } = request
    const cultivations =
      b_request_cultivations || b_request_croprotations
        ? await getCultivationsForFarm(fdm, principal_id, b_id_farm, timeframe)
        : null

    return fields
      .filter((field) => {
        if (region && !(field.b_geometry && booleanIntersects(field.b_geometry, region))) {
          return false
        }
        const ofField = cultivations?.get(field.b_id) ?? []
        if (
          b_request_cultivations &&
          !ofField.some((cultivation) =>
            b_request_cultivations.includes(cultivation.b_lu_catalogue),
          )
        ) {
          return false
        }
        if (
          b_request_croprotations &&
          !ofField.some(
            (cultivation) =>
              cultivation.b_lu_croprotation !== null &&
              cultivation.b_lu_croprotation !== undefined &&
              b_request_croprotations.includes(cultivation.b_lu_croprotation),
          )
        ) {
          return false
        }
        return true
      })
      .map((field) => field.b_id)
  } catch (err) {
    throw handleError(err, "Exception for getMatchingFieldIds", { principal_id, b_id_farm, year })
  }
}
