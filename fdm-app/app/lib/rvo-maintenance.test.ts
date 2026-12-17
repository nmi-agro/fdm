import { describe, expect, it } from "vitest"
import { describeRvoMaintenance, resolveRvoMaintenance } from "./rvo-maintenance"

const now = new Date("2026-12-19T10:00:00+01:00")
const window = {
  start: "2026-12-19T08:00:00+01:00",
  end: "2026-12-19T18:00:00+01:00",
}

describe("resolveRvoMaintenance", () => {
  it("is null when the flag is off, whatever the payload", () => {
    expect(resolveRvoMaintenance(false, window, now)).toBeNull()
  })

  it("is active without a window when the flag is on without a payload", () => {
    expect(resolveRvoMaintenance(true, undefined, now)).toEqual({
      status: "active",
      start: null,
      end: null,
      message: null,
    })
  })

  it("is active inside the window", () => {
    expect(resolveRvoMaintenance(true, window, now)).toEqual({
      status: "active",
      start: "2026-12-19T07:00:00.000Z",
      end: "2026-12-19T17:00:00.000Z",
      message: null,
    })
  })

  it("is scheduled before the window", () => {
    const before = new Date("2026-12-18T12:00:00+01:00")
    expect(resolveRvoMaintenance(true, window, before)?.status).toBe("scheduled")
  })

  it("is null from the end of the window", () => {
    expect(resolveRvoMaintenance(true, window, new Date(window.end))).toBeNull()
  })

  it("is active until the end when only an end is given", () => {
    expect(resolveRvoMaintenance(true, { end: window.end }, now)?.status).toBe("active")
  })

  it("reads a payload that PostHog returns as a JSON string", () => {
    const payload = JSON.stringify({ ...window, message: "RVO werkt aan Mijn Percelen." })
    expect(resolveRvoMaintenance(true, payload, now)).toMatchObject({
      status: "active",
      message: "RVO werkt aan Mijn Percelen.",
    })
  })

  it("is active without a window when the payload can't be read", () => {
    expect(resolveRvoMaintenance(true, "not json", now)).toMatchObject({
      status: "active",
      start: null,
      end: null,
    })
    expect(resolveRvoMaintenance(true, { start: 42 }, now)).toMatchObject({
      status: "active",
      start: null,
    })
  })

  it("ignores a date it can't parse", () => {
    expect(resolveRvoMaintenance(true, { start: "soon", end: window.end }, now)).toMatchObject({
      status: "active",
      start: null,
      end: "2026-12-19T17:00:00.000Z",
    })
  })
})

describe("describeRvoMaintenance", () => {
  it("names the end of active maintenance in Dutch time", () => {
    const maintenance = resolveRvoMaintenance(true, window, now)
    expect(maintenance).not.toBeNull()
    const text = describeRvoMaintenance(maintenance!)
    expect(text).toContain("tot zaterdag 19 december")
    expect(text).toContain("18:00")
  })

  it("names the whole window of scheduled maintenance", () => {
    const before = new Date("2026-12-18T12:00:00+01:00")
    const sameDay = describeRvoMaintenance(resolveRvoMaintenance(true, window, before)!)
    expect(sameDay).toContain("op zaterdag 19 december van 08:00 tot 18:00")

    const overnight = { start: window.start, end: "2026-12-20T06:00:00+01:00" }
    const twoDays = describeRvoMaintenance(resolveRvoMaintenance(true, overnight, before)!)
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
})
