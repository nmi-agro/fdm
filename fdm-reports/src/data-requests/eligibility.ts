import type { FdmType } from "@nmi-agro/fdm-core"
import {
  getCultivationsForFarm,
  getFarm,
  getFieldsForFarms,
  getHerdsForFarmInPeriod,
} from "@nmi-agro/fdm-core"
import booleanIntersects from "@turf/boolean-intersects"
import type { DataRequest, DataRequestEligibility } from "./types"
import { getCalendarYearTimeframe } from "../fertilizer-plan/data"

/** A KvK number without spaces and dots, so "1234 5678" and "12345678" match. */
function normalizeBusinessId(value: string): string {
  return value.replace(/[\s.]/g, "")
}

/**
 * Checks whether a farm fits the target group of a data request: per criterion that is set, and
 * whether it meets all of them. A request without criteria fits every farm.
 *
 * The check reads the farm's own data on the server: its fields, cultivations and herds in the
 * requested years and its KvK number. Nothing of it is stored or shown to the organization.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - A user who may read the farm, usually its owner.
 * @param b_id_farm - The farm.
 * @param request - The data request as it is now.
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
  > & { b_request_businessids: string[] | null },
): Promise<DataRequestEligibility> {
  const result: DataRequestEligibility = { fits: true }
  const timeframes = request.b_request_years.map(getCalendarYearTimeframe)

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
}
