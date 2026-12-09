import { GoogleAuth, type IdTokenClient } from "google-auth-library"

export const legacyExportServiceClient = {
  request: fetch,
}

/** The base URL of the legacy portal export service, from `LEGACY_SERVICE_BASE_URL`. */
function baseUrl() {
  return process.env.LEGACY_SERVICE_BASE_URL || "http://localhost:8080"
}

export function endpoint(rest: string) {
  let base = baseUrl()

  if (base.endsWith("/") && rest.startsWith("/")) {
    base = base.substring(0, base.length - 1)
  } else if (!base.endsWith("/") && !rest.startsWith("/")) {
    base = `${base}/`
  }

  return `${base}${rest}`
}

/** Hosts of a service that runs on the developer's own machine, which needs no ID token. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"])

/** One ID token client per audience; it caches the token and refreshes it before it expires. */
const idTokenClients = new Map<string, Promise<IdTokenClient>>()

/** Exposed for tests: the Google auth client that issues the ID tokens. */
export const googleAuth = {
  getIdTokenClient: (audience: string) => new GoogleAuth().getIdTokenClient(audience),
}

/**
 * Gets a Cloud Run ID token for the service, with the service's origin as audience. The token
 * comes from the credentials of the environment, such as the service account of Cloud Run.
 */
async function getIdToken(): Promise<string | undefined> {
  const audience = new URL(baseUrl()).origin
  let client = idTokenClients.get(audience)
  if (!client) {
    client = googleAuth.getIdTokenClient(audience)
    // A failed attempt is not cached, so the next request tries again.
    client.catch(() => idTokenClients.delete(audience))
    idTokenClients.set(audience, client)
  }
  const headers = await (await client).getRequestHeaders()
  return headers.get("authorization")?.replace(/^Bearer /i, "") || undefined
}

/** Rejects with the reason of the signal when it aborts before the promise settles. */
function abortable<T>(promise: Promise<T>, signal: AbortSignal | null | undefined): Promise<T> {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason)
    signal.addEventListener("abort", onAbort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort))
  })
}

/**
 * Adds an Authorization header with an ID token for the legacy service to the given RequestInit.
 *
 * - When `LEGACY_SERVICE_ID_TOKEN` is set, that token is used. This is meant for local
 *   development against a deployed service.
 * - Otherwise, a service on `localhost` gets no token, and any other service gets a Cloud Run ID
 *   token from the credentials of the environment.
 *
 * A caller-provided Authorization header takes precedence. The lookup of an ID token observes
 * `init.signal`, so the caller's deadline also bounds it.
 *
 * @param init second argument of fetch.
 * @returns a new init object if an Authorization header was added, otherwise the same object.
 * @throws When no ID token can be obtained from the environment, or with the signal's reason
 *   when `init.signal` aborts while the ID token is looked up.
 */
export async function authorized(init: RequestInit): Promise<RequestInit> {
  if (typeof init !== "object" || init === null) {
    return init
  }

  // Throw the abort reason if the signal was already aborted, since the same will be thrown
  // by the fetch call anyways.
  if (init.signal?.aborted) {
    throw init.signal.reason
  }

  const token =
    process.env.LEGACY_SERVICE_ID_TOKEN ||
    (LOCAL_HOSTS.has(new URL(baseUrl()).hostname)
      ? undefined
      : await abortable(getIdToken(), init.signal))
  if (!token) {
    return init
  }

  // `headers` can be a Headers instance, an array of pairs or a plain object.
  // Normalise it to a plain object; names are lowercased by Headers.
  const { authorization, ...callerHeaders } = Object.fromEntries(new Headers(init.headers))

  return {
    ...init,
    headers: {
      Authorization: authorization ?? `Bearer ${token}`,
      ...callerHeaders,
    },
  }
}

/** Exposed for tests: forgets the cached ID token clients. */
export function resetIdTokenClients() {
  idTokenClients.clear()
}
