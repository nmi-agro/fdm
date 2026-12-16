import { describe, expect, it } from "vitest"
import { getDrainageRuleMessage, periodForUnknownStart } from "./drainage-rules"

describe("getDrainageRuleMessage", () => {
  it("translates the rules of the drainage data model", () => {
    expect(
      getDrainageRuleMessage(
        "The field already has a drainage in this period; replace or end that drainage first",
      ),
    ).toBe(
      "Dit perceel heeft in deze periode al drainage. Vervang die, of stel die eerst buiten gebruik.",
    )
    expect(getDrainageRuleMessage("The level cannot lie below the drain depth")).toBe(
      "Het peil kan niet onder de draindiepte liggen.",
    )
    expect(
      getDrainageRuleMessage(
        "The drainage has level settings, which only controlled drainage has; delete them first",
      ),
    ).toBe("Alleen peilgestuurde drainage heeft peilen. Verwijder eerst de peilen.")
  })

  it("tells apart a level setting that a change would move out of the period", () => {
    expect(getDrainageRuleMessage("A level setting lies outside the period of the drainage")).toBe(
      "Een peil valt dan buiten de periode van de drainage. Pas eerst de peilen aan.",
    )
    expect(
      getDrainageRuleMessage("The level setting lies outside the period of the drainage"),
    ).toBe("Deze datum valt buiten de periode van de drainage.")
  })

  it("falls back to a general message for an unknown rule", () => {
    expect(getDrainageRuleMessage("Something new")).toBe(
      "Deze wijziging past niet bij de andere gegevens van de drainage.",
    )
  })
})

describe("periodForUnknownStart", () => {
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d)

  it("keeps an unknown start for the first drainage of a field", () => {
    expect(periodForUnknownStart([], 2026, "conventional")).toEqual({
      b_drainage_start: null,
      b_drainage_end: null,
    })
  })

  it("needs the start date after an earlier drainage", () => {
    expect(
      periodForUnknownStart(
        [{ b_drainage_start: null, b_drainage_end: day(2022, 6, 30) }],
        2026,
        "conventional",
      ),
    ).toBeNull()
  })

  it("starts 'no drainage' the day after the last earlier drainage ended", () => {
    expect(
      periodForUnknownStart(
        [
          { b_drainage_start: null, b_drainage_end: day(2015, 6, 30) },
          // As fdm-core returns an end on 1 January: the end of 31 December
          {
            b_drainage_start: day(2015, 7, 1),
            b_drainage_end: new Date(2022, 11, 31, 23, 59, 59, 999),
          },
        ],
        2026,
        "none",
      ),
    ).toEqual({ b_drainage_start: day(2023, 1, 1), b_drainage_end: null })
  })

  it("counts an earlier drainage that ended during the year", () => {
    const ended = [{ b_drainage_start: day(2020, 1, 1), b_drainage_end: day(2026, 6, 30) }]
    expect(periodForUnknownStart(ended, 2026, "none")).toEqual({
      b_drainage_start: day(2026, 7, 1),
      b_drainage_end: null,
    })
    expect(periodForUnknownStart(ended, 2026, "conventional")).toBeNull()
  })

  it("finds no room when an earlier drainage lasts until the end of the year", () => {
    // As fdm-core returns an end on 1 January: the end of 31 December
    const untilYearEnd = {
      b_drainage_start: day(2020, 1, 1),
      b_drainage_end: new Date(2026, 11, 31, 23, 59, 59, 999),
    }
    expect(periodForUnknownStart([untilYearEnd], 2026, "none")).toBe("occupied")
    expect(
      periodForUnknownStart(
        [untilYearEnd, { b_drainage_start: day(2027, 1, 1), b_drainage_end: null }],
        2026,
        "none",
      ),
    ).toBe("occupied")
    expect(periodForUnknownStart([untilYearEnd], 2026, "conventional")).toBe("occupied")
  })

  it("ends the day before a later drainage starts", () => {
    expect(
      periodForUnknownStart(
        [{ b_drainage_start: day(2027, 4, 1), b_drainage_end: null }],
        2026,
        "conventional",
      ),
    ).toEqual({ b_drainage_start: null, b_drainage_end: day(2027, 3, 31) })
  })

  it("leaves a drainage present in the year to the overlap check", () => {
    expect(
      periodForUnknownStart(
        [{ b_drainage_start: day(2020, 1, 1), b_drainage_end: null }],
        2026,
        "conventional",
      ),
    ).toEqual({ b_drainage_start: null, b_drainage_end: null })
  })
})
