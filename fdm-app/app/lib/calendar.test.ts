import { afterEach, describe, expect, it, vi } from "vitest"
import {
  adjustEndDateAtYearStart,
  getCalendar,
  getCalendarSelection,
  getContextualDate,
  getDefaultPickerMonth,
  getFarmDashboardPath,
  getTimeframe,
  getTimeframeForYears,
  isSupportedYear,
} from "./calendar"

const nextYear = new Date().getFullYear() + 1

describe("getCalendar", () => {
  it("returns the calendar route param", () => {
    expect(getCalendar({ calendar: "2025" })).toBe("2025")
    expect(getCalendar({ calendar: "all" })).toBe("all")
  })
})

describe("isSupportedYear", () => {
  it("accepts whole years from 2020 up to next year", () => {
    expect(isSupportedYear(2020)).toBe(true)
    expect(isSupportedYear(nextYear)).toBe(true)
    expect(isSupportedYear(2019)).toBe(false)
    expect(isSupportedYear(nextYear + 1)).toBe(false)
    expect(isSupportedYear(2024.5)).toBe(false)
  })
})

describe("getTimeframe", () => {
  it("spans one calendar year in Europe/Amsterdam", () => {
    const { start, end } = getTimeframe({ calendar: "2025" })
    expect(start?.toISOString()).toBe("2024-12-31T23:00:00.000Z")
    expect(end?.toISOString()).toBe("2025-12-31T22:59:59.999Z")
  })

  it("spans all supported years when the calendar is not a year", () => {
    const { start, end } = getTimeframe({ calendar: "all" })
    expect(start?.toISOString()).toBe("2019-12-31T23:00:00.000Z")
    expect(end?.getUTCFullYear()).toBe(nextYear)
  })

  it("throws a 404 response on an unsupported year", () => {
    let thrown: unknown
    try {
      getTimeframe({ calendar: "1999" })
    } catch (error) {
      thrown = error
    }
    expect(thrown).toMatchObject({
      type: "DataWithResponseInit",
      data: "Unsupported year: 1999",
      init: { status: 404 },
    })
  })
})

describe("getTimeframeForYears", () => {
  it("clamps the years to the supported range", () => {
    const { start, end } = getTimeframeForYears(2000, 2021)
    expect(start?.toISOString()).toBe("2019-12-31T23:00:00.000Z")
    expect(end?.toISOString()).toBe("2021-12-31T22:59:59.999Z")
  })
})

describe("adjustEndDateAtYearStart", () => {
  it("moves 1 January to the end of the previous year", () => {
    const end = new Date("2024-12-31T23:00:00.000Z") // 1 January 2025, 00:00 in Amsterdam
    expect(adjustEndDateAtYearStart(end).toISOString()).toBe("2024-12-31T22:59:59.999Z")
  })

  it("leaves other dates unchanged", () => {
    const end = new Date("2025-06-01T10:00:00.000Z")
    expect(adjustEndDateAtYearStart(end)).toBe(end)
  })
})

describe("getContextualDate", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("returns today in the current year and a fixed date in other years", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2025, 4, 15, 12))
    expect(getContextualDate("2025", 3, 1)).toEqual(new Date(2025, 4, 15, 12))
    expect(getContextualDate("2023", 3, 1)).toEqual(new Date(2023, 2, 1))
    expect(getContextualDate("all", 3, 1)).toEqual(new Date(2025, 4, 15, 12))
  })
})

describe("getDefaultPickerMonth", () => {
  it("opens on the current month in the current year", () => {
    expect(getDefaultPickerMonth(2026, new Date(2026, 11, 1, 9))).toEqual(new Date(2026, 11, 1))
  })

  it("moves the current month into another calendar year", () => {
    expect(getDefaultPickerMonth(2025, new Date(2026, 3, 18))).toEqual(new Date(2025, 3, 1))
    expect(getDefaultPickerMonth(2027, new Date(2026, 0, 31))).toEqual(new Date(2027, 0, 1))
  })
})

describe("getCalendarSelection", () => {
  it("lists the supported years, newest first", () => {
    const years = getCalendarSelection()
    expect(years[0]).toBe(String(nextYear))
    expect(years.at(-1)).toBe("2020")
  })
})

describe("getFarmDashboardPath", () => {
  it("puts a year other than the current one in the search parameter", () => {
    expect(getFarmDashboardPath("abc", "2024")).toBe("/farm/abc?calendar=2024")
  })

  it("leaves the current year, all years and an unknown year out", () => {
    const currentYear = String(new Date().getFullYear())
    expect(getFarmDashboardPath("abc", currentYear)).toBe("/farm/abc")
    expect(getFarmDashboardPath("abc", "all")).toBe("/farm/abc")
    expect(getFarmDashboardPath("abc", "1900")).toBe("/farm/abc")
    expect(getFarmDashboardPath("abc")).toBe("/farm/abc")
  })
})
