/**
 * Season plan: the agronomic rules behind planning the cultivations, catch crops, measures,
 * fertilizer applications and harvests of a farm for a year, based on the years before.
 *
 * There is no separate entity for a season plan. The plan of a year is the data recorded for that
 * year. This module proposes that data from the history of the farm and evaluates the catch crop
 * rules; the steps and progress of a planning wizard belong to the app that shows it. Permissions
 * are checked by the fdm-core functions that read the data.
 *
 * @module
 */
import {
  type FdmType,
  getCultivationsForFarm,
  getFertilizerApplicationsForFarm,
  getFields,
  getHarvestsForFarm,
  getMeasuresForFarm,
  type PrincipalId,
  startOfDayInFdmTimeZone,
} from "@nmi-agro/fdm-core"
import type { RegionKey } from "../norms/nl/2025/value/types"
import type { SeasonPlanCatchCropField, SeasonPlanData, SeasonPlanProposal } from "./types"
import { getRegion } from "../norms/nl/2025/value/stikstofgebruiksnorm"
import {
  calculateVanggewasWinterteeltKorting,
  sandyOrLoessRegions,
} from "../norms/nl/2025/value/vanggewas-winterteelt"
import { isNormsYear } from "../norms/years"
import { findHoofdteelt } from "../shared/hoofdteelt"
import { Semaphore } from "../shared/semaphore"
import {
  buildSeasonPlanProposal,
  getFieldStatus,
  getFollowCrops,
  isArable,
  SEASON_PLAN_HISTORY_YEARS,
} from "./rules"

/** Number of fields whose soil region is looked up at the same time. */
const REGION_CONCURRENCY = 4

/** Returns the timeframe from the start of `fromYear` to the end of `toYear` in Europe/Amsterdam. */
function yearsTimeframe(fromYear: number, toYear: number): { start: Date; end: Date } {
  return {
    start: startOfDayInFdmTimeZone(fromYear, 1, 1),
    end: new Date(startOfDayInFdmTimeZone(toYear + 1, 1, 1).getTime() - 1),
  }
}

/**
 * Collects the farm data that the season plan rules are evaluated on, for the years `fromYear` up
 * to and including `toYear`.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the request.
 * @param b_id_farm - The farm.
 * @param fromYear - The first year.
 * @param toYear - The last year.
 * @returns The fields, cultivations, fertilizer applications, harvests and measures.
 */
export async function getSeasonPlanData(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  fromYear: number,
  toYear: number,
): Promise<SeasonPlanData> {
  const timeframe = yearsTimeframe(fromYear, toYear)
  const [fields, cultivations, fertilizerApplications, harvests, measures] = await Promise.all([
    getFields(fdm, principal_id, b_id_farm, timeframe),
    getCultivationsForFarm(fdm, principal_id, b_id_farm, timeframe),
    getFertilizerApplicationsForFarm(fdm, principal_id, b_id_farm, timeframe),
    getHarvestsForFarm(fdm, principal_id, b_id_farm, timeframe),
    getMeasuresForFarm(fdm, principal_id, b_id_farm),
  ])
  return {
    fields: fields.map((field) => ({
      b_id: field.b_id,
      b_name: field.b_name,
      b_start: field.b_start,
      b_end: field.b_end,
      b_bufferstrip: field.b_bufferstrip ?? false,
    })),
    cultivations,
    fertilizerApplications,
    harvests,
    measures,
  }
}

/**
 * Returns the proposal of the season plan of a farm for a year: for each field its history, type
 * (permanent, sequence or new), source year, proposed main cultivation, crop sequence warnings,
 * fertilizer applications to copy and measures, and the fields that are no longer available.
 * Nothing is written.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the request.
 * @param b_id_farm - The farm.
 * @param year - The planned year.
 * @param sourceYears - Source years chosen by the user per field (`b_id`).
 * @returns The proposal.
 */
export async function getSeasonPlanProposal(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  year: number,
  sourceYears: Map<string, number> = new Map(),
): Promise<SeasonPlanProposal> {
  const data = await getSeasonPlanData(
    fdm,
    principal_id,
    b_id_farm,
    year - SEASON_PLAN_HISTORY_YEARS,
    year,
  )
  return buildSeasonPlanProposal(data, year, sourceYears)
}

/**
 * Returns the arable fields of a farm in a year with their main cultivation, the cultivations
 * recorded after it, and on sand and loess the expected reduction of the next year's nitrogen
 * usage norm for catch crops (article 28d Urm), calculated with
 * `calculateVanggewasWinterteeltKorting`.
 *
 * The reduction is only calculated when the next year has norms (`NORMS_YEARS`). When the soil
 * region of a field cannot be determined, the error is logged and the field is returned without a
 * region and reduction.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal making the request.
 * @param b_id_farm - The farm.
 * @param year - The planned year.
 * @returns The arable fields.
 */
export async function getSeasonPlanCatchCrops(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  year: number,
): Promise<SeasonPlanCatchCropField[]> {
  const timeframe = yearsTimeframe(year - 1, year + 1)
  const [fields, cultivationsByField] = await Promise.all([
    getFields(fdm, principal_id, b_id_farm, timeframe),
    getCultivationsForFarm(fdm, principal_id, b_id_farm, timeframe),
  ])
  const kortingYear = year + 1
  const kortingAvailable = isNormsYear(String(kortingYear))
  const semaphore = new Semaphore(REGION_CONCURRENCY)

  const results = await Promise.all(
    fields.map(async (field): Promise<SeasonPlanCatchCropField | null> => {
      const status = getFieldStatus(field, year)
      if (status !== "kept" && status !== "new") return null
      const cultivations = cultivationsByField.get(field.b_id) ?? []
      const main = findHoofdteelt(cultivations, year, true)
      if (!main || !isArable(main)) return null

      let region: RegionKey | null = null
      await semaphore.acquire()
      try {
        region = await getRegion(field.b_centroid)
      } catch (error) {
        console.error(`Soil region of field ${field.b_id} could not be determined:`, error)
      } finally {
        semaphore.release()
      }
      const sandOrLoess = region ? sandyOrLoessRegions.includes(region) : null

      let korting: number | null = null
      let kortingDescription: string | null = null
      if (region && sandOrLoess && kortingAvailable) {
        const descriptions: string[] = []
        korting = calculateVanggewasWinterteeltKorting(
          cultivations,
          region,
          kortingYear,
          descriptions,
        ).toNumber()
        kortingDescription = descriptions.join("; ") || null
      }

      return {
        b_id: field.b_id,
        b_name: field.b_name,
        main,
        followCrops: getFollowCrops(cultivations, main, year),
        region,
        sandOrLoess,
        korting,
        kortingDescription,
      }
    }),
  )
  return results.filter((result): result is SeasonPlanCatchCropField => result !== null)
}

export {
  getFieldStatus,
  getFollowCrops,
  getMainCultivationHistory,
  groupMeasures,
  isArable,
  isCatchCrop,
  isHarvestExpected,
  isUnfertilized,
  SEASON_PLAN_HISTORY_YEARS,
} from "./rules"
export type * from "./types"
