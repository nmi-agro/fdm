import { describe, expect, it } from "vitest"
import {
  adjustEndDateAtYearStart,
  getYearInFdmTimeZone,
  shiftDateToYear,
  startOfDayInFdmTimeZone,
  toFdmDateString,
} from "./date"

describe("getYearInFdmTimeZone", () => {
  it("should return the year in Europe/Amsterdam around the turn of the year", () => {
    expect(getYearInFdmTimeZone(new Date("2026-12-31T23:30:00Z"))).toBe(2027)
    expect(getYearInFdmTimeZone(new Date("2026-12-31T22:30:00Z"))).toBe(2026)
  })
})

describe("shiftDateToYear", () => {
  it("should keep the calendar date and time of day", () => {
    expect(shiftDateToYear(new Date("2026-03-15T09:30:00Z"), 2027).toISOString()).toBe(
      "2027-03-15T09:30:00.000Z",
    )
  })

  it("should keep the start of the day in Europe/Amsterdam", () => {
    // 1 January starts at 23:00 UTC the day before
    expect(shiftDateToYear(startOfDayInFdmTimeZone(2026, 1, 1), 2027).toISOString()).toBe(
      "2026-12-31T23:00:00.000Z",
    )
  })

  it("should keep the wall-clock time across a DST difference", () => {
    // Summer time starts on 29 March 2026 and on 28 March 2027, so noon on 28 March is
    // 11:00 UTC in 2026 and 10:00 UTC in 2027
    expect(shiftDateToYear(new Date("2026-03-28T11:00:00Z"), 2027).toISOString()).toBe(
      "2027-03-28T10:00:00.000Z",
    )
  })

  it("should move 29 February to 28 February in a year that is not a leap year", () => {
    expect(shiftDateToYear(startOfDayInFdmTimeZone(2028, 2, 29), 2029).getTime()).toBe(
      startOfDayInFdmTimeZone(2029, 2, 28).getTime(),
    )
  })

  it("should keep 29 February in a leap year", () => {
    expect(shiftDateToYear(startOfDayInFdmTimeZone(2028, 2, 29), 2032).getTime()).toBe(
      startOfDayInFdmTimeZone(2032, 2, 29).getTime(),
    )
  })
})

describe("startOfDayInFdmTimeZone", () => {
  it("should return the start of a winter day in Europe/Amsterdam", () => {
    expect(startOfDayInFdmTimeZone(2026, 1, 1).toISOString()).toBe("2025-12-31T23:00:00.000Z")
  })

  it("should return the start of a summer day in Europe/Amsterdam", () => {
    expect(startOfDayInFdmTimeZone(2026, 7, 15).toISOString()).toBe("2026-07-14T22:00:00.000Z")
  })

  it("should handle days with a DST transition", () => {
    // Clocks go forward on 29 March 2026 and back on 25 October 2026
    expect(startOfDayInFdmTimeZone(2026, 3, 29).toISOString()).toBe("2026-03-28T23:00:00.000Z")
    expect(startOfDayInFdmTimeZone(2026, 3, 30).toISOString()).toBe("2026-03-29T22:00:00.000Z")
    expect(startOfDayInFdmTimeZone(2026, 10, 25).toISOString()).toBe("2026-10-24T22:00:00.000Z")
    expect(startOfDayInFdmTimeZone(2026, 10, 26).toISOString()).toBe("2026-10-25T23:00:00.000Z")
  })

  it("should roll over out-of-range days", () => {
    expect(startOfDayInFdmTimeZone(2025, 12, 32).toISOString()).toBe("2025-12-31T23:00:00.000Z")
  })
})

describe("adjustEndDateAtYearStart", () => {
  const endOf2025 = "2025-12-31T22:59:59.999Z"

  it.each([
    ["1 January, UTC midnight", "2026-01-01T00:00:00.000Z"],
    ["1 January, Amsterdam midnight", "2025-12-31T23:00:00.000Z"],
    ["1 January, noon UTC", "2026-01-01T12:00:00.000Z"],
  ])("should adjust %s to the end of 31 December", (_label, input) => {
    expect(adjustEndDateAtYearStart(new Date(input)).toISOString()).toBe(endOf2025)
  })

  it.each([
    ["31 December, UTC midnight", "2025-12-31T00:00:00.000Z"],
    ["31 December, Amsterdam midnight", "2025-12-30T23:00:00.000Z"],
    ["2 January, Amsterdam midnight", "2026-01-01T23:00:00.000Z"],
    ["a summer date", "2026-07-15T00:00:00.000Z"],
  ])("should not change %s", (_label, input) => {
    expect(adjustEndDateAtYearStart(new Date(input)).toISOString()).toBe(input)
  })

  it("should be idempotent", () => {
    const once = adjustEndDateAtYearStart(new Date("2026-01-01T00:00:00.000Z"))
    expect(adjustEndDateAtYearStart(once).toISOString()).toBe(once.toISOString())
  })

  it("should return an invalid date unchanged", () => {
    expect(Number.isNaN(adjustEndDateAtYearStart(new Date("invalid")).getTime())).toBe(true)
  })
})

describe("toFdmDateString", () => {
  it.each([
    ["2025-12-30T23:00:00.000Z", "2025-12-31"],
    ["2025-12-31T00:00:00.000Z", "2025-12-31"],
    ["2025-12-31T22:59:59.999Z", "2025-12-31"],
    ["2025-12-31T23:00:00.000Z", "2026-01-01"],
    ["2026-07-14T22:00:00.000Z", "2026-07-15"],
  ])("should format %s as %s", (input, expected) => {
    expect(toFdmDateString(new Date(input))).toBe(expected)
  })
})
