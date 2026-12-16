import { describe, expect, it } from "vitest"
import {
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
