import Decimal from "decimal.js"
import { describe, expect, it } from "vitest"
import type { GrazingActivity } from "./types"
import {
  calculateGrazingActivityOfField,
  selectGrassContent,
  sumGrazingTerm,
  toGrazingBalanceInfo,
} from "./balance"

function activity(l_id_grazing: string, nExcreted: number, defaultsYear = 2025): GrazingActivity {
  return {
    l_id_grazing,
    b_id: "field-a",
    l_grazing_start: new Date("2025-05-01T00:00:00+02:00"),
    group: "dairy_cow",
    defaultsYear,
    grassIntake: new Decimal(0),
    nExcreted: new Decimal(nExcreted),
    p2o5Excreted: new Decimal(0),
    tan: new Decimal(0),
    volatileSolids: new Decimal(0),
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

describe("selectGrassContent", () => {
  const details = new Map([
    ["grass-a", { b_lu_croprotation: "grass", b_lu_n_harvestable: 30 }],
    ["grass-b", { b_lu_croprotation: "grass", b_lu_n_harvestable: 35 }],
    ["grass-none", { b_lu_croprotation: "grass", b_lu_n_harvestable: null }],
    ["maize", { b_lu_croprotation: "maize", b_lu_n_harvestable: 12 }],
  ])

  it("uses the latest started grassland cultivation at the start of the grazing", () => {
    const content = selectGrassContent(
      [
        { b_lu_catalogue: "grass-a", b_lu_start: new Date("2020-01-01") },
        { b_lu_catalogue: "grass-b", b_lu_start: new Date("2025-03-01") },
        { b_lu_catalogue: "maize", b_lu_start: new Date("2025-04-01") },
      ],
      details,
      new Date("2025-05-01T00:00:00+02:00"),
      "b_lu_n_harvestable",
    )
    expect(content).toBe(35)
  })

  it("skips a grassland cultivation without a content at the start of the grazing", () => {
    const content = selectGrassContent(
      [
        { b_lu_catalogue: "grass-none", b_lu_start: new Date("2025-01-01") },
        { b_lu_catalogue: "grass-a", b_lu_start: new Date("2025-08-01") },
      ],
      details,
      new Date("2025-05-01T00:00:00+02:00"),
      "b_lu_n_harvestable",
    )
    expect(content).toBe(30)
  })

  it("falls back by date, whatever the order of the cultivations", () => {
    const earlier = {
      b_lu_catalogue: "grass-a",
      b_lu_start: new Date("2019-01-01"),
      b_lu_end: new Date("2023-12-31"),
    }
    const later = { b_lu_catalogue: "grass-b", b_lu_start: new Date("2025-01-01") }
    const select = (cultivations: (typeof earlier | typeof later)[], start: string) =>
      selectGrassContent(cultivations, details, new Date(start), "b_lu_n_harvestable")
    // Between the two: the one that ended last before the grazing
    expect(select([earlier, later], "2024-05-01")).toBe(30)
    expect(select([later, earlier], "2024-05-01")).toBe(30)
    // Before both: the one that starts first after the grazing
    const first = { ...earlier, b_lu_start: new Date("2020-01-01") }
    expect(select([later, first], "2018-05-01")).toBe(30)
    expect(select([first, later], "2018-05-01")).toBe(30)
  })

  it("uses the crop rotation of the cultivation before that of the catalogue", () => {
    expect(
      selectGrassContent(
        [{ b_lu_catalogue: "maize", b_lu_croprotation: "grass" }],
        details,
        new Date("2025-05-01T00:00:00+02:00"),
        "b_lu_n_harvestable",
      ),
    ).toBe(12)
  })

  it("returns null without a grassland cultivation with a content", () => {
    expect(
      selectGrassContent(
        [{ b_lu_catalogue: "grass-none" }, { b_lu_catalogue: "maize" }],
        details,
        new Date("2025-05-01T00:00:00+02:00"),
        "b_lu_n_harvestable",
      ),
    ).toBeNull()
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

  it("calculates the activity, and reports it with the flags", () => {
    const result = calculateGrazingActivityOfField(
      { field: { b_id: "field-a", b_area: 1 }, grazing },
      timeFrame,
    )
    expect(result?.activity.map((a) => a.l_id_grazing)).toEqual(["grazing-a"])
    const flags = [
      { l_id_grazing: "grazing-a", b_id: "field-a", code: "n_content_missing" as const },
    ]
    expect(result && toGrazingBalanceInfo(result, flags)).toEqual({
      incompleteRecords: [],
      flags,
      grassCheckWarnings: result?.grassCheckWarnings,
      defaultsUsed: { years: [2025] },
    })
  })
})
