import type { PortalImportFarmDetailsInput } from "./farm-details"

/** The kinds of farm data that the import reports on to the user, in the order they are shown. */
export const PORTAL_IMPORT_KINDS = [
  "fields",
  "cultivations",
  "harvests",
  "fertilizer_applications",
  "soil_analyses",
  "measures",
  "grazings",
] as const

export type PortalImportKind = (typeof PORTAL_IMPORT_KINDS)[number]

/** Number of items per kind. */
export type PortalImportCounts = Record<PortalImportKind, number>

/** What the import added to the new farm, and what it left out because it could not be added. */
export interface PortalImportSummary {
  imported: PortalImportCounts
  skipped: PortalImportCounts
  /** The number of fields whose BRP crops could not be looked up, so they got no cultivation. */
  failedFields: number
}

/** A suggested invitation of an advisor of the farm in NMI Portal, by email address. */
export interface PortalImportInvitation {
  email: string
  role: "owner" | "advisor" | "researcher"
}

/**
 * A field and year in which the farm in NMI Portal has mowings or grazings, while the field was not
 * grassland according to the BRP.
 */
export interface PortalImportGrasslandConflict {
  /** Identifies the field and year in the request that starts the import. */
  key: string
  b_name: string | null
  year: number
  /** The BRP crop of that year, or `null` when there is none. */
  b_lu_name: string | null
  mowings: number
  grazings: number
}

/** The highest number of animals that a user can give for the grazings without one. */
export const MAX_GRAZING_COUNT = 5000

/** The grazings for which NMI Portal has no number of animals. */
export interface PortalImportGrazingsWithoutCount {
  count: number
  /** The years in which they started, in order. */
  years: number[]
}

/** Answer of `/api/portal-import/check`. `error` is a Dutch message. */
export type PortalImportCheckResult =
  | {
      result: "checked"
      conflicts: PortalImportGrasslandConflict[]
      /** The number of fields whose BRP crops could not be looked up. */
      failedFields: number
      grazingsWithoutCount: PortalImportGrazingsWithoutCount
    }
  | { result: "error"; error: string }

/** Body of a request to `/api/portal-import/run`. */
export interface PortalImportRequest {
  /** The farm details the user confirmed; they replace those of NMI Portal. */
  details: PortalImportFarmDetailsInput
  /** The calendar year the user works in: the last year that gets a crop from the BRP. */
  calendar: string
  /** The keys of the conflicts in which the field was grassland, according to the user. */
  grassland: string[]
  /**
   * The number of animals of the grazings without one, according to the user. Without it, these
   * grazings are left out.
   */
  grazingCount?: number
}

/**
 * Navigation state with which the progress page is opened to start the import: the page starts
 * it only with this state, so not from the history or a bookmark.
 */
export interface PortalImportStartState {
  startImport: true
  details: PortalImportFarmDetailsInput
  /** Whether the field was grassland, by the key of each {@link PortalImportGrasslandConflict}. */
  grassland: Record<string, boolean>
  /** See {@link PortalImportRequest}. */
  grazingCount?: number
}

/**
 * Navigation state of the farm details step after a failed import, and of the grassland step: the
 * details the user entered and the answers of the grassland step so far, to fill the forms in again.
 */
export interface PortalImportRetryState {
  details: PortalImportFarmDetailsInput
  grassland?: Record<string, boolean>
  grazingCount?: number
}

/**
 * One line of the NDJSON stream of `/api/portal-import/run`.
 *
 * - `export`: the farm is being fetched from NMI Portal.
 * - `progress`: the fields whose BRP crops were looked up (`phase: "crops"`), with a total of
 *   their own. Then the steps of the import (`phase: "import"`) or soil estimates per field
 *   (`phase: "estimates"`) done so far, of `total` for both phases together.
 * - `done`: the farm was imported, with a summary of what was and was not added and the advisors
 *   to invite.
 * - `error`: the import failed and nothing was imported. `error` is a Dutch message.
 */
export type PortalImportEvent =
  | { type: "export" }
  | {
      type: "progress"
      phase: "crops" | "import" | "estimates"
      completed: number
      total: number
    }
  | {
      type: "done"
      b_id_farm: string
      summary: PortalImportSummary
      invitations: PortalImportInvitation[]
    }
  | { type: "error"; error: string }

/** Message for an import whose stream ended without a result, such as a lost connection. */
export const IMPORT_CONNECTION_ERROR =
  "De verbinding viel weg tijdens het importeren. Kijk bij uw bedrijven of het bedrijf al is toegevoegd voordat u het opnieuw probeert."

/**
 * Imports the NMI Portal farm of the user and reports its progress as it streams in.
 *
 * @param request - The farm details the user confirmed and the calendar year.
 * @param onEvent - Called for every event of the import. The last event is `done` or `error`;
 *   when the stream ends without one, an `error` event with {@link IMPORT_CONNECTION_ERROR} is
 *   reported.
 */
export async function runPortalImport(
  request: PortalImportRequest,
  onEvent: (event: PortalImportEvent) => void,
): Promise<void> {
  let finished = false
  const report = (event: PortalImportEvent) => {
    if (event.type === "done" || event.type === "error") finished = true
    onEvent(event)
  }

  let response: Response
  try {
    response = await fetch("/api/portal-import/run", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    })
  } catch {
    report({ type: "error", error: IMPORT_CONNECTION_ERROR })
    return
  }
  if (!response.ok || !response.body) {
    report({
      type: "error",
      error:
        response.status === 401
          ? "Uw sessie is verlopen. Log opnieuw in en probeer het nog eens."
          : "Het importeren kon niet worden gestart. Probeer het later opnieuw.",
    })
    return
  }

  const handleLine = (line: string) => {
    if (!line.trim()) return
    try {
      report(JSON.parse(line) as PortalImportEvent)
    } catch {
      // Ignore a malformed line; a missing result is reported at the end
    }
  }

  try {
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() ?? ""
      for (const line of lines) handleLine(line)
    }
    handleLine(buffer)
  } catch {
    // The connection was lost; reported below
  }

  if (!finished) report({ type: "error", error: IMPORT_CONNECTION_ERROR })
}
