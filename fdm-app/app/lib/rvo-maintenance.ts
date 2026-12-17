import { z } from "zod"

/** PostHog feature flag that announces maintenance of the RVO fields service. */
export const RVO_MAINTENANCE_FLAG = "rvo_maintenance"

/**
 * Payload of the `rvo_maintenance` flag. Every key is optional:
 * - `start` and `end`: the maintenance window, as an ISO 8601 date-time. Give the UTC offset
 *   (`2026-12-19T08:00:00+01:00`); without it the time is read in the server's time zone.
 * - `message`: an extra sentence shown to the user, for example what RVO announced.
 */
const RvoMaintenancePayloadSchema = z.object({
  start: z.string().optional(),
  end: z.string().optional(),
  message: z.string().trim().min(1).optional(),
})

/** Maintenance of the RVO fields service, as shown to the user. */
export interface RvoMaintenance {
  /**
   * `active`: fields can't be fetched from RVO now. `scheduled`: maintenance starts later, fields
   * can still be fetched.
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

/**
 * Works out whether fetching fields from RVO is under maintenance, from the `rvo_maintenance`
 * flag.
 *
 * - Flag off: no maintenance.
 * - Flag on without a window: maintenance until the flag is turned off.
 * - Flag on with a window: maintenance between `start` and `end`, announced before `start`, and
 *   over after `end`. A missing `start` means "from now", a missing `end` "until the flag is
 *   turned off".
 * - A payload that can't be read counts as maintenance without a window, as the flag was turned
 *   on on purpose.
 *
 * @param enabled - Whether the flag is enabled for the user.
 * @param payload - The flag's payload, as PostHog returns it (parsed JSON or a JSON string).
 * @param now - The current moment.
 * @returns The maintenance, or `null` when fields can be fetched as usual.
 */
export function resolveRvoMaintenance(
  enabled: boolean,
  payload: unknown,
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

  const start = parseDate(parsed.data.start)
  const end = parseDate(parsed.data.end)
  const message = parsed.data.message ?? null

  if (end && now >= end) return null

  return {
    status: start && now < start ? "scheduled" : "active",
    start: start?.toISOString() ?? null,
    end: end?.toISOString() ?? null,
    message,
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
 * Describes the maintenance in one or two Dutch sentences, for the notice on the RVO import pages.
 */
export function describeRvoMaintenance(maintenance: RvoMaintenance): string {
  const { status, start, end } = maintenance
  let text: string
  if (status === "scheduled" && start) {
    text = end
      ? `Door onderhoud bij RVO kunt u ${formatRvoMaintenanceWindow(start, end)} geen percelen ophalen bij RVO.`
      : `Door onderhoud bij RVO kunt u vanaf ${formatRvoMaintenanceMoment(start)} tijdelijk geen percelen ophalen bij RVO.`
  } else if (end) {
    text = `Door onderhoud bij RVO kunt u tot ${formatRvoMaintenanceMoment(end)} geen percelen ophalen bij RVO.`
  } else {
    text =
      "Door onderhoud bij RVO kunt u op dit moment geen percelen ophalen bij RVO. Probeer het later opnieuw."
  }
  return maintenance.message ? `${text} ${maintenance.message}` : text
}
