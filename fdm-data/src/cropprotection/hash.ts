import { ensureInitialized, h32ToString } from "../hash"

/**
 * Calculates a short code that changes when the content changes.
 *
 * The order of the fields and fields without a value do not matter. The order of a list does, so
 * lists have to be sorted first.
 *
 * @param content - Object to calculate the code for
 */
export async function hashContent(content: object): Promise<string> {
  await ensureInitialized()
  return h32ToString(JSON.stringify(content, sortFields))
}

function sortFields(_key: string, value: unknown): unknown {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, field]) => field !== null && field !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  )
}
