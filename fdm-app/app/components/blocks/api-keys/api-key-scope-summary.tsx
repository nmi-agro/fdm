import type { ApiKeyScope } from "@nmi-agro/fdm-core"
import { Badge } from "~/components/ui/badge"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "~/components/ui/popover"

/**
 * The farms or organizations a key is restricted to, with their names. `name` is `null` for an
 * ID that no longer matches a farm or organization of the user.
 */
export interface ApiKeyScopeTargets {
  kind: "farms" | "organizations"
  items: { id: string; name: string | null }[]
}

/**
 * Resolves the farm or organization IDs of a scope to names, or returns `null` for a key that
 * reaches all farms. Named items come first, sorted by name; unavailable IDs follow.
 */
export function resolveScopeTargets(
  scope: ApiKeyScope,
  farmNames: Record<string, string>,
  organizationNames: Record<string, string>,
): ApiKeyScopeTargets | null {
  const kind = scope.farm_ids ? "farms" : scope.organization_ids ? "organizations" : null
  if (kind === null) return null
  const ids = (kind === "farms" ? scope.farm_ids : scope.organization_ids) ?? []
  const names = kind === "farms" ? farmNames : organizationNames
  const items = ids
    .map((id) => ({ id, name: names[id] ?? null }))
    .sort((a, b) => {
      if (a.name === null || b.name === null)
        return a.name === null ? (b.name === null ? 0 : 1) : -1
      return a.name.localeCompare(b.name, "nl")
    })
  return { kind, items }
}

const NOUNS = {
  farms: { one: "bedrijf", many: "bedrijven", none: "Geen bedrijven", title: "Bedrijven" },
  organizations: {
    one: "organisatie",
    many: "organisaties",
    none: "Geen organisaties",
    title: "Organisaties",
  },
} as const

/**
 * Shows what an API key may do and reach: "Alle bedrijven en organisaties" for keys without
 * restrictions (all keys created before scopes existed), otherwise the access and either
 * "Alle bedrijven en organisaties" or the number of farms or organizations. The number opens the
 * list of names; IDs that no longer match a farm or organization of the user are listed as
 * unavailable and not counted.
 */
export function ApiKeyScopeSummary({
  scope,
  targets,
}: {
  scope: ApiKeyScope
  targets: ApiKeyScopeTargets | null
}) {
  const full =
    scope.actions.includes("read") &&
    scope.actions.includes("write") &&
    scope.actions.includes("share") &&
    targets === null
  if (full) {
    return (
      <Badge variant="outline" className="text-xs">
        Alle bedrijven en organisaties
      </Badge>
    )
  }

  const access = scope.actions.includes("write")
    ? "Lezen en schrijven"
    : scope.actions.includes("read")
      ? "Alleen lezen"
      : "Geen toegang"

  return (
    <>
      <Badge variant="outline" className="text-xs">
        {access}
      </Badge>
      {targets === null ? (
        <span className="text-muted-foreground text-xs">Alle bedrijven en organisaties</span>
      ) : (
        <ScopeTargetsPopover targets={targets} />
      )}
    </>
  )
}

function ScopeTargetsPopover({ targets }: { targets: ApiKeyScopeTargets }) {
  const nouns = NOUNS[targets.kind]
  const available = targets.items.filter((item) => item.name !== null)
  const unavailable = targets.items.length - available.length
  const count =
    available.length === 0
      ? nouns.none
      : `${available.length} ${available.length === 1 ? nouns.one : nouns.many}`

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm text-xs underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-[3px]"
          >
            {count}
          </button>
        }
      />
      <PopoverContent align="start" className="w-72 gap-2 p-2 text-sm">
        <PopoverHeader>
          <PopoverTitle className="text-muted-foreground text-sm">
            {nouns.title} van deze sleutel
          </PopoverTitle>
        </PopoverHeader>
        {available.length > 0 && (
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {available.map((item) => (
              <li key={item.id} className="wrap-break-word">
                {item.name}
              </li>
            ))}
          </ul>
        )}
        {unavailable > 0 && (
          <p className="text-muted-foreground text-xs">
            {unavailable} {unavailable === 1 ? nouns.one : nouns.many} niet meer beschikbaar
          </p>
        )}
      </PopoverContent>
    </Popover>
  )
}
