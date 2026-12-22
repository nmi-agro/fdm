import { describe, expect, it } from "vitest"
import {
  findCultivationToContinue,
  fitInFreePeriod,
  getFreePeriod,
  getMainCultivationYear,
  getYearsToFill,
} from "./cultivation-years"

// The supported calendar years run up to next year, so the tests use years relative to now.
const thisYear = new Date().getFullYear()

describe("getYearsToFill", () => {
  it("gives the years from the first one up to the calendar year", () => {
    expect(getYearsToFill(thisYear - 1, thisYear)).toEqual([thisYear - 1, thisYear])
  })

  it("gives no years when the first one comes after the calendar year", () => {
    expect(getYearsToFill(thisYear + 1, thisYear)).toEqual([])
  })

  it("gives every year from the first one, also many years back", () => {
    const years = getYearsToFill(thisYear - 6, thisYear)
    expect(years[0]).toBe(thisYear - 6)
    expect(years).toHaveLength(7)
  })

  it("leaves out the years that are not supported", () => {
    // The supported calendar years start in 2020
    expect(getYearsToFill(1900, thisYear)[0]).toBe(2020)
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

describe("getFreePeriod and fitInFreePeriod", () => {
  const cultivation = (start: string, end: string | null) => ({
    b_lu_start: new Date(start),
    b_lu_end: end === null ? null : new Date(end),
  })
  const fit = (
    cultivations: ReturnType<typeof cultivation>[],
    start: string,
    end?: string,
  ): (string | undefined)[] => {
    const dates = fitInFreePeriod(
      { b_lu_start: new Date(start), b_lu_end: end ? new Date(end) : undefined },
      getFreePeriod(cultivations, 2023),
    )
    return [dates.b_lu_start, dates.b_lu_end].map((date) => date?.toISOString().slice(0, 10))
  }

  it("keeps the dates on a field without other cultivations", () => {
    expect(fit([], "2022-10-01", "2023-08-14")).toEqual(["2022-10-01", "2023-08-14"])
    expect(fit([], "2022-10-15")).toEqual(["2022-10-15", undefined])
  })

  it("starts the day after the previous cultivation ended", () => {
    const maize = cultivation("2022-04-15", "2022-10-14")
    expect(fit([maize], "2022-10-01", "2023-08-14")).toEqual(["2022-10-15", "2023-08-14"])
  })

  it("ends the day before the next cultivation starts, also without an end date", () => {
    const wheat = cultivation("2023-10-01", null)
    expect(fit([wheat], "2023-04-15", "2023-10-14")).toEqual(["2023-04-15", "2023-09-30"])
    expect(fit([wheat], "2022-10-15")).toEqual(["2022-10-15", "2023-09-30"])
  })

  it("looks only at the cultivations nearest to the year", () => {
    const others = [
      cultivation("2021-04-15", "2021-10-14"),
      cultivation("2022-04-15", "2022-10-14"),
      cultivation("2024-04-15", "2024-10-14"),
      cultivation("2025-04-15", "2025-10-14"),
    ]
    expect(fit(others, "2022-10-15")).toEqual(["2022-10-15", "2024-04-14"])
  })
})
