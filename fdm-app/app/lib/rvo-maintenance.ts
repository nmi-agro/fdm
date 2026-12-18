import { z } from "zod"

/** PostHog feature flag that announces maintenance of RVO services. */
export const RVO_MAINTENANCE_FLAG = "rvo_maintenance"

/**
 * RVO service that a feature of the app depends on, named as in the RVO connector:
 * - `edicrop`: EDI-Crop, used to fetch the fields of a farm.
 * - `ienr`: identification and registration of animals (I&R), used to fetch the animals of a
 *   farm.
 */
export type RvoService = "edicrop" | "ienr"

/** The names a window may use for a service, after `normalizeServiceName`. */
const SERVICE_NAMES: Record<RvoService, string[]> = {
  edicrop: ["edicrop"],
  // "I&R" normalizes to "ir"
  ienr: ["ienr", "ir"],
}

/** What the user can't fetch while a service is under maintenance. */
const SERVICE_SUBJECTS: Record<RvoService, string> = {
  edicrop: "percelen",
  ienr: "dieren",
}

/**
 * One maintenance window in the payload of the `rvo_maintenance` flag. Every key is optional:
 * - `services`: the RVO services under maintenance, such as `["edicrop"]` or `["ienr"]`. Leave it
 *   out for maintenance of all RVO services. Case, spaces, hyphens and `&` are ignored
 *   (`EDI-Crop` and `I&R` work).
 * - `start` and `end`: the window, as an ISO 8601 date-time. Give the UTC offset
 *   (`2026-12-19T08:00:00+01:00`); without it the time is read in the server's time zone.
 * - `message`: an extra sentence shown to the user, for example what RVO announced.
 */
const RvoMaintenanceWindowSchema = z.object({
  services: z.array(z.string()).optional(),
  start: z.string().optional(),
  end: z.string().optional(),
  message: z.string().trim().min(1).optional(),
})

/** The payload is a list of windows, or a single window. */
const RvoMaintenancePayloadSchema = z.union([
  z.array(RvoMaintenanceWindowSchema),
  RvoMaintenanceWindowSchema,
])

/** Maintenance of an RVO service, as shown to the user. */
export interface RvoMaintenance {
  /**
   * `active`: the service can't be used now. `scheduled`: maintenance starts later, the service
   * can still be used.
   */
  status: "active" | "scheduled"
  /** Start of the window as an ISO string, when known. */
  start: string | null
  /** End of the window as an ISO string, when known. */
  end: string | null
  /** Extra text from the flag payload. */
  message: string | null
}

function parseDate(value: string | undefined): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function normalizeServiceName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "")
}

/**
 * Works out whether an RVO service is under maintenance, from the `rvo_maintenance` flag.
 *
 * - Flag off: no maintenance.
 * - Flag on without a payload: maintenance of all services until the flag is turned off.
 * - Flag on with windows: only the windows that list the service, or list no services, count.
 *   A window is announced before `start`, active between `start` and `end`, and over after
 *   `end`. A missing `start` means "from now", a missing `end` "until the flag is turned off".
 *   When several windows count, an active one wins over a scheduled one; of the active ones the
 *   one that ends last is shown, of the scheduled ones the one that starts first.
 * - A payload that can't be read counts as maintenance of all services without a window, as
 *   the flag was turned on on purpose.
 *
 * @param enabled - Whether the flag is enabled for the user.
 * @param payload - The flag's payload, as PostHog returns it (parsed JSON or a JSON string).
 * @param service - The RVO service to check.
 * @param now - The current moment.
 * @returns The maintenance, or `null` when the service can be used as usual.
 */
