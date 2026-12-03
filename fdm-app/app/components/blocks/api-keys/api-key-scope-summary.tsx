import type { ApiKeyScope } from "@nmi-agro/fdm-core"
import { Badge } from "~/components/ui/badge"

/**
 * Shows what an API key may do and reach: "Volledige toegang" for keys without restrictions
 * (all keys created before scopes existed), otherwise the access and the farms or organizations.
 * IDs that no longer match a farm or organization of the user are shown as unavailable.
 */
export function ApiKeyScopeSummary({
  scope,
  farmNames,
  organizationNames,
}: {
  scope: ApiKeyScope
  farmNames: Record<string, string>
  organizationNames: Record<string, string>
}) {
  const full =
    scope.actions.includes("read") &&
    scope.actions.includes("write") &&
    scope.actions.includes("share") &&
    scope.farm_ids === null &&
    scope.organization_ids === null
  if (full) {
    return (
      <Badge variant="outline" className="text-xs">
        Volledige toegang
      </Badge>
    )
  }

  const access = scope.actions.includes("write")
    ? "Lezen en schrijven"
    : scope.actions.includes("read")
      ? "Alleen lezen"
      : "Geen toegang"

  let resources = "Alle bedrijven"
  let allNames: string | undefined
  if (scope.farm_ids) {
    const listed = describe(scope.farm_ids, farmNames, ["bedrijf", "bedrijven"])
    resources = `Bedrijven: ${listed.short}`
    allNames = listed.full
  } else if (scope.organization_ids) {
    const listed = describe(scope.organization_ids, organizationNames, [
      "organisatie",
      "organisaties",
    ])
    resources = `Organisaties: ${listed.short}`
    allNames = listed.full
  }

  return (
    <>
      <Badge variant="outline" className="text-xs">
        {access}
      </Badge>
      <span className="text-muted-foreground text-xs" title={allNames}>
        {resources}
      </span>
    </>
  )
}

/** Names shown before the rest is summarized as a count. */
const MAX_NAMES = 3

/**
 * Lists the names of the IDs, with IDs that no longer match counted as unavailable. A long list
 * is shortened to the first names and a count; `full` holds every name, for a tooltip.
 */
function describe(
  ids: string[],
  names: Record<string, string>,
  [one, many]: [string, string],
): { short: string; full: string } {
  const known = ids.filter((id) => names[id]).map((id) => names[id])
  const unavailable = ids.length - known.length
  const unavailableText =
    unavailable > 0
      ? `${unavailable} ${unavailable === 1 ? one : many} niet meer beschikbaar`
      : null

  const shown = known.slice(0, MAX_NAMES)
  const hidden = known.length - shown.length
  const shownText = hidden > 0 ? `${shown.join(", ")} en ${hidden} andere` : shown.join(", ")
  const short = [shownText || null, unavailableText].filter(Boolean).join(", ")
  const full = [...known, unavailableText].filter(Boolean).join(", ")
  return { short, full }
}
