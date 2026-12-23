import {
  PORTAL_IMPORT_KINDS,
  type PortalImportCounts,
  type PortalImportKind,
} from "~/components/blocks/portal-import/run-import"

/** Dutch names of each kind of farm data, singular and plural. */
const KIND_NAMES: Record<PortalImportKind, [string, string]> = {
  fields: ["perceel", "percelen"],
  cultivations: ["gewas", "gewassen"],
  harvests: ["oogst", "oogsten"],
  fertilizer_applications: ["bemesting", "bemestingen"],
  soil_analyses: ["bodemanalyse", "bodemanalyses"],
  measures: ["maatregel", "maatregelen"],
  grazings: ["beweiding", "beweidingen"],
}

/**
 * Lists the counts of an import in Dutch, such as "95 percelen, 410 bemestingen en 1 oogst".
 * Kinds with no items are left out.
 *
 * @param counts Number of items per kind.
 * @returns The list, or `null` when every count is zero.
 */
export function formatPortalImportCounts(counts: PortalImportCounts): string | null {
  const parts = PORTAL_IMPORT_KINDS.filter((kind) => counts[kind] > 0).map((kind) => {
    const [singular, plural] = KIND_NAMES[kind]
    return `${counts[kind].toLocaleString("nl-NL")} ${counts[kind] === 1 ? singular : plural}`
  })
  if (parts.length === 0) return null
  if (parts.length === 1) return parts[0]
  return `${parts.slice(0, -1).join(", ")} en ${parts.at(-1)}`
}
