/**
 * Structured error with code and (suggested) HTTP status, to be thrown across the fdm-portal-import package.
 */
class BaseError extends Error {
  code: string
  status?: number
  static description: string = "An unknown error has occurred."

  constructor(...args: Parameters<ErrorConstructor>) {
    super(...args)
    this.code = "unknown_error"
    this.status = 500
  }
}

/**
 * Makes a new BaseError subclass which has the given status and code by default. When instances are constructed, the given description will be used as the message if none was passed to the constructor.
 *
 * @param status HTTP status for this error class.
 * @param code machine-readable code for this error class.
 * @param description description of the error, to be used as the default error message for this error class.
 * @returns an Error class.
 */
export function makeError(status: number, code: string, description: string) {
  class BaseErrorInstance extends BaseError {
    constructor(...args: Parameters<ErrorConstructor>) {
      super(...args)
      this.message = args[0] ?? description
      this.code = code
      this.status = status
    }
  }

  BaseErrorInstance.description = description

  return BaseErrorInstance
}

export const UnknownError = makeError(500, "unknown_error", "An unknown error has occurred.")

/** Thrown **only** when fdm-core throws an error with the same message. */
export const AuthorizationError = makeError(
  403,
  "forbidden",
  // Do not add a period (.) at the end.
  "Principal does not have permission to perform this action",
)

const RESPONSE_CODE_MAP: Record<number, string> = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  405: "method_not_allowed",
  429: "too_many_requests",
  500: "unknown_error",
}

export const ResponseError = makeError(500, "unknown_error", "Received error response")

/**
 * Converts the given error to an error with an error code.
 *
 * Try to throw a more specific error first based on the context. For example we don't
 * return 404 for not found or 401 for unauthorized.
 *
 * @param response Response that is not OK.
 * @returns a new error.
 */
export function handleErrorResponse(response: Response) {
  const statusText =
    response.statusText ||
    (RESPONSE_CODE_MAP[response.status] ?? "unknown_error")
      .split("_")
      .map((s) => `${s[0].toUpperCase()}${s.substring(1)}`)
      .join(" ")
  const error = new ResponseError(`Received error response: ${response.status} ${statusText}`)
  error.code = RESPONSE_CODE_MAP[response.status] ?? "unknown_error"
  error.status = response.status
  return error
}

/**
 * Wraps the given value as a Javascript Error as necessary. Errors are returned as
 * they are. For other values, the value is converted to a string if possible. Then a
 * new Error is returned, whose message contains the stringified value and indicates
 * that a value was thrown instead of an Error for some reason.
 *
 * @param value value to wrap as an Error as necessary.
 * @returns an Error object.
 */
export function ensureError(value: unknown): Error {
  if (value instanceof Error) return value

  let stringified = "[Unable to stringify the thrown value]"
  try {
    stringified = JSON.stringify(value)
  } catch {}

  const error = new Error(`This value was thrown as is, not through an Error: ${stringified}`)
  return error
}

/**
 * Converts the given error into a BaseError. If err is already a BaseError it is returned as is. For other exceptions the error's message will be `base`, its status will be 500 and its code code will be unknown_error.
 *
 * @param err exception to be wrapped into an error.
 * @param base message to use when wrapping as a BaseError.
 * @returns a new BaseError, or the given error as it is if it was already a BaseError.
 */
export function handleError(err: unknown, base: string) {
  if (err instanceof Error) {
    if (err.message === AuthorizationError.description || err.message === "Permission denied") {
      return new AuthorizationError(err.message)
    }
  }

  const error = ensureError(err)

  if (err instanceof BaseError) {
    return err
  }

  // Customize error in case of permission denied
  let message = base

  const baseError = new UnknownError(message, {
    cause: error,
  })

  return baseError
}
