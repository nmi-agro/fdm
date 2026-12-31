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
  | "cropprotection_application"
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
}
