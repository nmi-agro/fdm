import { startOfDayInFdmTimeZone } from "@nmi-agro/fdm-core"
import { describe, expect, it, vi } from "vitest"
import { getPlanYear, parseFormDate } from "~/lib/season-plan.server"

// The norms are not used here; this keeps the database and the NMI API out of the unit tests
vi.mock("~/integrations/farm-norms.server", () => ({
  calculateFarmNorms: vi.fn(),
  collectFarmNormsContext: vi.fn(),
}))

describe("parseFormDate", () => {
  it("parses a form date as the start of that day in Europe/Amsterdam", () => {
    expect(parseFormDate("2027-09-01")).toEqual(startOfDayInFdmTimeZone(2027, 9, 1))
    expect(parseFormDate("2027-01-01")).toEqual(startOfDayInFdmTimeZone(2027, 1, 1))
  })

  it("returns null for a missing value, another format or a date that does not exist", () => {
    expect(parseFormDate(null)).toBeNull()
    expect(parseFormDate("")).toBeNull()
    expect(parseFormDate("01-09-2027")).toBeNull()
    expect(parseFormDate("2027-02-31")).toBeNull()
    expect(parseFormDate(new File([], "date.txt"))).toBeNull()
  })
})

describe("getPlanYear", () => {
  it("returns the calendar when it is a year with norms", () => {
    expect(getPlanYear({ calendar: "2026" })).toBe(2026)
  })

  it("returns null for a year without norms or all years", () => {
    expect(getPlanYear({ calendar: "2020" })).toBeNull()
    expect(getPlanYear({ calendar: "all" })).toBeNull()
  })
})
