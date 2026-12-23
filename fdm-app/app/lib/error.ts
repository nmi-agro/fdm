import type { AppAmountUnit } from "@nmi-agro/fdm-core"
import * as Sentry from "@sentry/react-router"
import { customAlphabet } from "nanoid"
import {
  data,
  type ErrorResponse,
  isRouteErrorResponse,
  redirect,
  type UNSAFE_DataWithResponseInit,
} from "react-router"
import { dataWithError, dataWithWarning } from "remix-toast"
import { formatAppAmountMax } from "~/components/blocks/fertilizer-applications/formschema"
import { getApplicationAmountUnitLabel } from "~/components/blocks/fertilizer-applications/utils"
import { getDrainageRuleMessage, UNKNOWN_START_NOT_FIRST } from "~/lib/drainage-rules"

const customErrorAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ" // No lookalikes (0, 1, I, O, S, Z)
const errorIdSize = 8 // Number of characters in ID

export const createErrorId = customAlphabet(customErrorAlphabet, errorIdSize)

// Thrown by fdm-core's checkPermission for any resource the principal can't access, whether it
// exists or not. Shared here so route loaders that need to distinguish this specific failure
// (e.g. to keep the app shell up and show a friendly in-app message instead of throwing) don't
// duplicate the string.
export const PERMISSION_DENIED_MESSAGE = "Principal does not have permission to perform this action"

/** The message of fdm-core for a data request that does not exist or that a farm may not see. */
const DATA_REQUEST_NOT_FOUND = "Data request not found"

/**
 * Checks whether an error is a 404 or 405 created by React Router itself, i.e. the request did
 * not match any route or used an unsupported method (e.g. `OPTIONS`, or `POST` to a route without
 * an `action`). The app's own UI never makes these requests, so in practice they come from bots
 * and scanners and should not be reported as errors.
 *
 * 404/405 responses thrown on purpose by loaders/actions are not internal and return `false`.
 *
 * @param error - The value passed to React Router's `handleError`.
 * @returns `true` if the error is an internal React Router 404/405 response.
 */
export function isInternalRouterNoise(error: unknown): error is ErrorResponse {
  return (
    isRouteErrorResponse(error) &&
    (error.status === 404 || error.status === 405) &&
    // `internal` is private in the `ErrorResponseImpl` type but set at runtime
    "internal" in error &&
    error.internal === true
  )
}

/** A single form field that failed schema validation. */
export interface FormValidationIssue {
  /** Dot-separated path of the field, e.g. `"b_lu_start"`. */
  path: string
  /** Validation message for the field. */
  message: string
}

/**
 * Thrown by `extractFormValuesFromRequest` when the submitted form does not match its schema.
 *
 * `handleActionError` returns the `issues` as `validationErrors` in the action data so a route can
 * show them next to the fields. Other errors never expose their message to the browser.
 */
export class FormValidationError extends Error {
  readonly issues: FormValidationIssue[]

  constructor(issues: FormValidationIssue[]) {
    super(JSON.stringify(issues))
    this.name = "FormValidationError"
    this.issues = issues
  }
}

/**
 * Turns validation issues into the nested `errors` object that react-hook-form (and so
 * `useRemixForm`, which reads `errors` from the action data) shows next to the fields:
 * `{ "a.b": msg }` becomes `{ a: { b: { type: "server", message: msg } } }`. The first issue of a
 * field wins. An issue without a path (a rule over the whole form) is left out; the toast shows it.
 *
 * Only own properties are read and every key is written as an own property, so a path such as
 * `__proto__.x` or `constructor` stays inside the result and never reaches a shared prototype.
 *
 * @param issues - The issues of a {@link FormValidationError}.
 * @returns The field errors, keyed by field name.
 */
export function toFieldErrors(issues: FormValidationIssue[]): Record<string, unknown> {
  const setOwn = (node: Record<string, unknown>, key: string, value: unknown) =>
    Object.defineProperty(node, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true,
    })

  const errors: Record<string, unknown> = {}
  for (const { path, message } of issues) {
    if (!path) continue
    const keys = path.split(".")
    let node = errors
    for (const key of keys.slice(0, -1)) {
      const next = Object.hasOwn(node, key) ? node[key] : undefined
      if (typeof next === "object" && next !== null) {
        node = next as Record<string, unknown>
      } else {
        const child: Record<string, unknown> = {}
        setOwn(node, key, child)
        node = child
      }
    }
    const last = keys[keys.length - 1]
    if (!Object.hasOwn(node, last)) setOwn(node, last, { type: "server", message })
  }
  return errors
}

