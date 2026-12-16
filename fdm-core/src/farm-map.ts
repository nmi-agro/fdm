/**
 * Helpers for the multi-farm getters (such as `getCultivationsForFarms`), which group the records
 * of several farms first by farm and then by a key within the farm, such as a field ID.
 */

/**
 * Creates the result of a multi-farm getter: an empty map for each farm, so that every requested
 * farm is in the result, also when it has no records.
 *
 * @param b_id_farms - The farms.
 * @returns A Map keyed by farm ID, with an empty Map per farm.
 */
export function emptyMapPerFarm<T>(b_id_farms: string[]): Map<string, Map<string, T[]>> {
  return new Map(b_id_farms.map((b_id_farm) => [b_id_farm, new Map<string, T[]>()]))
}

/**
 * Adds a record to the list under its farm and key, keeping the order in which records are added.
 * A record of a farm that is not in the result, from {@link emptyMapPerFarm}, is left out.
 *
 * @param result - The records per farm and key.
 * @param b_id_farm - The farm of the record.
 * @param key - The key of the record within the farm, such as its field ID.
 * @param value - The record.
 */
export function addToFarm<T>(
  result: Map<string, Map<string, T[]>>,
  b_id_farm: string,
  key: string,
  value: T,
): void {
  const byKey = result.get(b_id_farm)
  if (!byKey) return
  const existing = byKey.get(key)
  if (existing) {
    existing.push(value)
  } else {
    byKey.set(key, [value])
  }
}
