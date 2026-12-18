import { describe, expect, it } from "vitest"
import {
  findCultivationToContinue,
  getMainCultivationYear,
  getYearsAfterLastCultivation,
  getYearsToFill,
  MAX_YEARS_TO_FILL,
} from "./cultivation-years"

// The supported calendar years run up to next year, so the tests use years relative to now.
const thisYear = new Date().getFullYear()

/** 1 March of a year, in Europe/Amsterdam. */
function startIn(year: number) {
  return new Date(`${year}-03-01T00:00:00+01:00`)
}

describe("getYearsAfterLastCultivation", () => {
  it("gives no years for a farm without cultivations", () => {
    expect(getYearsAfterLastCultivation([], thisYear)).toEqual([])
  })

  it("gives the years after the last cultivation up to the calendar year", () => {
    const starts = [startIn(thisYear - 4), startIn(thisYear - 2)]
    expect(getYearsAfterLastCultivation(starts, thisYear)).toEqual([thisYear - 1, thisYear])
  })

  it("gives no years when a cultivation starts in the calendar year", () => {
    expect(getYearsAfterLastCultivation([startIn(thisYear)], thisYear)).toEqual([])
  })

  it("takes the year of a start in Amsterdam", () => {
    // 1 January 00:30 in Amsterdam is still 31 December in UTC
    const start = new Date(`${thisYear}-01-01T00:30:00+01:00`)
    expect(getYearsAfterLastCultivation([start], thisYear + 1)).toEqual([thisYear + 1])
  })

  it(`gives at most ${MAX_YEARS_TO_FILL} years`, () => {
    const years = getYearsAfterLastCultivation([startIn(2020)], thisYear)
    expect(years.length).toBeLessThanOrEqual(MAX_YEARS_TO_FILL)
    expect(years.at(-1)).toBe(thisYear)
  })
})

describe("getYearsToFill", () => {
  it("gives the years from the first one up to the calendar year", () => {
    expect(getYearsToFill(thisYear - 1, thisYear)).toEqual([thisYear - 1, thisYear])
  })

  it("gives no years when the first one comes after the calendar year", () => {
    expect(getYearsToFill(thisYear + 1, thisYear)).toEqual([])
  })

  it(`gives at most ${MAX_YEARS_TO_FILL} years`, () => {
    expect(getYearsToFill(2000, thisYear)).toHaveLength(MAX_YEARS_TO_FILL)
  })

  it("gives every supported year from the first one without a maximum", () => {
    const first = thisYear - MAX_YEARS_TO_FILL - 1
    const years = getYearsToFill(first, thisYear, Number.POSITIVE_INFINITY)
    expect(years[0]).toBe(first)
    expect(years).toHaveLength(MAX_YEARS_TO_FILL + 2)
  })

  it("leaves out the years that are not supported without a maximum", () => {
    // The supported calendar years start in 2020
    expect(getYearsToFill(1900, thisYear, Number.POSITIVE_INFINITY)[0]).toBe(2020)
  })
})

describe("findCultivationToContinue", () => {
  /** A cultivation of the field; dates are local midnight, as in Europe/Amsterdam. */
  const cultivation = (
    b_lu: string,
    b_lu_start: string,
    b_lu_end: string | null,
    b_lu_catalogue = "nl_265",
    b_lu_harvestable: "once" | "multiple" | "none" = "multiple",
  ) => ({
    b_lu,
    b_lu_catalogue,
    b_lu_harvestable,
    b_lu_start: new Date(`${b_lu_start}T12:00:00`),
    b_lu_end: b_lu_end === null ? null : new Date(`${b_lu_end}T12:00:00`),
  })

  it("continues the same crop without a default end date that ended the year before", () => {
    const grass = cultivation("lu1", "2022-01-01", "2023-12-31")
    expect(findCultivationToContinue([grass], "nl_265", "2024")).toBe(grass)
  })

  it("continues a crop that is never harvested, ended earlier in the year", () => {
    const fallow = cultivation("lu1", "2023-01-01", "2024-03-31", "nl_none", "none")
    expect(findCultivationToContinue([fallow], "nl_none", "2024")).toBe(fallow)
  })

  it("takes the cultivation that ended last", () => {
    const earlier = cultivation("lu1", "2022-01-01", "2023-06-30")
    const later = cultivation("lu2", "2023-07-01", "2023-12-31")
    expect(findCultivationToContinue([earlier, later], "nl_265", "2024")).toBe(later)
  })

  it("adds a new cultivation of a crop that is harvested once, such as asparagus", () => {
    const asparagus = cultivation("lu1", "2023-01-01", "2023-12-31", "nl_2710", "once")
    expect(findCultivationToContinue([asparagus], "nl_2710", "2024")).toBeUndefined()
  })

  it("adds a new cultivation of another crop, after a gap year or after another crop", () => {
    const grass = cultivation("lu1", "2022-01-01", "2023-10-31")
    expect(findCultivationToContinue([grass], "nl_266", "2024")).toBeUndefined()
    expect(findCultivationToContinue([grass], "nl_265", "2025")).toBeUndefined()

    const catchCrop = cultivation("lu2", "2023-11-01", "2024-02-28", "nl_once", "once")
    expect(findCultivationToContinue([grass, catchCrop], "nl_265", "2024")).toBeUndefined()
  })
})

describe("getMainCultivationYear", () => {
  it("gives the year of a cultivation that starts up to 15 July", () => {
    expect(getMainCultivationYear(new Date("2024-03-15T00:00:00"))).toBe(2024)
    expect(getMainCultivationYear(new Date("2024-07-15T12:00:00"))).toBe(2024)
  })

  it("gives the next year of a cultivation sown after 15 July, such as winter wheat", () => {
    expect(getMainCultivationYear(new Date("2023-07-16T00:00:00"))).toBe(2024)
    expect(getMainCultivationYear(new Date("2023-10-15T00:00:00"))).toBe(2024)
  })

  it("uses the date in the Netherlands", () => {
    // 15 July 23:30 UTC is already 16 July in Amsterdam
    expect(getMainCultivationYear("2023-07-15T23:30:00Z")).toBe(2024)
    // 31 December 23:30 UTC is 1 January in Amsterdam: still before the window of that year
    expect(getMainCultivationYear("2023-12-31T23:30:00Z")).toBe(2024)
  })
})
