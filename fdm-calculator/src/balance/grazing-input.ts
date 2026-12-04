import type { FdmType, PrincipalId, Timeframe } from "@nmi-agro/fdm-core"
import { subYears } from "date-fns"
import { PHOSPHATE_HISTORY_YEARS } from "./phosphate/long-term"
import { collectGrazingInputForFarm, type FarmGrazingInput } from "./shared/grazing/input"

/**
 * Collects the grazing input once for the nitrogen, phosphate and organic matter balances of a farm
 * or one of its fields. Pass it as `options.grazing` to their input collections when one request
 * calculates more than one of these balances, so that the grazings, herds, animals and cuts are read
 * once instead of once per balance. It covers the timeframe and the earlier years of the long-term
 * phosphate balance; each balance selects the part of its own timeframe.
 *
 * @param fdm - The FDM instance or transaction.
 * @param principal_id - The principal that collects the input.
 * @param b_id_farm - The farm.
 * @param timeframe - The timeframe of the balances.
 * @param b_id - Optional field: collect only the grazings on this field. Pass the result only to
 *   input collections of this field.
 * @param historyYears - The earlier years of the long-term phosphate balance (default 4).
 * @returns The grazing input of the farm or field.
 * @alpha
 */
export async function collectGrazingInputForBalances(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: string,
  timeframe: Timeframe,
  b_id?: string,
  historyYears: number = PHOSPHATE_HISTORY_YEARS,
): Promise<FarmGrazingInput> {
  if (!timeframe.start || !timeframe.end) {
    return { grazings: [], herds: [] }
  }
  return collectGrazingInputForFarm(
    fdm,
    principal_id,
    b_id_farm,
    { start: subYears(timeframe.start, Math.max(historyYears, 0)), end: timeframe.end },
    b_id,
  )
}
