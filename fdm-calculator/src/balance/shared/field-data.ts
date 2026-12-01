import type {
  CurrentSoilData,
  Cultivation,
  FertilizerApplication,
  Field,
  Harvest,
} from "@nmi-agro/fdm-core"

/**
 * The records of one field that the caller has already read with fdm-core, for the same principal
 * and timeframe as the balance.
 *
 * Passing them to the single-field input collection of the nitrogen or organic matter balance
 * skips reading the same records again, for example on a page that shows the field and its
 * balances together. Read them with:
 *
 * - `field`: `getField`
 * - `cultivations`: `getCultivations` with the timeframe of the balance
 * - `harvests`: the harvests of those cultivations in that timeframe (`getHarvests` or
 *   `getHarvestsForFarm`); only the nitrogen balance uses them
 * - `fertilizerApplications`: `getFertilizerApplications` with the timeframe of the balance
 * - `currentSoilData`: `getCurrentSoilData` with the timeframe of the balance
 *
 * @alpha
 */
export type PreloadedFieldData = {
  field: Field
  cultivations: Cultivation[]
  harvests: Harvest[]
  fertilizerApplications: FertilizerApplication[]
  currentSoilData: CurrentSoilData
}

/**
 * Checks that preloaded field data belongs to the field the balance is collected for.
 *
 * @param fieldData - The preloaded records.
 * @param b_id - The field of the balance; preloaded data is only accepted for one field.
 * @throws When no field is given or the data belongs to another field.
 */
export function assertPreloadedFieldData(fieldData: PreloadedFieldData, b_id?: string): void {
  if (!b_id) {
    throw new Error("Preloaded field data can only be used for a single field")
  }
  if (fieldData.field.b_id !== b_id) {
    throw new Error(`Preloaded field data belongs to field ${fieldData.field.b_id}, not ${b_id}`)
  }
}
