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
  }
  database: {
    password: string
    user: string
    database: string
    host: string
    port: number
    /** Maximum number of connections per instance (`POSTGRES_POOL_MAX`). */
    poolMax: number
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
    /**
     * I&R development mode: the animals import logs in to RVO's acceptance environment with a
     * username and password, for the test farm of the KvK number or UBN. Absent unless
     * `RVO_IENR_ABA_USERNAME` is set; never allowed in production.
     */
    rvoIenrDev?: {
      username: string
      password: string
      kvkNumber?: string
      ubn?: string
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
    /** Farm import from the NMI Portal. Absent when `LEGACY_SERVICE_BASE_URL` is not set. */
    portal_import?: {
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