/**
 * Extracts `{ status, statusText }` from a thrown/returned route error, if it has one.
 *
 * Route modules in this codebase almost always use `throw data(message, { status, statusText })`
 * rather than `throw new Response(...)`. `data()` returns a `DataWithResponseInit` instance whose
 * `status`/`statusText` live under `.init`, NOT as direct properties — so a naive
 * `"status" in error` check (which only matches a real `Response`) silently fails for it, and the
 * error falls through to the generic 500 branch below regardless of the status it was thrown
 * with. This helper checks both shapes so callers don't need to know which one they're dealing
 * with.
 */
function getThrownStatus(
  error: unknown,
): { status: number; statusText: string | undefined } | null {
  if (typeof error !== "object" || error === null) return null

  // `data(value, init)` — status/statusText live under `.init`.
  if (
    "type" in error &&
    error.type === "DataWithResponseInit" &&
    "init" in error &&
    typeof error.init === "object" &&
    error.init !== null &&
    "status" in error.init &&
    typeof error.init.status === "number"
  ) {
    const statusText =
      "statusText" in error.init && typeof error.init.statusText === "string"
        ? error.init.statusText
        : undefined
    return { status: error.init.status, statusText }
  }

  // A real thrown `Response` (or Response-like object) — status/statusText are direct properties.
  if ("status" in error && typeof error.status === "number") {
    const statusText =
      "statusText" in error && typeof error.statusText === "string" ? error.statusText : undefined
    return { status: error.status, statusText }
  }

  // better-auth's `APIError` (from the `better-call` package) uses `.status` for a string enum
  // key (e.g. "BAD_REQUEST") and keeps the numeric HTTP status under `.statusCode` instead, so the
  // checks above never match it and it would otherwise fall through to the generic 500 branch.
  if ("statusCode" in error && typeof error.statusCode === "number") {
    const statusText =
      "status" in error && typeof error.status === "string" ? error.status : undefined
    return { status: error.statusCode, statusText }
  }

  return null
}

/**
 * Extracts a human-readable error message from any thrown value.
 *
 * React Router loaders/actions can throw `Response` objects (e.g. via
 * `throw new Response("msg", { status: 400 })`). These are valid `Error`
 * values in a try/catch, but `.message` is `undefined` on them — only `.text()`
 * returns the body string. This helper handles all three cases:
 *   1. `Response` → await `.text()`, fallback to `HTTP <status>`
 *   2. `Error`    → `.message`
 *   3. anything   → `String(e)`
 */
export async function extractErrorMessage(e: unknown): Promise<string> {
  if (e instanceof Response) {
    try {
      return (await e.text()) || `HTTP ${e.status}`
    } catch {
      return `HTTP ${e.status}`
    }
  }
  if (e instanceof Error) return e.message
  return String(e)
}

function toSafeLogValue(value: unknown): unknown {
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack }
  }
  try {
    return JSON.parse(JSON.stringify(value))
  } catch {
    try {
      return String(value)
    } catch {
      return "[unserializable]"
    }
  }
}

let reportErrorListener: (() => void) | undefined

/**
 * Registers a function that {@link reportError} calls on every report. The server uses it to
 * remember that the current request already reported its error, so that a 5xx response is not
 * reported a second time (see `error-reporting.server.ts`).
 *
 * @param listener - Called on every report; `undefined` removes the listener.
 */
export function setReportErrorListener(listener: (() => void) | undefined): void {
  reportErrorListener = listener
}

/**
 * Logs an unexpected error and sends it to Sentry, tagged with a short error id that the user can
 * quote to support. Only use it for errors that need a fix: expected outcomes such as a denied
 * permission, invalid input or a failed check are 4xx and are not reported.
 *
 * @param error - The caught value.
 * @param tags - Sentry tags, such as `scope`.
 * @param context - Extra data for the log line and the Sentry event. No secrets or personal data.
 * @param fingerprint - How Sentry groups the event into issues, when grouping by stack trace would
 *   lump different problems together. No ids or other parameter values.
 * @returns The error id, formatted as `XXXX-XXXX`.
 */
export function reportError(
  error: unknown,
  tags: Record<string, string> = {},
  context?: Record<string, unknown>,
  fingerprint?: string[],
): string {
  reportErrorListener?.()

  const errorId =
    createErrorId()
      .match(/.{1,4}/g)
      ?.join("-") || createErrorId() // Format as XXXX-XXXX

  try {
    console.error(`Error (code: ${errorId}):`, error, context ?? "")
  } catch {
    const safeError = toSafeLogValue(error)
    const safeContext = toSafeLogValue(context ?? "")
    try {
      console.error(`Error (code: ${errorId}):`, safeError, safeContext)
    } catch {}
  }

  if (Sentry.getClient()) {
    Sentry.captureException(error, {
      tags: {
        ...tags,
        error_id: errorId,
      },
      extra: {
        ...context,
        errorId: errorId,
      },
      fingerprint,
    })
  }

  return errorId
}

