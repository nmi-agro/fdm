import type { Drainage, DrainageLevel } from "@nmi-agro/fdm-core"
import { describe, expect, it } from "vitest"
import { getDrainageBase } from "./drainage-base"

const day = (iso: string) => new Date(`${iso}T00:00:00Z`)
const timeframe = { start: day("2025-01-01"), end: day("2026-01-01") }

function makeDrainage(overrides: Partial<Drainage> = {}): Drainage {
  return {
    b_id_drain: "drain-1",
    b_id: "field-1",
    b_drain_type: "conventional",
    b_drain_depth: null,
    b_drain_spacing: null,
    b_drain_envelope: null,
    b_drain_layout: null,
    b_drain_diameter: null,
    b_drain_slope: null,
    b_drain_komo: null,
    b_drain_start: null,
    b_drain_end: null,
    levels: [],
    flushings: [],
    created: day("2024-01-01"),
    updated: null,
    ...overrides,
  }
}

function level(date: string, b_drain_level: number): DrainageLevel {
  return {
    b_id_drain_level: `level-${date}`,
    b_id_drain: "drain-1",
    b_drain_level_date: day(date),
    b_drain_level,
    created: day("2024-01-01"),
    updated: null,
  }
}

describe("getDrainageBase", () => {
  it("has no level and no type when no drainage is recorded", () => {
    expect(getDrainageBase(undefined, timeframe)).toEqual({
      b_drain_depth: null,
      b_drain_type: null,
    })
    expect(getDrainageBase([], timeframe)).toEqual({ b_drain_depth: null, b_drain_type: null })
  })

  it("has no level for a field recorded as not drained", () => {
    const result = getDrainageBase([makeDrainage({ b_drain_type: "none" })], timeframe)
    expect(result).toEqual({ b_drain_depth: null, b_drain_type: "none" })
  })

  it("uses the drain depth of conventional drainage", () => {
    const result = getDrainageBase([makeDrainage({ b_drain_depth: 90 })], timeframe)
    expect(result.b_drain_depth?.toNumber()).toBe(90)
    expect(result.b_drain_type).toBe("conventional")
  })

  it("has no level for conventional drainage without a depth", () => {
    const result = getDrainageBase([makeDrainage()], timeframe)
    expect(result).toEqual({ b_drain_depth: null, b_drain_type: "conventional" })
  })

  it("weights the level settings of controlled drainage by time", () => {
    const drainage = makeDrainage({
      b_drain_type: "controlled",
      b_drain_depth: 100,
      levels: [level("2025-01-01", 40), level("2025-07-01", 80)],
    })
    // 181 days at 40 cm and 184 days at 80 cm
    const expected = (40 * 181 + 80 * 184) / 365
    expect(getDrainageBase([drainage], timeframe).b_drain_depth?.toNumber()).toBeCloseTo(
      expected,
      6,
    )
  })

  it("lets a setting from before the timeframe apply until the next one", () => {
    const drainage = makeDrainage({
      b_drain_type: "controlled",
      levels: [level("2024-06-01", 30), level("2025-07-01", 50)],
    })
    const expected = (30 * 181 + 50 * 184) / 365
    expect(getDrainageBase([drainage], timeframe).b_drain_depth?.toNumber()).toBeCloseTo(
      expected,
      6,
    )
  })

  it("weights only the part of the timeframe in which the drainage exists", () => {
    const drainage = makeDrainage({
      b_drain_type: "controlled",
      b_drain_end: day("2025-07-01"),
      levels: [level("2024-01-01", 40), level("2025-04-01", 80)],
    })
    // January–March at 40 cm (90 days), April–June at 80 cm (91 days)
    const expected = (40 * 90 + 80 * 91) / 181
    expect(getDrainageBase([drainage], timeframe).b_drain_depth?.toNumber()).toBeCloseTo(
      expected,
      6,
    )
  })

  it("uses the drain depth of controlled drainage without level settings", () => {
    const drainage = makeDrainage({ b_drain_type: "controlled", b_drain_depth: 110 })
    expect(getDrainageBase([drainage], timeframe).b_drain_depth?.toNumber()).toBe(110)
  })

  it("uses the drain depth when no level setting applies in the timeframe", () => {
    const drainage = makeDrainage({
      b_drain_type: "controlled",
      b_drain_depth: 110,
      levels: [level("2026-03-01", 40)],
    })
    expect(getDrainageBase([drainage], timeframe).b_drain_depth?.toNumber()).toBe(110)
  })

  it("uses the drainage installed most recently", () => {
    const old = makeDrainage({ b_drain_start: day("2010-01-01"), b_drain_depth: 80 })
    const recent = makeDrainage({
      b_id_drain: "drain-2",
      b_drain_type: "mole",
      b_drain_start: day("2025-03-01"),
      b_drain_depth: 60,
    })
    const result = getDrainageBase([old, recent], timeframe)
    expect(result.b_drain_depth?.toNumber()).toBe(60)
    expect(result.b_drain_type).toBe("mole")
  })

  it("ignores drainages outside the timeframe", () => {
    const removed = makeDrainage({ b_drain_end: day("2024-12-31"), b_drain_depth: 80 })
    const future = makeDrainage({ b_drain_start: day("2026-02-01"), b_drain_depth: 70 })
    expect(getDrainageBase([removed, future], timeframe)).toEqual({
      b_drain_depth: null,
      b_drain_type: null,
    })
  })
})
