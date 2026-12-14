export interface ServerConfig {
  name: string
  url: string
  privacy_url: string | undefined
  /**
   * Whether search engines may index the public pages (`FDM_SEO_INDEXING=true`). Off by default,
   * so forks and staging environments are not indexed.
   */
  seo_indexing: boolean
  datasets_url: string
  auth: {
    fdm_session_secret: string
    better_auth_secret: string
    google?:
      | {
          clientId: string
          clientSecret: string
        }
      | undefined
    microsoft?:
      | {
          clientId: string
          tenantId?: string
          privateKey: string
          certificate: string
          certThumbprint?: string
        }
      | {
          clientId: string
          tenantId?: string
          privateKey: string
          certificate?: string
          certThumbprint: string
        }
      | undefined
    /**
     * Limits on verifying a sign-in code or magic link, per client IP address, within a window of
     * `window` seconds: at most `max` requests in all (`MAGIC_LINK_VERIFY_MAX`), and at most
     * `max_failed` rejected codes (`MAGIC_LINK_VERIFY_MAX_FAILED`). A successful sign-in does not
     * count towards `max_failed`, so many users on one network can sign in.
     */
    magic_link_verify: {
      window: number
      max: number
      max_failed: number
    }
    /**
     * The minimum time in seconds between two sign-in emails to the same address
     * (`MAGIC_LINK_EMAIL_INTERVAL`). Counted per address, not per network.
     */
    magic_link_email_interval: number
  }
  database: {
    password: string
    user: string
    database: string
    host: string
    port: number
  }
  integrations: {
    map: {
      provider: "maptiler" | "osm"
      maptilerKey?: string
    }
    nmi?: {
      api_key: string
    }
    rvo: {
      clientId: string
      redirectUri: string
      clientName: string
      pkioPrivateKey: string
      logXml: "none" | "request" | "response" | "both"
    }
    gemini?: {
      api_key: string
      model?: string
    }
    /** KvK Handelsregister (Zoeken API). Absent when `KVK_API_KEY` is not set. */
    kvk?: {
      api_key: string
      base_url: string
    }
  }
  analytics: {
    sentry?: {
      auth_token: string
      dsn?: string
    } | null
    posthog?: {
      key: string
      host: string
      projectId?: string
      personalApiKey?: string
    } | null
  }
  mail?: {
    postmark: {
      key: string
      sender_address: string
      sender_name: string
      helpdesk_sender_address?: string
      helpdesk_sender_name?: string
      helpdesk_inbound_address?: string
      inbound_email_auth_secret?: string
    }
  }
  helpdesk: {
    enableTicketTriage: boolean
  }
}

// Define the structure for client-safe configuration
export interface ClientConfig {
  name: string
  logo: string
  logomark: string
  url: string
  /** Base URL of the fdm-api service. When set, a link to the API docs is shown in the UI. */
  apiUrl?: string
  /** Base URL of the fdm-mcp service for AI assistants. Used in the manual. */
  mcpUrl?: string
  datasets_url: string
  analytics: {
    sentry?: {
      dsn: string
      organization: string
      project: string
      trace_sample_rate: number
      replay_sample_rate: number
      replay_sample_rate_on_error: number
      profile_sample_rate: number
      security_report_uri: string
      /** Sentry release: `SENTRY_RELEASE` at runtime, else the package version from the build. */
      release?: string
    } | null
    posthog?: {
      key: string
      host: string
    } | null
  }
  integrations: {
    map: {
      provider: "maptiler" | "osm"
      maptilerKey?: string
    }
  }
}
