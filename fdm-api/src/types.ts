import type { CredentialScope } from "@nmi-agro/fdm-core"

/**
 * Describes the authenticated API principal stored on each request.
 */
export interface ApiPrincipalContext {
  /** Identifier of the user that owns the authenticated API key. */
  userId: string
  /** Identifier of the API key that was presented with the request. */
  apiKeyId: string
  /** Optional human-readable name assigned to the API key. */
  keyName: string | null
  /** Service that authenticated the request: the REST API (`"api"`) or the MCP server (`"mcp"`). */
  channel: "api" | "mcp"
  /** Effective principal identifier used for downstream authorization checks and data access. */
  effectivePrincipalId: string
  /**
   * Scope of the API key for this request, for early rejection only. fdm-core enforces the same
   * scope, which the middleware passes on in the audit context.
   */
  scope: CredentialScope
}

/**
 * Defines the Hono environment bindings used by the FDM API application.
 */
export type ApiEnv = {
  /** Request-scoped Hono variables populated by API middleware. */
  Variables: {
    /** Authenticated principal context attached by the API key middleware. */
    principal: ApiPrincipalContext
    /** Tracks which rate-limit buckets have already been counted for this request, preventing double-counting from overlapping middleware patterns. */
    rateLimitBucketsSeen: Set<string>
  }
}
