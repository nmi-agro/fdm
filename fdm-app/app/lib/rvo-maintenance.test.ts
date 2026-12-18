import { describe, expect, it } from "vitest"
import { describeRvoMaintenance, resolveRvoMaintenance } from "./rvo-maintenance"

const now = new Date("2026-12-19T10:00:00+01:00")
const before = new Date("2026-12-18T12:00:00+01:00")
const window = {
  services: ["edicrop"],
  start: "2026-12-19T08:00:00+01:00",
  end: "2026-12-19T18:00:00+01:00",
}

describe("resolveRvoMaintenance", () => {
  it("is null when the flag is off, whatever the payload", () => {
    expect(resolveRvoMaintenance(false, window, "edicrop", now)).toBeNull()
  })

  it("covers all services when the flag is on without a payload", () => {
    expect(resolveRvoMaintenance(true, undefined, "edicrop", now)).toEqual({
      status: "active",
      start: null,
      end: null,
      message: null,
    })
  })

  it("is active inside the window", () => {
    expect(resolveRvoMaintenance(true, window, "edicrop", now)).toEqual({
      status: "active",
      start: "2026-12-19T07:00:00.000Z",
      end: "2026-12-19T17:00:00.000Z",
      message: null,
    })
  })

  it("is scheduled before the window", () => {
    expect(resolveRvoMaintenance(true, window, "edicrop", before)?.status).toBe("scheduled")
  })

  it("is null from the end of the window", () => {
    expect(resolveRvoMaintenance(true, window, "edicrop", new Date(window.end))).toBeNull()
  })

  it("is active until the end when only an end is given", () => {
    expect(
      resolveRvoMaintenance(true, { services: ["edicrop"], end: window.end }, "edicrop", now)
        ?.status,
    ).toBe("active")
  })

  it("ignores windows of other services", () => {
    const animals = { ...window, services: ["edianimal"] }
    expect(resolveRvoMaintenance(true, animals, "edicrop", now)).toBeNull()
    expect(resolveRvoMaintenance(true, [animals], "edicrop", now)).toBeNull()
  })

  it("applies a window without services to every service", () => {
    const { services: _, ...allServices } = window
    expect(resolveRvoMaintenance(true, allServices, "edicrop", now)?.status).toBe("active")
  })

  it("matches service names regardless of case, spaces and hyphens", () => {
    const named = { ...window, services: ["EDI-Crop "] }
    expect(resolveRvoMaintenance(true, named, "edicrop", now)?.status).toBe("active")
  })

  it("keeps the windows of EDI-Crop and I&R apart", () => {
    const fields = { ...window, services: ["edicrop"] }
    const animals = { ...window, services: ["ienr"] }
    expect(resolveRvoMaintenance(true, fields, "ienr", now)).toBeNull()
    expect(resolveRvoMaintenance(true, animals, "edicrop", now)).toBeNull()
    expect(resolveRvoMaintenance(true, animals, "ienr", now)?.status).toBe("active")
  })

  it("reads I&R written as on the RVO site", () => {
    const named = { ...window, services: ["I&R"] }
    expect(resolveRvoMaintenance(true, named, "ienr", now)?.status).toBe("active")
  })

  it("picks the window of the service from a list", () => {
    const payload = [
      {
        services: ["edianimal"],
        start: "2026-12-19T06:00:00+01:00",
        end: "2026-12-19T22:00:00+01:00",
      },
      { ...window, message: "EDI-Crop is in onderhoud." },
    ]
    expect(resolveRvoMaintenance(true, payload, "edicrop", now)).toMatchObject({
      status: "active",
      end: "2026-12-19T17:00:00.000Z",
      message: "EDI-Crop is in onderhoud.",
    })
  })

  it("prefers an active window over a scheduled one, and the longest active one", () => {
    const later = {
      services: ["edicrop"],
      start: "2026-12-20T08:00:00+01:00",
      end: "2026-12-20T18:00:00+01:00",
    }
    const longer = { services: ["edicrop"], end: "2026-12-19T20:00:00+01:00" }
    expect(resolveRvoMaintenance(true, [later, window, longer], "edicrop", now)).toMatchObject({
      status: "active",
      end: "2026-12-19T19:00:00.000Z",
    })
  })

  it("announces the first scheduled window", () => {
    const later = {
      ...window,
      start: "2026-12-20T08:00:00+01:00",
      end: "2026-12-20T18:00:00+01:00",
    }
    expect(resolveRvoMaintenance(true, [later, window], "edicrop", before)).toMatchObject({
      status: "scheduled",
      start: "2026-12-19T07:00:00.000Z",
    })
  })

  it("skips windows that have ended", () => {
    const ended = {
      ...window,
      start: "2026-12-18T08:00:00+01:00",
      end: "2026-12-18T18:00:00+01:00",
    }
    expect(resolveRvoMaintenance(true, [ended], "edicrop", now)).toBeNull()
  })

  it("reads a payload that PostHog returns as a JSON string", () => {
    const payload = JSON.stringify([{ ...window, message: "RVO werkt aan Mijn Percelen." }])
    expect(resolveRvoMaintenance(true, payload, "edicrop", now)).toMatchObject({
      status: "active",
      message: "RVO werkt aan Mijn Percelen.",
    })
  })

  it("covers all services without a window when the payload can't be read", () => {
    expect(resolveRvoMaintenance(true, "not json", "edicrop", now)).toMatchObject({
      status: "active",
      start: null,
      end: null,
    })
    expect(resolveRvoMaintenance(true, { start: 42 }, "edicrop", now)).toMatchObject({
      status: "active",
      start: null,
    })
    expect(resolveRvoMaintenance(true, { services: "edicrop" }, "edicrop", now)).toMatchObject({
      status: "active",
    })
  })

  it("ignores a date it can't parse", () => {
    expect(resolveRvoMaintenance(true, { ...window, start: "soon" }, "edicrop", now)).toMatchObject(
      {
        status: "active",
        start: null,
        end: "2026-12-19T17:00:00.000Z",
      },
    )
  })
})

describe("describeRvoMaintenance", () => {
  it("names the end of active maintenance in Dutch time", () => {
    const text = describeRvoMaintenance(resolveRvoMaintenance(true, window, "edicrop", now)!)
    expect(text).toContain("tot zaterdag 19 december om 18:00")
  })

  it("names the whole window of scheduled maintenance", () => {
    const sameDay = describeRvoMaintenance(resolveRvoMaintenance(true, window, "edicrop", before)!)
    expect(sameDay).toContain("op zaterdag 19 december van 08:00 tot 18:00")

    const overnight = { ...window, end: "2026-12-20T06:00:00+01:00" }
    const twoDays = describeRvoMaintenance(
      resolveRvoMaintenance(true, overnight, "edicrop", before)!,
    )
    expect(twoDays).toContain("van zaterdag 19 december om 08:00 tot zondag 20 december om 06:00")
  })

  it("asks to try later without a window, and adds the message", () => {
    const text = describeRvoMaintenance({
      status: "active",
      start: null,
      end: null,
      message: "Zie de website van RVO.",
    })
    expect(text).toContain("Probeer het later opnieuw.")
    expect(text.endsWith("Zie de website van RVO.")).toBe(true)
  })

  it("names what can't be fetched per service", () => {
    const maintenance = resolveRvoMaintenance(true, window, "edicrop", now)!
    expect(describeRvoMaintenance(maintenance)).toContain("geen percelen ophalen")
    expect(describeRvoMaintenance(maintenance, "ienr")).toContain("geen dieren ophalen")
  })
})
