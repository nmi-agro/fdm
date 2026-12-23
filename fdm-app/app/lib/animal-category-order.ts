/**
 * The position of an animal category in lists: the RVO code of the category (`rvo_100` is 100),
 * or after all RVO categories for a category of another catalogue or none.
 */
function categoryRank(l_id_category: string | null | undefined): number {
  const match = /^rvo_(\d+)$/.exec(l_id_category ?? "")
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY
}

/**
 * Compares two items by their animal category, low to high RVO code (`rvo_100` first), and then
 * by name, so koppels and groups appear in the order of the RVO table.
 *
 * @param a - First item, with its category and a name to break ties.
 * @param b - Second item.
 * @returns A negative number when `a` comes first, positive when `b` comes first, else 0.
 */
export function compareByAnimalCategory(
  a: { l_id_category?: string | null; name?: string | null },
  b: { l_id_category?: string | null; name?: string | null },
): number {
  const rankA = categoryRank(a.l_id_category)
  const rankB = categoryRank(b.l_id_category)
  if (rankA !== rankB) return rankA < rankB ? -1 : 1
  return (a.name ?? "").localeCompare(b.name ?? "", "nl", { numeric: true })
}
