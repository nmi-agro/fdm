import type { ServerConfig } from "~/types/config.d"

const RVO_LOG_XML_VALUES = ["none", "request", "response", "both"] as const

/**
 * Parses and validates `RVO_LOG_XML`. Defaults to "none" when unset or empty;
 * throws at startup for unsupported values so misconfigurations surface immediately.
 */
function parseRvoLogXml(value: string | undefined): (typeof RVO_LOG_XML_VALUES)[number] {
  const normalized = value?.trim().toLowerCase()
  if (!normalized) return "none"
  if ((RVO_LOG_XML_VALUES as readonly string[]).includes(normalized)) {
    return normalized as (typeof RVO_LOG_XML_VALUES)[number]
  }
  throw new Error(`Invalid RVO_LOG_XML "${value}". Use one of: ${RVO_LOG_XML_VALUES.join(", ")}.`)
}

/** Parses `POSTGRES_POOL_MAX`: a positive whole number, otherwise the default of 10. */
function parsePoolMax(value: string | undefined): number {
  const max = Number(value)
  return Number.isInteger(max) && max > 0 ? max : 10
}

// ---------------------------------------------------------------------------
// Microsoft cert config — validated at startup so misconfigurations surface
// immediately rather than during the first sign-in attempt.
// ---------------------------------------------------------------------------
function buildMicrosoftConfig(): ServerConfig["auth"]["microsoft"] {
  if (!process.env.MS_CLIENT_ID) return undefined

  if (!process.env.MS_PRIVATE_KEY) {
    throw new Error(
      "MS_PRIVATE_KEY is required when MS_CLIENT_ID is set. " +
        "Set MS_PRIVATE_KEY to the PKCS#8 PEM private key or a path to the PEM file.",
    )
  }

  const base = {
    clientId: process.env.MS_CLIENT_ID,
    tenantId: process.env.MS_TENANT_ID || "common",
    privateKey: process.env.MS_PRIVATE_KEY,
  }

  if (process.env.MS_CERTIFICATE) {
    return {
      ...base,
      certificate: process.env.MS_CERTIFICATE,
      ...(process.env.MS_CERT_THUMBPRINT && {
        certThumbprint: process.env.MS_CERT_THUMBPRINT,
      }),
    }
  }

  if (process.env.MS_CERT_THUMBPRINT) {
    return { ...base, certThumbprint: process.env.MS_CERT_THUMBPRINT }
  }

  throw new Error(
    "Either MS_CERTIFICATE (public certificate PEM or path) or " +
      "MS_CERT_THUMBPRINT (base64url SHA-1 thumbprint) is required when MS_CLIENT_ID is set.",
  )
}

// ---------------------------------------------------------------------------
// I&R development mode: requests the animals of one test farm on RVO's acceptance environment
// with a username and password instead of eHerkenning. Nothing ties such a request to the user,
// so the server refuses to start with it in production.
// ---------------------------------------------------------------------------
function buildRvoIenrDevConfig(): ServerConfig["integrations"]["rvoIenrDev"] {
  const username = process.env.RVO_IENR_ABA_USERNAME?.trim()
  const password = process.env.RVO_IENR_ABA_PASSWORD?.trim()
  if (!username && !password) return undefined

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "RVO_IENR_ABA_USERNAME and RVO_IENR_ABA_PASSWORD are for local development only. Remove them in production.",
    )
  }
  const kvkNumber = process.env.RVO_IENR_DEV_KVK?.trim() || undefined
  const ubn = process.env.RVO_IENR_DEV_UBN?.trim() || undefined
  if (!username || !password || (!kvkNumber && !ubn)) {
    throw new Error(
      "The I&R development mode needs RVO_IENR_ABA_USERNAME, RVO_IENR_ABA_PASSWORD and RVO_IENR_DEV_KVK or RVO_IENR_DEV_UBN.",
    )
  }
  return { username, password, kvkNumber, ubn }
}