export function handleLoaderError(error: unknown) {
  // Handle 'data' thrown errors (and real thrown `Response` objects)
  const thrownStatus = getThrownStatus(error)
  if (thrownStatus) {
    const { status, statusText } = thrownStatus
    console.warn(`Loader error: ${status} - ${statusText}`, error)

    // Customize the user-facing message based on the status code
    let userMessage: string
    let errorId: string | undefined
    switch (status) {
      case 400:
        userMessage = statusText ?? "Ongeldige waarde"
        break
      case 401:
        return redirect("/signin")
      case 403:
        userMessage = "U heeft geen rechten om deze actie uit te voeren."
        break
      case 404:
        userMessage = "De gevraagde data kon niet worden gevonden."
        break
      // case 500:
      default: {
        errorId = reportError(error, { scope: "loader" })
        userMessage = `Er is een onverwachte fout opgetreden. Probeer het later opnieuw of neem contact op met Ondersteuning en meldt de volgende foutcode: ${errorId}.`
        break
      }
    }
    return data(
      {
        warning: userMessage,
        errorId,
      },
      { status, statusText: userMessage },
    )
  }

  // Permission denied error
  if (containsErrorMessage(error, PERMISSION_DENIED_MESSAGE)) {
    console.warn("Permission denied: ", error)
    const userMessage = "U heeft helaas geen rechten om dit te doen."
    return data({ warning: userMessage }, { status: 403, statusText: userMessage })
  }

  // Missing or invalid parameters errors
  if (
    error instanceof Error &&
    (error.message.startsWith("missing: ") || error.message.startsWith("invalid: "))
  ) {
    console.warn(error.message, error)
    const userMessage = "Ongeldige waarde"
    return data({ warning: userMessage }, { status: 400, statusText: userMessage })
  }
  // Not found errors; a data request that a farm may not see is "not found" too
  if (
    (error instanceof Error && error.message.startsWith("not found")) ||
    containsErrorMessage(error, DATA_REQUEST_NOT_FOUND)
  ) {
    console.warn("Not found:", error)
    const userMessage = "Pagina is niet gevonden"
    return data({ warning: userMessage }, { status: 404, statusText: userMessage })
  }

  // All other errors — reportError handles logging and Sentry capture
  const errorId = reportError(error, {
    scope: "loader",
  })

  const userMessage = `Er is helaas iets fout gegaan. Probeer het later opnieuw of neem contact op met Ondersteuning en meldt de volgende foutcode: ${errorId}.`
  return data(
    {
      warning: userMessage,
      errorId,
    },
    {
      status: 500,
      statusText: userMessage,
    },
  )
}

/**
 * Recursively checks whether an error or any error in its cause chain
 * contains the given substring in its message.
 */
export function containsErrorMessage(error: unknown, message: string): boolean {
  if (!(error instanceof Error)) return false
  if (error.message.includes(message)) return true
  return containsErrorMessage(error.cause, message)
}

/**
 * Whether the error or one of its causes has a message that matches a pattern. Anchor the
 * pattern (`^…$`), so it matches one whole message and a value inside another message cannot
 * make it match.
 *
 * @param error - The caught value.
 * @param pattern - The pattern a single message must match.
 * @returns `true` when a message in the cause chain matches.
 */
export function matchesErrorMessage(error: unknown, pattern: RegExp): boolean {
  if (!(error instanceof Error)) return false
  if (pattern.test(error.message)) return true
  return matchesErrorMessage(error.cause, pattern)
}

/**
 * Checks whether fdm-core refused to add or update a measure because the same measure already
 * runs on that field in an overlapping period.
 *
 * @param error - The caught value.
 * @returns `true` if the error (or one of its causes) is the overlap validation of a measure.
 */
export function isMeasureOverlapError(error: unknown): boolean {
  return containsErrorMessage(
    error,
    "already exists for this field with an overlapping time window",
  )
}

/**
 * Builds the response for a cultivation that fdm-core refused because the field already has the
 * same crop with the same sowing date. `CultivationAddForm` shows the message at the crop field.
 *
 * @param error - The caught value.
 * @returns A 400 response with `errors` per form field, or `undefined` for any other error.
 */
