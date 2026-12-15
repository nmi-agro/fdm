import { RvoSoapFaultError, RvoVerwerkingsresultaatError } from "@nmi-agro/rvo-connector"

/**
 * EDI-Crop error code that RVO returns when the authenticated eHerkenning account is not
 * allowed to request the data (Toegang geweigerd).
 */
const EDI_ACCESS_DENIED = "EDI009"

/**
 * I&R error codes that mean the account is not allowed to request the animals:
 *
 * - `IRD-00213`: the account has no machtiging from the houder.
 * - `IRM-00144`: the KvK number is not linked to a UBN that the account is authorised for.
 */
const IENR_ACCESS_DENIED = new Set(["IRD-00213", "IRM-00144"])

/**
 * Returns the error as an `RvoSoapFaultError`, or `undefined` if it is not one.
 *
 * Falls back to a name check, so the error is still recognised when more than one copy of
 * `@nmi-agro/rvo-connector` is loaded and `instanceof` fails.
 */
function asRvoSoapFaultError(error: unknown): RvoSoapFaultError | undefined {
  if (error instanceof RvoSoapFaultError) return error
  if (error instanceof Error && error.name === "RvoSoapFaultError") {
    return error as RvoSoapFaultError
  }
  return undefined
}

/**
 * Returns the error as an `RvoVerwerkingsresultaatError` (a blocking I&R error), or
 * `undefined` if it is not one. Falls back to a name check, like {@link asRvoSoapFaultError}.
 */
function asRvoVerwerkingsresultaatError(error: unknown): RvoVerwerkingsresultaatError | undefined {
  if (error instanceof RvoVerwerkingsresultaatError) return error
  if (error instanceof Error && error.name === "RvoVerwerkingsresultaatError") {
    return error as RvoVerwerkingsresultaatError
  }
  return undefined
}

/**
 * Checks whether an error from the RVO client means that RVO denied access to the requested
 * farm data.
 *
 * The RVO client (`@nmi-agro/rvo-connector`) reports this in two ways:
 *
 * - As an `RvoSoapFaultError` with EDI-Crop code `EDI009` (Toegang geweigerd). RVO returns
 *   this fault with HTTP status 500, for example when the eHerkenning account has no
 *   machtiging for the KvK number sent as `ThirdPartyFarmID`, or when a farmer sends the KvK
 *   number of their own farm.
 * - As a plain `Error` with a message like `"Request failed: <status> - <body>"` and HTTP
 *   status 401 or 403.
 * - For the I&R services, as an `RvoVerwerkingsresultaatError` with code `IRD-00213` (no
 *   machtiging from the houder) or `IRM-00144` (KvK number not linked to an authorised UBN).
 *
 * A denied request is a *completed* request that denies the relationship, not a
 * network/config/server fault. When the request was made with a machtiging, it is therefore
 * meaningful enough to record as a `not_verified` farm-verification result (see fdm-core's
 * `addFarmVerification` docs on faulting vs. completed requests).
 *
 * @param error - The error thrown by the RVO client.
 * @returns `true` if RVO denied access, otherwise `false`.
 */
export function isRvoPermissionDeniedError(error: unknown): boolean {
  const soapFault = asRvoSoapFaultError(error)
  if (soapFault) return soapFault.ediCode === EDI_ACCESS_DENIED

  const ienrError = asRvoVerwerkingsresultaatError(error)
  if (ienrError) return IENR_ACCESS_DENIED.has(ienrError.foutcode ?? "")

  if (!(error instanceof Error)) return false
  const match = error.message.match(/Request failed: (\d{3})/)
  if (!match) return false
  const status = Number(match[1])
  return status === 401 || status === 403
}

/**
 * Details of an RVO client error that are safe to use for logging and analytics.
 */
export interface RvoErrorDetails {
  /** HTTP status code of the RVO response, if known. */
  status_code?: string
  /** EDI-Crop error code of the SOAP fault (e.g. `EDI009`), if the error is a SOAP fault. */
  edi_code?: string
  /** I&R error code (e.g. `IRD-00213`), if the error is a blocking I&R error. */
  ienr_code?: string
  /**
   * A short description of the error. For a SOAP fault, this is the fault description returned
   * by RVO. The raw response body is never included, as it may contain farm data.
   */
  message?: string
}

/**
 * Extracts the HTTP status code, EDI-Crop error code and a short description from an error
 * thrown by the RVO client.
 *
 * @param error - The error thrown by the RVO client.
 * @returns The extracted details. Fields that cannot be determined are left `undefined`.
 */
export function getRvoErrorDetails(error: unknown): RvoErrorDetails {
  const soapFault = asRvoSoapFaultError(error)
  if (soapFault) {
    return {
      status_code: String(soapFault.httpStatus),
      edi_code: soapFault.ediCode,
      message: soapFault.ediDescription ?? soapFault.faultString,
    }
  }

  const ienrError = asRvoVerwerkingsresultaatError(error)
  if (ienrError) {
    // Only the code: I&R messages can name the houder, UBN or relatienummer
    return {
      ienr_code: ienrError.foutcode,
      message: ienrError.foutcode ? `I&R error ${ienrError.foutcode}` : "I&R error",
    }
  }

  if (!(error instanceof Error)) return {}
  const match = error.message.match(/^Request failed: (\d{3})\s/)
  if (match) {
    // Drop the response body that follows the status code, as it may contain farm data
    return { status_code: match[1], message: `Request failed: ${match[1]}` }
  }
  return { message: error.message }
}