// Export the full config for server-side use
export const serverConfig: ServerConfig = {
  name: String(process.env.PUBLIC_FDM_NAME),
  url: String(process.env.PUBLIC_FDM_URL),
  privacy_url: process.env.FDM_PRIVACY_URL,
  seo_indexing: process.env.FDM_SEO_INDEXING === "true",
  datasets_url:
    process.env.PUBLIC_FDM_DATASETS_URL || "https://storage.googleapis.com/fdm-public-data",

  // Authentication
  auth: {
    fdm_session_secret: String(process.env.FDM_SESSION_SECRET),
    better_auth_secret: String(process.env.BETTER_AUTH_SECRET),
    google: {
      clientId: String(process.env.GOOGLE_CLIENT_ID),
      clientSecret: String(process.env.GOOGLE_CLIENT_SECRET),
    },
    microsoft: buildMicrosoftConfig(),
  },

  // Database
  database: {
    password: String(process.env.POSTGRES_PASSWORD),
    user: String(process.env.POSTGRES_USER),
    database: String(process.env.POSTGRES_DB),
    host: String(process.env.POSTGRES_HOST),
    port: Number(process.env.POSTGRES_PORT),
    /** Connections per instance; unset or invalid keeps the default of 10. */
    poolMax: parsePoolMax(process.env.POSTGRES_POOL_MAX),
  },

  // Integrations
  integrations: {
    map: {
      provider:
        (process.env.PUBLIC_MAP_PROVIDER as "maptiler" | "osm") ||
        (process.env.MAP_PROVIDER as "maptiler" | "osm") ||
        "osm",
      maptilerKey: String(
        process.env.PUBLIC_MAPTILER_API_KEY ?? process.env.MAPTILER_API_KEY ?? "",
      ),
    },
    ...(process.env.NMI_API_KEY?.trim()
      ? {
          nmi: {
            api_key: process.env.NMI_API_KEY.trim(),
          },
        }
      : {}),
    rvo: {
      clientId: String(process.env.RVO_CLIENT_ID),
      redirectUri: String(process.env.RVO_REDIRECT_URI),
      clientName: String(process.env.RVO_CLIENT_NAME),
      pkioPrivateKey: String(process.env.RVO_PKIO_PRIVATE_KEY),
      logXml: parseRvoLogXml(process.env.RVO_LOG_XML),
    },
    rvoIenrDev: buildRvoIenrDevConfig(),
    ...(process.env.GEMINI_API_KEY
      ? {
          gemini: {
            api_key: process.env.GEMINI_API_KEY,
            model: process.env.GEMINI_MODEL,
          },
        }
      : {}),
    ...(process.env.KVK_API_KEY?.trim()
      ? {
          kvk: {
            api_key: process.env.KVK_API_KEY.trim(),
            base_url: process.env.KVK_API_BASE_URL?.trim() || "https://api.kvk.nl/test/api",
          },
        }
      : {}),
    // fdm-portal-import reads LEGACY_SERVICE_BASE_URL and LEGACY_SERVICE_ID_TOKEN itself.
    ...(process.env.LEGACY_SERVICE_BASE_URL?.trim()
      ? {
          portal_import: {
            base_url: process.env.LEGACY_SERVICE_BASE_URL.trim(),
          },
        }
      : {}),
  },

  // Analytics
  analytics: {
    // Sentry
    sentry: {
      auth_token: String(process.env.SENTRY_AUTH_TOKEN),
      dsn: process.env.PUBLIC_SENTRY_DSN,
    },
    posthog: {
      key: String(process.env.PUBLIC_POSTHOG_KEY),
      host: String(process.env.PUBLIC_POSTHOG_HOST),
      ...(process.env.POSTHOG_PROJECT_ID ? { projectId: process.env.POSTHOG_PROJECT_ID } : {}),
      ...(process.env.POSTHOG_PERSONAL_API_KEY
        ? { personalApiKey: process.env.POSTHOG_PERSONAL_API_KEY }
        : {}),
    },
  },

  // Mail
  mail: {
    // Postmark
    postmark: {
      key: String(process.env.POSTMARK_API_KEY),
      sender_address: String(process.env.POSTMARK_SENDER_ADDRESS),
      sender_name: String(process.env.POSTMARK_SENDER_NAME),
      ...(process.env.POSTMARK_HELPDESK_SENDER_ADDRESS && process.env.POSTMARK_HELPDESK_SENDER_NAME
        ? {
            helpdesk_sender_address: process.env.POSTMARK_HELPDESK_SENDER_ADDRESS,
            helpdesk_sender_name: process.env.POSTMARK_HELPDESK_SENDER_NAME,
            helpdesk_inbound_address: process.env.POSTMARK_INBOUND_EMAIL_ADDRESS,
          }
        : {}),
      inbound_email_auth_secret: String(process.env.POSTMARK_INBOUND_EMAIL_AUTH_SECRET),
    },
  },

  helpdesk: {
    enableTicketTriage: ["1", "true", "on"].includes(
      process.env.ENABLE_TICKET_TRIAGE?.toLowerCase() ?? "",
    ),
  },
}
