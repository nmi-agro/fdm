import type * as authZSchema from "./db/schema-authz"

export type Resource =
  | "user"
  | "organization"
  | "farm"
  | "field"
  | "cultivation"
  | "soil_analysis"
  | "soil_image"
  | "fertilizer_application"
  | "report"
  | "harvesting"
  | "farm_group"
  | "barn"
  | "herd"
  | "animal"
  | "milk"
  | "feed"
  | "manure"
export type Role = "owner" | "advisor" | "researcher"
/**
 * The role of an organization on a report that a farm shared with it: it may read that report
 * and nothing else of the farm. Granted on the `report` resource only, never on a farm.
 */
export type ReportRole = "recipient"
export type Action = "read" | "write" | "list" | "share"

export interface Permission {
  resource: Resource
  role: Role | ReportRole | (Role | ReportRole)[]
  action: Action | Action[]
}

export type PrincipalId =
  | authZSchema.roleTypeSelect["principal_id"]
  | authZSchema.roleTypeSelect["principal_id"][]

export type PrincipalWithRoles = {
  principal_id: string
  role: Role
  principal_type: "user" | "organization"
}

export type ResourceId = authZSchema.roleTypeSelect["resource_id"]

export interface ResourceBead {
  resource: Resource
  resource_id: ResourceId
}

export type ResourceChain = ResourceBead[]

/**
 * Audit context carried implicitly through an async call chain.
 * Set once at the boundary (HTTP handler, queue consumer, etc.) and
 * read by `checkPermission` without threading extra arguments through
 * every intermediate function.
 */
export interface AuditContext {
  /**
   * Channel that originated the request. Defaults to "app".
   * - `"app"`: the web application
   * - `"api"`: the REST API
   * - `"mcp"`: the Model Context Protocol (MCP) server for AI assistants
   */
  channel: "app" | "api" | "mcp"
  /** Session ID (app) or API key ID (api, mcp) that originated the request. */
  credential_id?: string
  /**
   * The scope of the API key that made the request, from `resolveApiKeyScope`. Omitted when no
   * key scope applies, as in the web application.
   */
  scope?: CredentialScope
}

/**
 * What an API key may do within a request: the scope of the key with its farm groups and
 * organizations resolved to farms. Access is the intersection of this scope and the roles of
 * the key's owner, so a scope never grants more than the owner has.
 */
export interface CredentialScope {
  /** Whether the key may change data (`write` and `share`). A key without it can only read. */
  write: boolean
  /** The farms the key may reach, with everything on them. `null` when it reaches all farms. */
  farm_ids: string[] | null
}