export function resolveRvoMaintenance(
  enabled: boolean,
  payload: unknown,
  service: RvoService,
  now: Date,
): RvoMaintenance | null {
  if (!enabled) return null

  let raw = payload
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw)
    } catch {
      raw = undefined
    }
  }
  const parsed = RvoMaintenancePayloadSchema.safeParse(raw ?? {})
  if (!parsed.success) {
    return { status: "active", start: null, end: null, message: null }
  }

  const windows = (Array.isArray(parsed.data) ? parsed.data : [parsed.data])
    .filter(
      (window) =>
        window.services === undefined ||
        window.services.some((name) => SERVICE_NAMES[service].includes(normalizeServiceName(name))),
    )
    .map((window) => ({
      start: parseDate(window.start),
      end: parseDate(window.end),
      message: window.message ?? null,
    }))
    .filter((window) => !window.end || now < window.end)

  const active = windows.filter((window) => !window.start || window.start <= now)
  const scheduled = windows.filter((window) => window.start && now < window.start)
  // Active: the window that lasts longest, an open end first. Scheduled: the first to start.
  const [chosen] = active.length
    ? active.sort(
        (a, b) =>
          (b.end?.getTime() ?? Number.POSITIVE_INFINITY) -
          (a.end?.getTime() ?? Number.POSITIVE_INFINITY),
      )
    : scheduled.sort((a, b) => (a.start?.getTime() ?? 0) - (b.start?.getTime() ?? 0))
  if (!chosen) return null

  return {
    status: active.length ? "active" : "scheduled",
    start: chosen.start?.toISOString() ?? null,
    end: chosen.end?.toISOString() ?? null,
    message: chosen.message,
  }
}

const dateTimeFormat = new Intl.DateTimeFormat("nl-NL", {
  timeZone: "Europe/Amsterdam",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
})

const dayFormat = new Intl.DateTimeFormat("nl-NL", {
  timeZone: "Europe/Amsterdam",
  weekday: "long",
  day: "numeric",
  month: "long",
})

const timeFormat = new Intl.DateTimeFormat("nl-NL", {
  timeZone: "Europe/Amsterdam",
  hour: "2-digit",
  minute: "2-digit",
})

/**
 * Formats a moment of the maintenance window in Dutch, in Dutch time, for example
 * "zaterdag 19 december om 08:00".
 */
export function formatRvoMaintenanceMoment(iso: string): string {
  return dateTimeFormat.format(new Date(iso))
}

/** Formats a window, for example "op zaterdag 19 december van 08:00 tot 18:00". */
function formatRvoMaintenanceWindow(start: string, end: string): string {
  const startDay = dayFormat.format(new Date(start))
  if (startDay === dayFormat.format(new Date(end))) {
    return `op ${startDay} van ${timeFormat.format(new Date(start))} tot ${timeFormat.format(new Date(end))}`
  }
  return `van ${formatRvoMaintenanceMoment(start)} tot ${formatRvoMaintenanceMoment(end)}`
}

/**
 * Describes maintenance of an RVO service in one or two Dutch sentences, for the notice on the
 * pages that fetch fields or animals from RVO.
 *
 * @param maintenance - The maintenance, from `resolveRvoMaintenance`.
 * @param service - The service it is about; decides what can't be fetched. Defaults to `edicrop`.
 */
export function describeRvoMaintenance(
  maintenance: RvoMaintenance,
  service: RvoService = "edicrop",
): string {
  const { status, start, end } = maintenance
  const subject = SERVICE_SUBJECTS[service]
  let text: string
  if (status === "scheduled" && start) {
    text = end
      ? `Door onderhoud bij RVO kunt u ${formatRvoMaintenanceWindow(start, end)} geen ${subject} ophalen bij RVO.`
      : `Door onderhoud bij RVO kunt u vanaf ${formatRvoMaintenanceMoment(start)} tijdelijk geen ${subject} ophalen bij RVO.`
  } else if (end) {
    text = `Door onderhoud bij RVO kunt u tot ${formatRvoMaintenanceMoment(end)} geen ${subject} ophalen bij RVO.`
  } else {
    text = `Door onderhoud bij RVO kunt u op dit moment geen ${subject} ophalen bij RVO. Probeer het later opnieuw.`
  }
  return maintenance.message ? `${text} ${maintenance.message}` : text
}
