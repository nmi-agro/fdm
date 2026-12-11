import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "./types"
import { calculateGrazingActivityOfField, sumGrazingTerm, toGrazingBalanceInfo } from "./balance"

function activity(l_id_grazing: string, nExcreted: number, defaultsYear = 2025): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field-a",
    l_id_category: "rvo_100",
    defaultsYear,
    grassIntake: new Decimal(0),
    nExcreted: new Decimal(nExcreted),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
  }
}

describe("sumGrazingTerm", () => {
  it("sums the value per grazing, over the years of the defaults", () => {
    const term = sumGrazingTerm(
      [activity("g1", 2, 2025), activity("g1", 3, 2026), activity("g2", 4)],
      (item) => item.nExcreted,
    )
    expect(term.total.toNumber()).toBe(9)
    expect(term.grazings.map((g) => [g.id, g.value.toNumber()])).toEqual([
      ["g1", 5],
      ["g2", 4],
    ])
  })

  it("returns an empty term without activity", () => {
    const term = sumGrazingTerm([], (item) => item.nExcreted)
    expect(term.total.toNumber()).toBe(0)
    expect(term.grazings).toEqual([])
  })
})

describe("calculateGrazingActivityOfField", () => {
  const timeFrame = {
    start: new Date("2025-01-01T00:00:00+01:00"),
    end: new Date("2025-12-31T23:59:59+01:00"),
  }
  const grazing = {
    herds: [
      {
        l_id_herd: "herd-a",
        l_id_category: "rvo_100",
        animalCounts: [{ start: new Date("2025-01-01T00:00:00+01:00"), count: 10 }],
      },
    ],
    grazings: [
      {
        l_id_grazing: "grazing-a",
        l_id_herd: "herd-a",
        b_id: "field-a",
        l_grazing_start: new Date("2025-05-01T00:00:00+02:00"),
        l_grazing_end: new Date("2025-05-02T00:00:00+02:00"),
        l_grazing_hours: 8,
      },
    ],
  }

  it("returns null for a field without grazing input", () => {
    expect(
      calculateGrazingActivityOfField({ field: { b_id: "field-a", b_area: 1 } }, timeFrame),
    ).toBeNull()
  })

  it("returns null for a period without a day", () => {
    expect(
      calculateGrazingActivityOfField(
        { field: { b_id: "field-a", b_area: 1 }, grazing },
        { start: timeFrame.end, end: timeFrame.start },
      ),
    ).toBeNull()
  })

  it("counts the grazing only on the days the field exists", () => {
    const fieldEnd = new Date("2025-05-05T00:00:00+02:00")
    const open = {
      ...grazing,
      grazings: [{ ...grazing.grazings[0], l_grazing_end: null }],
    }
    const onEndedField = calculateGrazingActivityOfField(
      { field: { b_id: "field-a", b_area: 1, b_end: fieldEnd }, grazing: open },
      timeFrame,
    )
    const endingWithField = calculateGrazingActivityOfField(
      {
        field: { b_id: "field-a", b_area: 1 },
        grazing: { ...grazing, grazings: [{ ...grazing.grazings[0], l_grazing_end: fieldEnd }] },
      },
      timeFrame,
    )
    expect(onEndedField?.activity[0].nExcreted.toNumber()).toBeGreaterThan(0)
    expect(onEndedField?.activity).toEqual(endingWithField?.activity)
  })

  it("returns null for a field that starts after the timeframe", () => {
    expect(
      calculateGrazingActivityOfField(
        {
          field: { b_id: "field-a", b_area: 1, b_start: new Date("2026-03-01T00:00:00+01:00") },
          grazing,
        },
        timeFrame,
      ),
    ).toBeNull()
  })

  it("calculates the activity, and reports it", () => {
    const result = calculateGrazingActivityOfField(
      { field: { b_id: "field-a", b_area: 1 }, grazing },
      timeFrame,
    )
    expect(result?.activity.map((a) => a.l_id_grazing)).toEqual(["grazing-a"])
    expect(result && toGrazingBalanceInfo(result)).toEqual({
      incompleteRecords: [],
      grassCheckWarnings: result?.grassCheckWarnings,
      defaultsUsed: { years: [2025] },
    })
  })
})
