/**
 * One line of the NDJSON stream of `/api/portal-import/run`.
 *
 * - `export`: the farm is being fetched from NMI Portal.
 * - `progress`: steps of the import or soil estimates done so far, of `total`.
 * - `done`: the farm was imported.
 * - `error`: the import failed and nothing was imported. `error` is a Dutch message.
 */
export type PortalImportEvent =
  | { type: "export" }
  | { type: "progress"; completed: number; total: number }
  | { type: "done"; b_id_farm: string }
  | { type: "error"; error: string }

/** Message for an import whose stream ended without a result, such as a lost connection. */
export const IMPORT_CONNECTION_ERROR =
  "De verbinding viel weg tijdens het importeren. Kijk bij uw bedrijven of het bedrijf al is toegevoegd voordat u het opnieuw probeert."

/**
 * Imports the NMI Portal farm of the user and reports its progress as it streams in.
 *
 * @param onEvent - Called for every event of the import. The last event is `done` or `error`;
 *   when the stream ends without one, an `error` event with {@link IMPORT_CONNECTION_ERROR} is
 *   reported.
 */
export async function runPortalImport(onEvent: (event: PortalImportEvent) => void): Promise<void> {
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
