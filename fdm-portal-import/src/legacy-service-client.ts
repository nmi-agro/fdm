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
 * Adds an Authorization header to the given RequestInit, if the Cloud Run ID Token
 * for the legacy service is configured. If an Authorization header is already
 * defined it will be overwritten.
 *
 * The token is set in the `LEGACY_SERVICE_ID_TOKEN` variable.
 *
 * @param init second argument of fetch.
 * @returns a new init object if an Authorization header was added, otherwise the
 * same object.
 */
export function authorized(init: RequestInit) {
  if (!process.env.LEGACY_SERVICE_ID_TOKEN) {
    return init
  }

  if (typeof init === "object" && init !== null) {
    // `headers` can be a Headers instance, an array of pairs or a plain object.
    // Normalise it to a plain object; names are lowercased by Headers.
    const { authorization, ...callerHeaders } = Object.fromEntries(new Headers(init.headers))

    return {
      ...init,
      headers: {
        // A caller-provided Authorization header takes precedence.
        Authorization: authorization ?? `Bearer ${process.env.LEGACY_SERVICE_ID_TOKEN}`,
        ...callerHeaders,
      },
    }
  }

  return init
}
