import { afterEach, describe, expect, it, vi } from "vitest"
import {
  IMPORT_CONNECTION_ERROR,
  type PortalImportEvent,
  type PortalImportRequest,
  runPortalImport,
} from "./run-import"

const request: PortalImportRequest = {
  details: { b_name_farm: "Proefbedrijf", b_businessid_farm: "12345678" },
  calendar: "2026",
  grassland: [],
}

/** A response whose body streams the given chunks, then ends or fails. */
function streamingResponse(chunks: string[], { failAtEnd = false } = {}) {
  const encoder = new TextEncoder()
  const remaining = [...chunks]
  // Pull-based, so a failure comes after the chunks are read instead of discarding them.
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = remaining.shift()
      if (chunk !== undefined) controller.enqueue(encoder.encode(chunk))
      else if (failAtEnd) controller.error(new TypeError("network error"))
      else controller.close()
    },
  })
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson" } })
}

async function collect(response: Response | Promise<never>) {
  const fetchMock = vi.fn(() =>
    response instanceof Response ? Promise.resolve(response) : response,
  )
  vi.stubGlobal("fetch", fetchMock)
  const events: PortalImportEvent[] = []
  await runPortalImport(request, (event) => events.push(event))
  return { events, fetchMock }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("runPortalImport", () => {
  it("posts the request to the import route and reports every event of the stream", async () => {
    const { events, fetchMock } = await collect(
      streamingResponse([
        '{"type":"export"}\n',
        '{"type":"progress","completed":1,"total":4}\n{"type":"progress","comp',
        'leted":4,"total":4}\n',
        '{"type":"done","b_id_farm":"farm-1"}\n',
      ]),
    )

    expect(fetchMock).toHaveBeenCalledWith("/api/portal-import/run", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    })
    expect(events).toEqual([
      { type: "export" },
      { type: "progress", completed: 1, total: 4 },
      { type: "progress", completed: 4, total: 4 },
      { type: "done", b_id_farm: "farm-1" },
    ])
  })

  it("reads a last line without a newline and skips blank and malformed lines", async () => {
    const { events } = await collect(
      streamingResponse(['{"type":"export"}\n\n', "not json\n", '{"type":"error","error":"Mis"}']),
    )

    expect(events).toEqual([{ type: "export" }, { type: "error", error: "Mis" }])
  })

  it("reports a lost connection when the stream ends without a result", async () => {
    const { events } = await collect(streamingResponse(['{"type":"export"}\n']))

    expect(events).toEqual([{ type: "export" }, { type: "error", error: IMPORT_CONNECTION_ERROR }])
  })

  it("reports a lost connection when the stream breaks off", async () => {
    const { events } = await collect(
      streamingResponse(['{"type":"progress","completed":1,"total":2}\n'], { failAtEnd: true }),
    )

    expect(events).toEqual([
      { type: "progress", completed: 1, total: 2 },
      { type: "error", error: IMPORT_CONNECTION_ERROR },
    ])
  })

  it("does not report a lost connection after the result", async () => {
    const { events } = await collect(
      streamingResponse(['{"type":"done","b_id_farm":"farm-1"}\n'], { failAtEnd: true }),
    )

    expect(events).toEqual([{ type: "done", b_id_farm: "farm-1" }])
  })

  it("reports a lost connection when the request fails", async () => {
    const { events } = await collect(Promise.reject(new TypeError("Failed to fetch")))

    expect(events).toEqual([{ type: "error", error: IMPORT_CONNECTION_ERROR }])
  })

  it("asks to sign in again when the session expired", async () => {
    const { events } = await collect(new Response("Unauthorized", { status: 401 }))

    expect(events).toEqual([
      { type: "error", error: "Uw sessie is verlopen. Log opnieuw in en probeer het nog eens." },
    ])
  })

  it("reports that the import could not start on another error status", async () => {
    const { events } = await collect(new Response("Not Found", { status: 404 }))

    expect(events).toEqual([
      {
        type: "error",
        error: "Het importeren kon niet worden gestart. Probeer het later opnieuw.",
      },
    ])
  })
})
