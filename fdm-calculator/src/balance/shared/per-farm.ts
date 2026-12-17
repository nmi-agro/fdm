/** The message of the error fdm-core throws when a principal may not perform an action. */
const PERMISSION_DENIED = "Principal does not have permission to perform this action"

/**
 * Whether an error, or one of its causes, is a permission denial by fdm-core.
 */
export function isPermissionDenied(error: unknown): boolean {
  let current: unknown = error
  for (let depth = 0; current instanceof Error && depth < 10; depth++) {
    if (current.message === PERMISSION_DENIED) return true
    current = current.cause
  }
  return false
}

/**
 * Collects the input of several farms, so that a farm that fails does not stop the others.
 *
 * First all farms are collected together in one batch, with a few queries. Only when the batch
 * fails is each farm collected on its own. A farm that still fails is passed to `onFarmError` and
 * left out of the result; when every farm fails, the result is empty.
 *
 * A permission denial is the exception: it is thrown and fails the whole collection, because the
 * principal needs read access to every requested farm.
 *
 * @param farmIds - The farms, without duplicates.
 * @param collect - Collects the input of the given farms.
 * @param onFarmError - Called with the error of each farm that is left out.
 * @returns The inputs of the farms that could be collected.
 * @throws When the principal may not read one of the farms.
 */
export async function tryCollectPerFarm<T>(
  farmIds: string[],
  collect: (farmIds: string[]) => Promise<T[]>,
  onFarmError: (error: unknown, b_id_farm: string) => void,
): Promise<T[]> {
  try {
    return await collect(farmIds)
  } catch (error) {
    if (isPermissionDenied(error)) throw error
    if (farmIds.length === 1) {
      onFarmError(error, farmIds[0])
      return []
    }
  }

  // The batch failed: collect each farm on its own
  const settled = await Promise.allSettled(farmIds.map((b_id_farm) => collect([b_id_farm])))
  const denied = settled.find(
    (result) => result.status === "rejected" && isPermissionDenied(result.reason),
  )
  if (denied?.status === "rejected") throw denied.reason

  return settled.flatMap((result, i) => {
    if (result.status === "fulfilled") return result.value
    onFarmError(result.reason, farmIds[i])
    return []
  })
}
