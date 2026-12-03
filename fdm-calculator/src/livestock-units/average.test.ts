import { describe, expect, it } from "vitest"
import type { LivestockUnitAssignment } from "./types"
import { calculateAverageLivestockUnits, getLivestockUnitPeriod } from "./average"

const YEAR_2025 = { start: "2025-01-01", end: "2025-12-31" }

function animal(overrides: Partial<LivestockUnitAssignment> = {}): LivestockUnitAssignment {
  return {
    l_id_herd: "h1",
    l_id_category: "rvo_100",
    l_birth_date: null,
    l_assigning_start: new Date("2020-01-01T00:00:00Z"),
    l_assigning_end: null,
    ...overrides,
  }
}

describe("getLivestockUnitPeriod", () => {
  it("covers a past year, the current year up to today and today for a future year", () => {
    expect(getLivestockUnitPeriod(2025, "2026-11-30")).toEqual(YEAR_2025)
    expect(getLivestockUnitPeriod(2026, "2026-11-30")).toEqual({
      start: "2026-01-01",
      end: "2026-11-30",
    })
    expect(getLivestockUnitPeriod(2027, "2026-11-30")).toEqual({
      start: "2026-11-30",
      end: "2026-11-30",
    })
  })
})

describe("calculateAverageLivestockUnits", () => {
  it("weighs a calf by its age when it turns 6 months during the year", () => {
    // 6 months on 1 March 2025: 59 days at 0.4 and 306 days at 0.6
    const result = calculateAverageLivestockUnits({
      assignments: [
        animal({ l_id_category: "rvo_101", l_birth_date: new Date("2024-09-01T00:00:00Z") }),
      ],
      period: YEAR_2025,
    })
    expect(result.days).toBe(365)
    expect(result.total).toBeCloseTo((59 * 0.4 + 306 * 0.6) / 365, 10)
  })

  it("counts a heifer as 1.0 from her 2nd birthday", () => {
    // 2nd birthday on 1 July 2025: 181 days at 0.6 and 184 days at 1.0
    const result = calculateAverageLivestockUnits({
      assignments: [
        animal({ l_id_category: "rvo_102", l_birth_date: new Date("2023-07-01T00:00:00Z") }),
      ],
      period: YEAR_2025,
    })
    expect(result.total).toBeCloseTo((181 * 0.6 + 184 * 1) / 365, 10)
  })

  it("uses the category value for an animal without a birth date", () => {
    const result = calculateAverageLivestockUnits({
      assignments: [animal({ l_id_category: "rvo_101" })],
      period: YEAR_2025,
    })
    expect(result.total).toBeCloseTo(0.5, 10)
  })

  it("counts an animal that leaves mid-year up to the day before it leaves", () => {
    const result = calculateAverageLivestockUnits({
      assignments: [animal({ l_assigning_end: new Date("2025-07-01T00:00:00Z") })],
      period: YEAR_2025,
    })
    expect(result.total).toBeCloseTo(181 / 365, 10)
  })

  it("averages the current year up to today", () => {
    const period = getLivestockUnitPeriod(2026, "2026-03-31")
    const result = calculateAverageLivestockUnits({
      assignments: [animal({ l_assigning_start: new Date("2026-03-01T00:00:00Z") })],
      period,
    })
    expect(result.days).toBe(90)
    expect(result.total).toBeCloseTo(31 / 90, 10)
  })

  it("counts an animal that moves between herds once on the day of the move", () => {
    const move = new Date("2025-07-01T08:00:00Z")
    const result = calculateAverageLivestockUnits({
      assignments: [
        animal({ l_id_herd: "a", l_assigning_end: move }),
        animal({ l_id_herd: "b", l_assigning_start: move }),
        // A herd whose animal left before the period still gets an entry
        animal({ l_id_herd: "c", l_assigning_end: new Date("2024-06-01T00:00:00Z") }),
      ],
      period: YEAR_2025,
    })
    expect(result.total).toBeCloseTo(1, 10)
    expect(result.byHerd.a).toBeCloseTo(181 / 365, 10)
    expect(result.byHerd.b).toBeCloseTo(184 / 365, 10)
    expect(result.byHerd.c).toBe(0)
  })

  it("counts 366 days in a leap year", () => {
    const result = calculateAverageLivestockUnits({
      assignments: [animal()],
      period: getLivestockUnitPeriod(2024, "2026-01-01"),
    })
    expect(result.days).toBe(366)
    expect(result.total).toBeCloseTo(1, 10)
  })

  it("gives 133 GVE for 100 cows, 30 calves and 30 heifers of 1–2 years", () => {
    const day = { start: "2025-06-01", end: "2025-06-01" }
    const herd = (count: number, l_id_category: string, born: string) =>
      Array.from({ length: count }, () =>
        animal({ l_id_category, l_birth_date: new Date(`${born}T00:00:00Z`) }),
      )
    const result = calculateAverageLivestockUnits({
      assignments: [
        ...herd(100, "rvo_100", "2021-03-01"),
        ...herd(15, "rvo_101", "2025-03-01"), // 3 months: 0.4
        ...herd(15, "rvo_101", "2024-09-01"), // 9 months: 0.6
        ...herd(30, "rvo_102", "2024-03-01"), // 15 months: 0.6
      ],
      period: day,
    })
    expect(result.total).toBeCloseTo(133, 10)
  })

  it("gives 0 for an empty list", () => {
    expect(calculateAverageLivestockUnits({ assignments: [], period: YEAR_2025 })).toEqual({
      total: 0,
      byHerd: {},
      days: 365,
    })
  })
})
