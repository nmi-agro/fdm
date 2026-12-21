import { type FdmType, getDataRequestForFarm, getMatchingFieldIds } from "@nmi-agro/fdm-core"

/** The fields a report for a data request of only the matching fields holds. */
export interface ReportScopeInput {
  /** The data request the report is made for. */
  b_id_request: string
  /** IDs of the fields that match the target group of the request, sorted. */
  b_ids: string[]
}

/**
 * Reads which fields a report for a data request of only the matching fields holds. Part of the
 * input of a report, so the report is outdated when another field starts to match.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal requesting the report. Needs read access to the farm.
 * @param b_id_farm - The farm.
 * @param b_id_request - The data request.
 * @param year - Calendar year of the report.
 * @returns The request and the IDs of the matching fields, sorted.
 * @throws When the request asks for a report of the whole farm.
 */
export async function collectScope(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
  b_id_request: string,
  year: number,
): Promise<ReportScopeInput> {
  const { request } = await getDataRequestForFarm(fdm, principal_id, b_id_request, b_id_farm)
  if (!request.b_request_matching_fields_only) {
    throw new Error("The data request asks for a report of the whole farm")
  }
  const b_ids = await getMatchingFieldIds(fdm, principal_id, b_id_farm, request, year)
  return { b_id_request, b_ids: b_ids.sort() }
}
