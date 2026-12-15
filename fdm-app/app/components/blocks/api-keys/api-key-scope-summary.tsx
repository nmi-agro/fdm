import type { ApiKeyScope } from "@nmi-agro/fdm-core"
import { Badge } from "~/components/ui/badge"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "~/components/ui/popover"

/** What a key can be restricted to: farms, farm groups or organizations. */
export type ScopeKind = "farms" | "farm_groups" | "organizations"

/** The names of the user's farms, farm groups and organizations, by ID. */
export type ScopeNames = Record<ScopeKind, Record<string, string>>

/**
 * The farms, farm groups or organizations a key is restricted to, with their names. `name` is
 * `null` for an ID that no longer matches one of the user.
 */
export interface ApiKeyScopeTargets {
  kind: ScopeKind
  items: { id: string; name: string | null }[]
}

/**
 * The kind of restriction of a scope and its IDs, or `null` for a key that reaches all farms.
 * The app restricts a key to one kind; the first kind with IDs counts.
 */
export function getScopeSelection(scope: ApiKeyScope): { kind: ScopeKind; ids: string[] } | null {
  if (!scope.resources) return null
  const { farm_ids, farm_group_ids, organization_ids } = scope.resources
  if (farm_group_ids.length > 0) return { kind: "farm_groups", ids: farm_group_ids }
  if (organization_ids.length > 0) return { kind: "organizations", ids: organization_ids }
  return { kind: "farms", ids: farm_ids }
}

/**
 * Resolves the farm, farm group or organization IDs of a scope to names, or returns `null` for a
 * key that reaches all farms. Named items come first, sorted by name; unavailable IDs follow.
 */
export function resolveScopeTargets(
  scope: ApiKeyScope,
  names: ScopeNames,
): ApiKeyScopeTargets | null {
  const selection = getScopeSelection(scope)
  if (selection === null) return null
  const { kind, ids } = selection
  const items = ids
    .map((id) => ({ id, name: names[kind][id] ?? null }))
    .sort((a, b) => {
      if (a.name === null || b.name === null)
        return a.name === null ? (b.name === null ? 0 : 1) : -1
      return a.name.localeCompare(b.name, "nl")
    })
  return { kind, items }
}

const NOUNS = {
  farms: { one: "bedrijf", many: "bedrijven", none: "Geen bedrijven", title: "Bedrijven" },
  farm_groups: {
    one: "bedrijfsgroep",
    many: "bedrijfsgroepen",
    none: "Geen bedrijfsgroepen",
    title: "Bedrijfsgroepen",
  },
  organizations: {
    one: "organisatie",
    many: "organisaties",
    none: "Geen organisaties",
    title: "Organisaties",
  },
} as const

/**
 * Shows what an API key may do and reach: "Volledige toegang" for keys that may write on all farms
 * (including all keys created before scopes existed), otherwise the access and either
 * "Volledige toegang" (the scope option for all farms) or the number of farms, farm groups or
 * organizations. The number opens the list of names; IDs that no longer match one of the user
 * are listed as unavailable and not counted.
 */
export function ApiKeyScopeSummary({
  scope,
  targets,
}: {
  scope: ApiKeyScope
  targets: ApiKeyScopeTargets | null
}) {
  if (scope.write && targets === null) {
    return (
      <Badge variant="outline" className="text-xs">
        Volledige toegang
      </Badge>
    )
  }

  const access = scope.write ? "Lezen en schrijven" : "Alleen lezen"

  return (
    <>
      <Badge variant="outline" className="text-xs">
        {access}
      </Badge>
      {targets === null ? (
        <span className="text-muted-foreground text-xs">Volledige toegang</span>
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
