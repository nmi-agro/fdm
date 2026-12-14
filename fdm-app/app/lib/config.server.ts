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

/**
 * Parses an optional positive whole number from an environment variable. Returns the default when
 * unset or empty; throws at startup for anything else, so a typo does not silently disable a limit.
 */
function parsePositiveInteger(name: string, defaultValue: number): number {
  const value = process.env[name]?.trim()
  if (!value) return defaultValue
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`Invalid ${name} "${value}". Use a whole number of 1 or more.`)
  }
  return parsed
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
    magic_link_verify: {
      window: parsePositiveInteger("MAGIC_LINK_VERIFY_WINDOW", 15 * 60),
      max: parsePositiveInteger("MAGIC_LINK_VERIFY_MAX", 50),
      max_failed: parsePositiveInteger("MAGIC_LINK_VERIFY_MAX_FAILED", 5),
    },
    magic_link_email_interval: parsePositiveInteger("MAGIC_LINK_EMAIL_INTERVAL", 2 * 60),
  },

  // Database
  database: {
    password: String(process.env.POSTGRES_PASSWORD),
    user: String(process.env.POSTGRES_USER),
    database: String(process.env.POSTGRES_DB),
    host: String(process.env.POSTGRES_HOST),
    port: Number(process.env.POSTGRES_PORT),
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
