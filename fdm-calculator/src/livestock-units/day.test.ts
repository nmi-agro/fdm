import { describe, expect, it } from "vitest"
import { addDays, addMonths, daysBetween, toDayKey } from "./day"

describe("livestock-unit day helpers", () => {
  it("gives the calendar day in the time zone", () => {
    // 23:30 UTC on 31 December is 1 January in the Netherlands
    expect(toDayKey(new Date("2025-12-31T23:30:00Z"), "Europe/Amsterdam")).toBe("2026-01-01")
    // Midnight in the Netherlands, stored as 22:00 UTC in summer
    expect(toDayKey(new Date("2025-06-14T22:00:00Z"), "Europe/Amsterdam")).toBe("2025-06-15")
    expect(toDayKey(new Date("2025-06-15T00:00:00Z"), "Europe/Amsterdam")).toBe("2025-06-15")
  })

  it("counts and adds days across a leap day", () => {
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2)
    expect(daysBetween("2024-01-01", "2025-01-01")).toBe(366)
    expect(daysBetween("2025-03-01", "2025-02-28")).toBe(-1)
    expect(addDays("2024-12-31", 1)).toBe("2025-01-01")
  })

  it("adds months and clamps to the last day of a shorter month", () => {
    expect(addMonths("2025-01-15", 6)).toBe("2025-07-15")
    expect(addMonths("2025-08-31", 6)).toBe("2026-02-28")
    expect(addMonths("2024-02-29", 24)).toBe("2026-02-28")
    expect(addMonths("2023-12-31", 2)).toBe("2024-02-29")
  })
})
