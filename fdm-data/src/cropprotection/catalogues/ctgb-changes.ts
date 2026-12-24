import type { CtgbItem, CtgbItemUse } from "./ctgb-map"

/** An update stops when more than this part of the products would disappear */
const MAX_REMOVED = 0.1

/**
 * Lists what changed between two downloads, for the person who checks the update.
 *
 * @param before - Products that are stored now
 * @param after - Products that were just downloaded
 * @returns One line of text per kind of change, or nothing when there is no change
 */
export function describeChanges(before: CtgbItem[], after: CtgbItem[]): string[] {
  const old = new Map(before.map((item) => [item.g_id_catalogue, item]))
  const ids = new Set(after.map((item) => item.g_id_catalogue))
  const kept = after.flatMap((item) => {
    const previous = old.get(item.g_id_catalogue)
    return previous ? [{ item, previous }] : []
  })
  const knownSubstances = new Set(getSubstances(before).keys())

  const changes: Record<string, string[]> = {
    "New products": after.filter((item) => !old.has(item.g_id_catalogue)).map(getName),
    "Products that left the catalogue": before
      .filter((item) => !ids.has(item.g_id_catalogue))
      .map(getName),
    "Other end date": kept.flatMap(({ item, previous }) =>
      getEndDates(item) === getEndDates(previous)
        ? []
        : [`${getName(item)}: ${getEndDates(previous)} -> ${getEndDates(item)}`],
    ),
    "Other product data": kept.flatMap(({ item, previous }) =>
      isSameProduct(item, previous) ? [] : [getName(item)],
    ),
    "Other uses": kept.flatMap(({ item, previous }) => {
      const uses = describeUses(previous.uses, item.uses)
      return uses ? [`${getName(item)}: ${uses}`] : []
    }),
    "New substances, check organic-substances.json": [...getSubstances(after)]
      .filter(([id]) => !knownSubstances.has(id))
      .map(([id, name]) => `${name} (${id})`),
  }
  return Object.entries(changes).flatMap(([title, items]) =>
    items.length ? [`${title} (${items.length}): ${items.join("; ")}`] : [],
  )
}

/**
 * Stops an update that would remove many products at once, because that is more likely an error in
 * the download than a real change.
 *
 * @throws Error when more than 10% of the products would disappear
 */
export function assertFewRemoved(before: CtgbItem[], after: CtgbItem[]): void {
  const ids = new Set(after.map((item) => item.g_id_catalogue))
  const removed = before.filter((item) => !ids.has(item.g_id_catalogue)).length
  if (removed > before.length * MAX_REMOVED) {
    throw new Error(`${removed} of the ${before.length} stored products would disappear`)
  }
}

function getName({ g_name, g_auth_number }: CtgbItem): string {
  return g_auth_number ? `${g_name} (${g_auth_number})` : g_name
}

function getEndDates({ g_auth_expiry, g_auth_use_up_end }: CtgbItem): string {
  const expiry = g_auth_expiry ?? "no end date"
  return g_auth_use_up_end ? `${expiry} (use up until ${g_auth_use_up_end})` : expiry
}

function getSubstances(items: CtgbItem[]): Map<string, string> {
  return new Map(
    items.flatMap(({ substances }) =>
      substances.map(({ g_id_substance, g_substance_name, g_substance_cas }) => [
        g_id_substance,
        g_substance_cas ? g_substance_name : `${g_substance_name}, no CAS number`,
      ]),
    ),
  )
}

function isSameProduct(a: CtgbItem, b: CtgbItem): boolean {
  const getContent = (item: CtgbItem) =>
    // The end dates and the uses are listed separately
    JSON.stringify({ ...item, g_auth_expiry: null, g_auth_use_up_end: null, uses: null })
  return getContent(a) === getContent(b)
}

function describeUses(before: CtgbItemUse[], after: CtgbItemUse[]): string {
  // A new label gives every use another start date, also when nothing else changed
  const getContents = (uses: CtgbItemUse[]) =>
    new Map(uses.map((use) => [use.g_use_key, JSON.stringify({ ...use, g_use_valid_from: null })]))
  const old = getContents(before)
  const current = getContents(after)
  const counts = {
    new: [...current.keys()].filter((key) => !old.has(key)).length,
    removed: [...old.keys()].filter((key) => !current.has(key)).length,
    changed: [...current].filter(([key, use]) => old.has(key) && old.get(key) !== use).length,
  }
  return Object.entries(counts)
    .filter(([, count]) => count)
    .map(([kind, count]) => `${count} ${kind}`)
    .join(", ")
}
