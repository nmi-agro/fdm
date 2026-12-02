export const legacyExportServiceClient = {
  request: fetch,
}

export function endpoint(rest: string) {
  let baseUrl = process.env.LEGACY_SERVICE_BASE_URL || "http://localhost:8080"

  if (baseUrl.endsWith("/") && rest.startsWith("/")) {
    baseUrl = baseUrl.substring(0, baseUrl.length - 1)
  } else if (!baseUrl.endsWith("/") && !rest.startsWith("/")) {
    baseUrl = `${baseUrl}/`
  }

  return `${baseUrl}${rest}`
}

/**
 * Adds an Authorization header to the given RequestInit, if the Cloud Run ID
 * Token for the legacy service is configured.
 *
 * The token is set in the `LEGACY_SERVICE_ID_TOKEN` variable.
 *
 * @param init second argument of fetch.
 * @returns
 */
export function authorized(init: RequestInit) {
  if (!process.env.LEGACY_SERVICE_ID_TOKEN) {
    return init
  }

  if (typeof init === "object" && init !== null) {
    return {
      ...init,
      headers: {
        Authorization: `Bearer ${process.env.LEGACY_SERVICE_ID_TOKEN}`,
        ...init.headers,
      },
    }
  }

  return init
}
