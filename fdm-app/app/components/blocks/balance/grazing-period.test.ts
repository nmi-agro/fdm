import { describe, expect, it } from "vitest"
import { formatGrazingPeriod } from "./grazing-period"

// Local dates, as the app runs in Europe/Amsterdam
const day = (year: number, month: number, date: number) => new Date(year, month - 1, date)

describe("formatGrazingPeriod", () => {
  it("writes the month and year once for a grazing within one month", () => {
    expect(
      formatGrazingPeriod({ l_grazing_start: day(2025, 5, 1), l_grazing_end: day(2025, 5, 10) }),
    ).toBe("1 – 10 mei 2025")
  })

  it("writes the year once for a grazing within one year", () => {
    expect(
      formatGrazingPeriod({ l_grazing_start: day(2025, 4, 28), l_grazing_end: day(2025, 5, 10) }),
    ).toBe("28 apr. – 10 mei 2025")
  })

  it("writes both years for a grazing over New Year", () => {
    expect(
      formatGrazingPeriod({ l_grazing_start: day(2024, 12, 28), l_grazing_end: day(2025, 1, 3) }),
    ).toBe("28 dec. 2024 – 3 jan. 2025")
  })

  it("writes one date for a grazing of one day", () => {
    expect(
      formatGrazingPeriod({ l_grazing_start: day(2025, 5, 1), l_grazing_end: day(2025, 5, 1) }),
    ).toBe("1 mei 2025")
  })

  it("writes the start for a grazing without an end", () => {
    expect(formatGrazingPeriod({ l_grazing_start: day(2025, 5, 1), l_grazing_end: null })).toBe(
      "vanaf 1 mei 2025",
    )
  })
})
