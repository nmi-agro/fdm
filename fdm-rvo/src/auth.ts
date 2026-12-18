import { RvoClient, type RvoService } from "@nmi-agro/rvo-connector"
import fs from "node:fs"

/**
 * The RVO services that the fields import requests: the farm's own fields and the
 * regulation fields for manure.
 */
export const RVO_FIELD_SERVICES: RvoService[] = [
  "opvragenBedrijfspercelen",
  "opvragenRegelingspercelenMest",
]

/**
 * The I&R services that the animals import requests: the UBNs of a farm, the houder of a
 * UBN, the animal list and the details of each animal.
 */
export const RVO_ANIMAL_SERVICES: RvoService[] = [
  "rdplgnMEUBNWaarvoorGemachtigd",
  "rdplnHoudersWaarvoorGemachtigd",
  "raadplegenDieren",
  "raadplegenDierDetails",
]

/**
 * Controls which SOAP XML messages exchanged with RVO are logged.
 *
 * - `"none"`: no XML is logged (default).
 * - `"request"`: log the XML sent to RVO.
 * - `"response"`: log the XML received from RVO.
 * - `"both"`: log both requests and responses.
 *
 * The XML can contain farm data and identifiers, so only enable it temporarily for debugging.
 */
export type RvoLogXml = "none" | "request" | "response" | "both"

/**
 * Creates and configures an instance of the RVO Client.
 *
 * This client is the main entry point for interacting with RVO services.
 * It handles OAuth authentication and API requests.
 *
 * @param clientId - The OAuth 2.0 Client ID issued by RVO.
 * @param clientName - A human-readable name for your application, used in logs or RVO consent screens.
 * @param redirectUri - The callback URL where RVO will redirect the user after login. Must match the registered URI.
 * @param pkioPrivateKey - The private key (PKIO) used for signing client assertions in the OAuth flow.
 * @param environment - The RVO environment to connect to. Defaults to "production". Use "acceptance" for testing.
 * @param logXml - Which SOAP XML messages to log. Defaults to "none". The XML can contain farm data, so only enable it temporarily for debugging.
 * @returns An initialized `RvoClient` instance ready for authentication.
 */
export const createRvoClient = (
  clientId: string,
  clientName: string,
  redirectUri: string,
  pkioPrivateKey: string,
  environment: "acceptance" | "production" = "production",
  logXml: RvoLogXml = "none",
) => {
  let privateKey = pkioPrivateKey
  if (
    pkioPrivateKey.startsWith("/") ||
    pkioPrivateKey.startsWith("./") ||
    pkioPrivateKey.startsWith("../") ||
    /^[a-zA-Z]:[/\\]/.test(pkioPrivateKey)
  ) {
    if (fs.existsSync(pkioPrivateKey)) {
      privateKey = fs.readFileSync(pkioPrivateKey, "utf8")
    } else {
      throw new Error(`PKIO private key file not found: ${pkioPrivateKey}`)
    }
  }

  return new RvoClient({
    clientId,
    clientName,
    environment,
    logXml,
    tvs: {
      clientId,
      redirectUri,
      pkioPrivateKey: privateKey,
    },
  })
}

/**
 * Creates an RVO client that logs in with a username and password (ABA) on RVO's acceptance
 * environment, for the I&R services.
 *
 * This is meant for local development and testing only: nothing ties such a request to the
 * user who makes it, so it must never reach real farm data. The client therefore always uses
 * the acceptance environment. I&R has its own account, separate from the one for EDI-Crop.
 *
 * @param username - The username of the I&R account.
 * @param password - The password of the I&R account.
 * @param clientName - A human-readable name for your application, sent in the SOAP envelope.
 * @param logXml - Which SOAP XML messages to log. Defaults to "none". The password is redacted, but the XML can contain farm data, so only enable it temporarily for debugging.
 * @returns An `RvoClient` instance that needs no eHerkenning login.
 */
export const createRvoAbaClient = (
  username: string,
  password: string,
  clientName: string,
  logXml: RvoLogXml = "none",
) => {
  return new RvoClient({
    authMode: "ABA",
    clientName,
    environment: "acceptance",
    logXml,
    aba: { username, password },
  })
}

/**
 * Generates the authorization URL for the RVO OAuth 2.0 flow.
 *
 * This URL is where you should redirect the user to log in with eHerkenning.
 *
 * @param rvoClient - The initialized `RvoClient` instance.
 * @param state - A unique, random string used to prevent CSRF attacks and maintain state (e.g., farm ID) across the redirect.
 * @param services - The RVO services to request access to. Defaults to the services of the fields import ({@link RVO_FIELD_SERVICES}); use {@link RVO_ANIMAL_SERVICES} for the animals import.
 * @returns The full URL to redirect the user to.
 */
export const generateAuthUrl = (
  rvoClient: RvoClient,
  state: string,
  services: RvoService[] = RVO_FIELD_SERVICES,
) => {
  return rvoClient.getAuthorizationUrl({ state, services })
}

/**
 * Exchanges an authorization code for an access token.
 *
 * This function should be called in the callback route after the user returns from RVO.
 *
 * @param rvoClient - The initialized `RvoClient` instance.
 * @param code - The authorization code received in the query parameters of the callback URL.
 * @returns A promise that resolves to the `accessToken` string.
 * @throws Will throw an error if the token exchange fails (e.g., invalid code, network error).
 */
export const exchangeToken = async (rvoClient: RvoClient, code: string) => {
  const tokenResponse = await rvoClient.exchangeAuthCode(code)
  return tokenResponse.access_token
}
