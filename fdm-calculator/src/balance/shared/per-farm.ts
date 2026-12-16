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
 * Runs a collection for several farms in one batch, and falls back to one collection per farm when
 * the batch fails.
 *
 * The batch reads the records of all farms with a few queries. When it fails, for example because
 * the records of one farm cannot be read, each farm is collected on its own: a farm that fails is
 * passed to `onFarmError` and left out of the result, so it does not stop the others. A permission
 * denial is not retried and fails the whole collection, because the principal needs read access to
 * every requested farm. When every farm fails, the error of the batch is thrown.
 *
 * @param farmIds - The farms, without duplicates.
 * @param collect - Collects the input of the given farms.
 * @param onFarmError - Called with the error of each farm that is left out.
 * @returns The inputs of the farms that could be collected.
 */
export async function collectPerFarmOnFailure<T>(
  farmIds: string[],
  collect: (farmIds: string[]) => Promise<T[]>,
  onFarmError: (error: unknown, b_id_farm: string) => void,
): Promise<T[]> {
  try {
    return await collect(farmIds)
  } catch (error) {
    if (farmIds.length <= 1 || isPermissionDenied(error)) throw error

    const settled = await Promise.allSettled(farmIds.map((b_id_farm) => collect([b_id_farm])))
    const denied = settled.find(
      (result) => result.status === "rejected" && isPermissionDenied(result.reason),
    )
    if (denied?.status === "rejected") throw denied.reason
    if (settled.every((result) => result.status === "rejected")) throw error

    return settled.flatMap((result, i) => {
      if (result.status === "fulfilled") return result.value
      onFarmError(result.reason, farmIds[i])
      return []
    })
  }
}