export function getDuplicateCultivationResponse(error: unknown) {
  if (!matchesErrorMessage(error, /Cultivation already exists$/)) return undefined
  return data(
    {
      errors: {
        b_lu_catalogue: {
          type: "server",
          message: "Dit gewas is al toegevoegd met deze zaaidatum.",
        },
      },
    },
    { status: 400 },
  )
}

/**
 * Checks whether a drainage record was refused because the field already has one there: a
 * drainage in the same period, an onderbemaling status on the same date, or an earlier drainage
 * when the start date was left empty.
 *
 * @param error - The caught value.
 * @returns `true` if the error (or one of its causes) is one of those two conflicts.
 */
export function isDrainageFieldConflict(error: unknown): boolean {
  return (
    containsErrorMessage(error, "already has a drainage in this period") ||
    containsErrorMessage(error, "already has an onderbemaling status on this date") ||
    needsDrainageStartDate(error)
  )
}

/**
 * Checks whether a drainage was refused because it was added without a start date to a field
 * that had an earlier drainage.
 *
 * @param error - The caught value.
 * @returns `true` if the error (or one of its causes) says so.
 */
export function needsDrainageStartDate(error: unknown): boolean {
  return containsErrorMessage(error, UNKNOWN_START_NOT_FIRST)
}

/**
 * Returns the first error in the cause chain (the error itself included) with the given `name`.
 *
 * @param error - The caught value.
 * @param name - The error name to look for, e.g. `"AppAmountOutOfRangeError"`.
 * @returns The matching error, or `undefined` when there is none.
 */
export function findErrorByName(error: unknown, name: string): Error | undefined {
  if (!(error instanceof Error)) return undefined
  if (error.name === name) return error
  return findErrorByName(error.cause, name)
}

/**
 * Builds the Dutch message for an applied amount that fdm-core rejected. Shows the maximum in
 * the unit of the fertilizer when the error carries it, otherwise in kg/ha.
 *
 * @param error - The `AppAmountOutOfRangeError` from fdm-core.
 * @returns The message for the user.
 */
export function getAppAmountOutOfRangeMessage(error: Error): string {
  const details = error as Error & {
    p_app_amount_unit?: AppAmountUnit
    p_app_amount_display_max?: number | null
    p_name_nl?: string | null
  }
  const unit = details.p_app_amount_unit
  const max = details.p_app_amount_display_max
  const limit =
    unit && typeof max === "number"
      ? `${formatAppAmountMax(max)} ${getApplicationAmountUnitLabel(unit)}`
      : "100.000 kg/ha"
  const subject = details.p_name_nl ? `De hoeveelheid van ${details.p_name_nl}` : "De hoeveelheid"
  return `${subject} moet groter zijn dan 0 en mag niet groter zijn dan ${limit}. Controleer de ingevoerde hoeveelheid.`
}

/**
 * Checks whether a caught value is a `remix-toast` response that already carries a toast, rather
 * than an error.
 *
 * `extractFormValuesFromRequest` throws the already-resolved result of `handleActionError` when
 * form validation fails. `handleActionError` uses this check to return such a response as-is, so
 * it is not reported a second time and its toast is not replaced with a generic one; an action's
 * `catch` can pass every caught value to `handleActionError` without checking first.
 *
 * Plain `data(message, { status })` responses thrown on purpose have no toast cookie and return
 * `false`, so `handleActionError` still gives them a user-facing toast.
 *
 * @param error - The value caught in a route action.
 * @returns `true` if the value is a `DataWithResponseInit` that sets the toast session cookie.
 */
export function isToastResponse(error: unknown): error is UNSAFE_DataWithResponseInit<unknown> {
  if (
    typeof error !== "object" ||
    error === null ||
    !("type" in error) ||
    error.type !== "DataWithResponseInit" ||
    !("init" in error) ||
    typeof error.init !== "object" ||
    error.init === null ||
    !("headers" in error.init)
  ) {
    return false
  }
  try {
    const headers = new Headers(error.init.headers as HeadersInit)
    return headers.getSetCookie().some((cookie) => cookie.startsWith("toast-session="))
  } catch {
    return false
  }
}

/**
 * Handles an error thrown/caught inside a route `action`, returning a toast-bearing response for
 * expected failures (permission denied, validation, not found), or a generic error toast for
 * anything else.
 *
 * Always use `return handleActionError(error)` — never `throw` it. The `dataWithWarning` /
 * `dataWithError` responses this produces are meant to keep the user on the same page with a
 * toast notification (and any inline, action-data-driven UI still rendering), not to trigger the
 * route's `ErrorBoundary`. Throwing it instead would replace the whole page with the generic
 * error/no-access screen and the user would never see the toast.
 *
 * This function is `async` because several branches delegate to `remix-toast`'s
 * `dataWithWarning` / `dataWithError` (which read/write a flash-message cookie and are themselves
 * `async`) — but callers don't need to `await` it themselves: returning a `Promise` from an
 * `async` action function is automatically awaited by the caller.
 */
