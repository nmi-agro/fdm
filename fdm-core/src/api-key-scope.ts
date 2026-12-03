import type { Action } from "./authorization.types"

/**
 * The actions an API key scope can contain. `list` is not a separate scope
 * action: it is covered by `read`.
 */
export type ApiKeyScopeAction = Exclude<Action, "list">

/**
 * The scope of an API key: which actions it may perform and which resources it may reach.
 *
 * The effective permission of a request made with the key is the intersection of this
 * scope and the current roles of the key owner. A scope never grants more than the
 * owner has.
 */
export interface ApiKeyScope {
  /** The actions the key may perform. */
  actions: ApiKeyScopeAction[]
  /**
   * The farms (`b_id_farm`) the key is restricted to, including their nested resources.
   * `null` when the key is not restricted to farms.
   */
  farm_ids: string[] | null
  /**
   * The organizations the key is restricted to. Only access the owner has through these
   * organizations counts. `null` when the key is not restricted to organizations.
   */
  organization_ids: string[] | null
}

/** The actions of a key that has no stored action scope. */
export const API_KEY_SCOPE_ALL_ACTIONS: readonly ApiKeyScopeAction[] = ["read", "write", "share"]

/** The message of the error thrown when the key scope, not the owner's role, denies an action. */
export const SCOPE_DENIED = "Credential scope does not permit this action"

/**
 * Reads the scope of an API key from its better-auth `permissions` field.
 *
 * The field is a record of string lists with the keys `actions`, `farm` and
 * `organization`. Missing values mean full access, so keys created before scopes
 * existed keep all actions on all resources. Unknown action values are ignored.
 *
 * @param key - An API key, or any object with its `permissions` field, either as the
 *   stored JSON string or already parsed.
 * @returns The scope of the key.
 */
export function parseApiKeyScope(key: {
  permissions?: string | Record<string, string[]> | null
}): ApiKeyScope {
  let permissions: Record<string, unknown> | null = null
  if (typeof key.permissions === "string" && key.permissions.trim() !== "") {
    try {
      const parsed: unknown = JSON.parse(key.permissions)
      if (parsed && typeof parsed === "object") {
        permissions = parsed as Record<string, unknown>
      }
    } catch {
      // A malformed field grants nothing rather than everything
      return { actions: [], farm_ids: null, organization_ids: null }
    }
  } else if (key.permissions && typeof key.permissions === "object") {
    permissions = key.permissions
  }

  const strings = (value: unknown): string[] | null =>
    Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : null

  const storedActions = strings(permissions?.actions)
  const actions = storedActions
    ? API_KEY_SCOPE_ALL_ACTIONS.filter((action) => storedActions.includes(action))
    : [...API_KEY_SCOPE_ALL_ACTIONS]

  return {
    actions,
    farm_ids: strings(permissions?.farm),
    organization_ids: strings(permissions?.organization),
  }
}

/**
 * Converts a scope into the better-auth `permissions` value to store on a new API key.
 *
 * @param scope - The scope of the new key. A key can be restricted to farms or to
 *   organizations, not both.
 * @returns The value for the `permissions` field of `createApiKey`.
 * @throws {Error} When the scope restricts both farms and organizations, or has no actions.
 */
export function buildApiKeyPermissions(scope: ApiKeyScope): Record<string, string[]> {
  if (scope.farm_ids && scope.organization_ids) {
    throw new Error("An API key cannot be restricted to both farms and organizations")
  }
  if (scope.actions.length === 0) {
    throw new Error("An API key needs at least one action")
  }
  const permissions: Record<string, string[]> = {
    actions: API_KEY_SCOPE_ALL_ACTIONS.filter((action) => scope.actions.includes(action)),
  }
  if (scope.farm_ids) permissions.farm = [...new Set(scope.farm_ids)]
  if (scope.organization_ids) permissions.organization = [...new Set(scope.organization_ids)]
  return permissions
}

/**
 * Whether an error, or any error in its `cause` chain, is a denial by the key scope.
 *
 * @param err - The error to inspect.
 * @returns `true` when the key scope denied the action.
 */
export function isScopeDenied(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  if (err.message === SCOPE_DENIED) return true
  return isScopeDenied(err.cause)
}