export async function handleActionError(error: unknown) {
  // Already handled: a response that carries its toast (such as the one thrown by
  // `extractFormValuesFromRequest`) is returned unchanged, so it is not reported or replaced again.
  if (isToastResponse(error)) return error as Awaited<ReturnType<typeof dataWithWarning<null>>>

  // Validation: the submitted form does not match its schema. Expected input error, not reported.
  if (error instanceof FormValidationError) {
    console.warn("Form validation failed:", error.issues)
    const userMessage =
      "Ongeldige invoergegevens. Controleer de ingevoerde gegevens en probeer het opnieuw."
    return dataWithWarning(
      {
        warning: userMessage,
        validationErrors: error.issues,
        errors: toFieldErrors(error.issues),
      },
      userMessage,
      { status: 400 },
    )
  }

  // Spam prevention: inviter exceeded hourly limit
  if (containsErrorMessage(error, "Rate limit exceeded")) {
    console.warn("Invitation rate limit hit:", error)
    return dataWithWarning(
      null,
      "Je hebt te veel uitnodigingen verstuurd in het afgelopen uur. Wacht even en probeer het later opnieuw.",
    )
  }

  // Spam prevention: target already has too many pending invitations
  if (containsErrorMessage(error, "too many pending invitations")) {
    console.warn("Invitation pending cap hit:", error)
    return dataWithWarning(
      null,
      "Deze persoon heeft al te veel openstaande uitnodigingen. Probeer het later opnieuw.",
    )
  }

  // Validation: farm must always have at least one owner
  if (containsErrorMessage(error, "Farm should have at least 1 owner")) {
    console.warn("Last owner role change blocked:", error)
    return dataWithWarning(
      null,
      "Een bedrijf moet minimaal één eigenaar hebben. Wijs eerst een andere eigenaar aan voordat je deze rol wijzigt.",
    )
  }

  // Validation: animal sex or species incompatible with category
  if (containsErrorMessage(error, "is not allowed for category")) {
    console.warn("Animal sex incompatible with category:", error)
    return dataWithWarning(
      null,
      "Het geslacht kan niet worden gewijzigd omdat dit dier is ingedeeld (of ingedeeld is geweest) in een koppel/categorie die dit geslacht niet toestaat.",
    )
  }

  if (containsErrorMessage(error, "does not match category")) {
    console.warn("Animal species incompatible with category:", error)
    return dataWithWarning(null, "De diersoort komt niet overeen met de categorie van de koppel.")
  }

  // Validation: a move to a category the animal can't become (checked before the general case,
  // whose text it contains)
  if (containsErrorMessage(error, "Animal of sex") && containsErrorMessage(error, "cannot move")) {
    console.warn("Animal sex cannot make this category move:", error)
    return dataWithWarning(
      null,
      "Een dier van dit geslacht kan niet naar de diercategorie van deze koppel.",
    )
  }

  if (containsErrorMessage(error, "cannot move from category")) {
    console.warn("Animal category move not possible:", error)
    return dataWithWarning(
      null,
      "Een dier kan niet naar de diercategorie van deze koppel. Een dier gaat alleen naar een koppel van dezelfde diercategorie of van een volgende levensfase van dezelfde diersoort.",
    )
  }

  if (containsErrorMessage(error, "has not started yet") && containsErrorMessage(error, "Herd")) {
    console.warn("Herd not started on the date of the move:", error)
    return dataWithWarning(null, "Deze koppel is op die datum nog niet begonnen.")
  }

  if (containsErrorMessage(error, "has already ended") && containsErrorMessage(error, "Herd")) {
    console.warn("Herd ended before the date of the move:", error)
    return dataWithWarning(null, "Deze koppel is op die datum al beëindigd.")
  }

  if (containsErrorMessage(error, "Animal already belongs to herd")) {
    console.warn("Animal already in the target herd:", error)
    return dataWithWarning(null, "Dit dier zit al in deze koppel.")
  }

  // Validation: the count was changed elsewhere since the page was loaded (checked by fdm-core)
  if (containsErrorMessage(error, "Number of animals in the herd has changed")) {
    console.warn("Herd count changed since it was loaded:", error)
    return dataWithWarning(
      null,
      "Het aantal dieren is intussen gewijzigd. Laad de pagina opnieuw en pas het aantal dan aan.",
    )
  }

  // Validation: grazing hours and grazing zones (checked by fdm-core, also for clients that skip
  // the checks of the app)
  if (containsErrorMessage(error, "Invalid grazing hours")) {
    console.warn("Invalid grazing hours:", error)
    return dataWithWarning(null, "Kies meer dan 0 en hoogstens 24 uur per dag.")
  }

  if (
    containsErrorMessage(error, "l_grazing_geometry_zone") &&
    (containsErrorMessage(error, "contains an invalid") ||
      containsErrorMessage(error, "must have WGS84 coordinates") ||
      containsErrorMessage(error, "must be a Polygon or MultiPolygon"))
  ) {
    console.warn("Invalid grazing zone:", error)
    return dataWithWarning(null, "Ongeldige zone. Teken de zone opnieuw.")
  }

  // Validation: life number and work number of an animal (checked by fdm-core). The patterns
  // match one whole message, so the number in it cannot make another message match.
  if (
    matchesErrorMessage(error, /^Life number .+ has an invalid check digit$/) ||
    matchesErrorMessage(error, /^Life number .+ is not a valid Dutch cattle life number$/)
  ) {
    console.warn("Invalid life number:", error)
    return dataWithWarning(
      null,
      "Dit levensnummer klopt niet. Controleer de cijfers op het oormerk: een Nederlands levensnummer heeft 9 of 12 cijfers.",
    )
  }

  if (matchesErrorMessage(error, /^Work number .+ is already used by another animal on farm .+$/)) {
    console.warn("Work number in use:", error)
    return dataWithWarning(
      null,
      "Een ander dier op dit bedrijf heeft dit werknummer al. Kies een ander werknummer.",
    )
  }

  if (matchesErrorMessage(error, /^Life number .+ is already used by another animal on farm .+$/)) {
    console.warn("Life number in use:", error)
    return dataWithWarning(null, "Een ander dier op dit bedrijf heeft dit levensnummer al.")
  }

  // Validation: a herd grazes at most 24 hours a day in total (checked by fdm-core)
  if (containsErrorMessage(error, "exceed 24 hours on a day")) {
    console.warn("Grazing hours of the herd exceed 24 hours on a day:", error)
    return dataWithWarning(
      null,
      "Deze koppel komt op een dag boven 24 uur beweiden, samen met de beweiding die al is vastgelegd. Pas de uren of de datum aan.",
    )
  }

  // Validation: every grazing has a last day (checked by fdm-core)
  if (containsErrorMessage(error, "needs an end date")) {
    console.warn("Grazing without an end date:", error)
    return dataWithWarning(null, "Kies de laatste dag van de beweiding.")
  }

  // Validation: a grazing lies on grassland on every day (checked by fdm-core)
  if (containsErrorMessage(error, "no grassland on every day of the grazing")) {
    console.warn("Grazing on days without grassland:", error)
    return dataWithWarning(
      null,
      "Op een deel van die dagen staat er geen grasland op dit perceel. Pas de datum aan of leg eerst het grasland vast als gewas.",
    )
  }

  // Validation: a grazing lies within the period of its herd (checked by fdm-core)
  if (containsErrorMessage(error, "outside the period of the herd")) {
    console.warn("Grazing outside the period of its herd:", error)
    return dataWithWarning(
      null,
      "Deze koppel liep op een deel van die dagen nog niet of niet meer. Pas de datum aan of kies een andere koppel.",
    )
  }

  // Validation: an animal's assignment stays within its herd and after its arrival
  if (containsErrorMessage(error, "cannot extend beyond the end of its herd")) {
    console.warn("Animal assignment beyond the end of its herd:", error)
    return dataWithWarning(
      null,
      "De koppel van dit dier is op die datum al beëindigd. Kies een eerdere afvoerdatum.",
    )
  }
  if (containsErrorMessage(error, "cannot start before the animal arrived")) {
    console.warn("Assignment before the animal arrived:", error)
    return dataWithWarning(null, "Het dier was op die datum nog niet op het bedrijf.")
  }

  // Validation: every grazing is on a field (checked by fdm-core)
  if (containsErrorMessage(error, "A grazing needs a field")) {
    console.warn("Grazing without a field:", error)
    return dataWithWarning(null, "Kies een perceel voor de beweiding.")
  }

  // Validation: rules for shared reports (checked by fdm-core)
  const reportSharingMessages: [string, string][] = [
    [
      "Report is shared; withdraw it first",
      "Dit rapport is gedeeld. Trek het eerst in bij alle organisaties en verwijder het daarna.",
    ],
    [
      "A newer report of this type and year is shared with this organization",
      "Deze organisatie heeft al een nieuwer rapport van dit soort en teeltjaar.",
    ],
    [
      "Report is already shared with this organization",
      "Dit rapport is al gedeeld met deze organisatie.",
    ],
    [
      "Reports can only be shared with an organization",
      "Een rapport kan alleen met een organisatie worden gedeeld.",
    ],
    [
      "Report is not shared with this organization",
      "Dit rapport is niet (meer) gedeeld met deze organisatie.",
    ],
    ["Report not found", "Dit rapport bestaat niet (meer)."],
  ]
  for (const [message, dutch] of reportSharingMessages) {
    if (containsErrorMessage(error, message)) {
      return dataWithWarning(null, dutch)
    }
  }

  // Validation: rules for data requests (checked by fdm-core)
  const dataRequestMessages: [string, string][] = [
    [DATA_REQUEST_NOT_FOUND, "Deze uitvraag bestaat niet of is niet voor dit bedrijf."],
    [
      "Only verified organizations can place data requests",
      "Alleen geverifieerde organisaties kunnen een uitvraag plaatsen.",
    ],
    [
      "The organization already has a data request for this report type in",
      "Uw organisatie heeft al een uitvraag voor dit soort rapport in een van deze jaren. Kies andere jaren of wijzig de bestaande uitvraag.",
    ],
    [
      "The end date of access must be after the deadline",
      "Het einde van de toegang moet na de deadline liggen.",
    ],
    ["A KvK number has 8 digits", "Een KvK-nummer bestaat uit 8 cijfers."],
    [
      "Only the matching fields needs a region or crop criterion",
      "Alleen passende percelen kiest u met een gebied, gewassen of gewasgroepen.",
    ],
    ["A data request asks for years up to and including next year", "Kies geldige jaren."],
    ["b_request_title: the title is empty", "Vul een titel in."],
    [
      "An approved data request only changes",
      "Van een goedgekeurde uitvraag kunt u alleen de titel en de uitnodigingslink wijzigen.",
    ],
    ["An ended data request cannot change", "Een beëindigde uitvraag kunt u niet meer wijzigen."],
    [
      "Only an approved data request can be ended",
      "Alleen een goedgekeurde uitvraag kan worden beëindigd.",
    ],
    ["The farm already takes part in this data request", "Dit bedrijf neemt al deel."],
    ["The farm does not take part in this data request", "Dit bedrijf neemt niet (meer) deel."],
    [
      "The farm takes or took part in this data request",
      "Dit bedrijf neemt of nam deel aan deze uitvraag.",
    ],
    ["The farm does not fit the data request", "Dit bedrijf hoort niet bij de doelgroep."],
    [
      "This data request has ended",
      "Deze uitvraag is beëindigd; er kan niets meer worden ingediend.",
    ],
    ["This data request is closed", "Deze uitvraag is gesloten: de toegang is geëindigd."],
    [
      "The end date of access of this data request has passed",
      "De toegang van deze uitvraag is geëindigd; er kan niets meer worden ingediend.",
    ],
    [
      "The data request does not ask for this report",
      "De uitvraag vraagt niet om dit rapport. Kies een rapport van het gevraagde soort en jaar.",
    ],
    [
      "The data request asks for a report of only the matching fields",
      "De uitvraag vraagt om een rapport van alleen de passende percelen. Maak het rapport bij de uitvraag.",
    ],
    [
      "The data request asks for a report of the whole farm",
      "De uitvraag vraagt om een rapport van het hele bedrijf.",
    ],
    ["The report is not a report of this farm", "Dit rapport hoort niet bij dit bedrijf."],
    // Last: the specific validation messages above name what is wrong
    ["Invalid data request", "Controleer de gegevens van de uitvraag."],
  ]
  for (const [message, dutch] of dataRequestMessages) {
    if (containsErrorMessage(error, message)) {
      // Refused, not saved: a 400 with the reason as toast
      return dataWithWarning(null, dutch, { status: 400 })
    }
  }

  // Validation: an organization only accepts the farm roles its admins chose (checked by fdm-core)
  if (containsErrorMessage(error, "Organization does not accept this farm role")) {
    console.warn("Farm role not accepted by the organization:", error)
    return dataWithWarning(
      null,
      "Deze organisatie neemt deze rol niet (meer) aan. Kies een andere rol, of laat de organisatie de rol aanzetten bij Instellingen > Toegang van bedrijven.",
    )
  }

  // Validation: the same measure already runs on the field in an overlapping period
  if (isMeasureOverlapError(error)) {
    console.warn("Overlapping measure refused:", error)
    return dataWithWarning(
      null,
      "Deze maatregel loopt al op dit perceel in (een deel van) deze periode. Pas de bestaande maatregel aan of kies een andere periode.",
      { status: 400 },
    )
  }

  // Validation: the measure is not available on the chosen start date (checked by fdm-core)
  if (findErrorByName(error, "MeasureNotAvailableError")) {
    console.warn("Measure not available on the start date:", error)
    return dataWithWarning(
      null,
      "Deze maatregel is niet beschikbaar op de gekozen startdatum. Kies een startdatum waarop de maatregel beschikbaar is, of een andere maatregel.",
      { status: 400 },
    )
  }

  // Validation: applied amount of a fertilizer application out of range (checked by fdm-core)
  const amountError = findErrorByName(error, "AppAmountOutOfRangeError")
  if (amountError) {
    console.warn("Fertilizer application amount out of range:", error)
    const userMessage = getAppAmountOutOfRangeMessage(amountError)
    return dataWithWarning({ warning: userMessage }, userMessage, { status: 400 })
  }

  // Validation: a change that breaks a rule of the drainage data model (checked by fdm-core)
  const drainageRuleError = findErrorByName(error, "DrainageRuleError")
  if (drainageRuleError) {
    console.warn("Drainage rule broken:", error)
    const userMessage = getDrainageRuleMessage(drainageRuleError.message)
    return dataWithWarning({ warning: userMessage }, userMessage, { status: 400 })
  }

  // Handle 'data' thrown errors (and real thrown `Response` objects)
  const thrownStatus = getThrownStatus(error)
  if (thrownStatus) {
    const { status, statusText } = thrownStatus
    console.warn(`Action error: ${status} - ${statusText}`, error)

    let userMessage: string
    let dataStatus: "error" | "warning"
    let errorId: string | undefined
    switch (status) {
      case 400:
        userMessage =
          "Ongeldige invoergegevens. Controleer de ingevoerde gegevens en probeer het opnieuw."
        dataStatus = "warning"
        break
      case 401:
        return redirect("/signin")
      case 403:
        userMessage = "U heeft geen rechten om deze actie uit te voeren."
        dataStatus = "warning"
        break
      case 404:
        userMessage = "De gevraagde data kon niet worden gevonden."
        dataStatus = "warning"
        break
      case 405:
        userMessage = "Deze actie is niet toegestaan."
        dataStatus = "warning"
        break
      // case 500:
      default: {
        errorId = reportError(error, { scope: "action" })
        userMessage = `Er is een onverwachte fout opgetreden. Probeer het later opnieuw of neem contact op met Ondersteuning en meldt de volgende foutcode: ${errorId}.`
        dataStatus = "error"
        break
      }
    }
    if (dataStatus === "warning") {
      return dataWithWarning({ warning: userMessage }, userMessage, { status })
    }
    return dataWithError({ warning: userMessage, errorId }, userMessage, { status })
  }

  // Permission denied error
  if (containsErrorMessage(error, PERMISSION_DENIED_MESSAGE)) {
    console.warn("Permission denied: ", error)
    const userMessage = "U heeft helaas geen rechten om dit te doen."
    // The status goes both in the toast (read by the root for analytics) and on the response.
    return dataWithWarning(
      { warning: userMessage },
      { message: userMessage, status: 403 },
      { status: 403 },
    )
  }

  if (
    error instanceof Error &&
    (error.message.startsWith("missing: ") || error.message.startsWith("invalid: "))
  ) {
    console.warn(error.message, error)
    const errorId = reportError(error, { scope: "action" })
    const userMessage = `Er is helaas iets misgegaan. Vernieuw de pagina en probeer het opnieuw. Blijft dit gebeuren, neem dan contact op met Ondersteuning en meld de volgende foutcode: ${errorId}.`
    return dataWithError(
      { warning: userMessage, errorId },
      { message: userMessage, status: 400, errorId },
      { status: 400 },
    )
  }

  // All other errors — reportError handles logging and Sentry capture. The error message stays
  // server-side (logs and Sentry, findable by the error code); only form validation issues are
  // returned to the browser so the route can show them next to the fields.
  const errorId = reportError(error, {
    scope: "action",
  })
  const userMessage = `Er is helaas iets fout gegaan. Probeer het later opnieuw of neem contact op met Ondersteuning en meldt de volgende foutcode: ${errorId}.`
  return dataWithError(
    {
      warning: userMessage,
      errorId,
    },
    userMessage,
    { status: 500 },
  )
}
