import { describe, expect, it } from "vitest"
import { collectGrassAnalyses, collectGrassCutDates } from "./balance"
import {
  getEndOfDutchDay,
  getGrazingToday,
  getStartOfDutchDay,
  selectGrazingInputForField,
} from "./input"

describe("getEndOfDutchDay", () => {
  it("should give the last moment of the Dutch day in winter and in summer", () => {
    // Midnight UTC on 31 December is 01:00 in the Netherlands (UTC+1)
    expect(getEndOfDutchDay(new Date("2025-12-31T00:00:00.000Z")).toISOString()).toBe(
      "2025-12-31T22:59:59.999Z",
    )
    // 30 June in summer time (UTC+2)
    expect(getEndOfDutchDay(new Date("2025-06-30T12:00:00.000Z")).toISOString()).toBe(
      "2025-06-30T21:59:59.999Z",
    )
  })

  it("should keep a moment that is already the end of the Dutch day", () => {
    const end = new Date("2025-12-31T22:59:59.999Z")
    expect(getEndOfDutchDay(end).toISOString()).toBe(end.toISOString())
  })

  it("should handle the days of the clock changes", () => {
    // 30 March 2025: the clock goes forward at 02:00, the next midnight is in summer time
    expect(getEndOfDutchDay(new Date("2025-03-30T10:00:00.000Z")).toISOString()).toBe(
      "2025-03-30T21:59:59.999Z",
    )
    // 26 October 2025: the clock goes back at 03:00, the next midnight is in winter time
    expect(getEndOfDutchDay(new Date("2025-10-26T10:00:00.000Z")).toISOString()).toBe(
      "2025-10-26T22:59:59.999Z",
    )
  })
})

describe("getGrazingToday", () => {
  it("should give the Dutch calendar day as midnight UTC", () => {
    // 23:30 UTC on 31 May is already 1 June in the Netherlands
    expect(getGrazingToday(new Date("2025-05-31T23:30:00.000Z")).toISOString()).toBe(
      "2025-06-01T00:00:00.000Z",
    )
  })
})

describe("collectGrassAnalyses", () => {
  it("should combine the analyses of the timeframe with those of the earlier years", () => {
    const harvests = [
      {
        b_lu_harvest_date: new Date("2025-06-01"),
        harvestable: { harvestable_analyses: [{ b_lu_n_harvestable: 32 }] },
      },
    ]
    const grazing = {
      grazings: [],
      herds: [],
      today: new Date("2025-07-01"),
      grassAnalyses: [
        {
          b_id: "f1",
          date: new Date("2023-06-01"),
          b_lu_n_harvestable: 30,
          b_lu_p_harvestable: 7,
        },
      ],
    }
    expect(collectGrassAnalyses(harvests, grazing)).toEqual([
      { date: new Date("2025-06-01"), b_lu_n_harvestable: 32, b_lu_p_harvestable: null },
      { date: new Date("2023-06-01"), b_lu_n_harvestable: 30, b_lu_p_harvestable: 7 },
    ])
    expect(collectGrassAnalyses(harvests, undefined)).toHaveLength(1)
  })
})

describe("collectGrassCutDates", () => {
  it("should add the cuts of the grazing input to the harvests of the timeframe", () => {
    const harvests = [{ b_lu_harvest_date: new Date("2025-06-01") }]
    const grazing = {
      grazings: [],
      herds: [],
      today: new Date("2025-12-31"),
      // A cut later on the last day than the timeframe's end at midnight UTC
      grassCutDates: [{ b_id: "f1", date: new Date("2025-12-31T15:00:00Z") }],
    }
    expect(collectGrassCutDates(harvests, grazing)).toEqual([
      new Date("2025-06-01"),
      new Date("2025-12-31T15:00:00Z"),
    ])
    expect(collectGrassCutDates(harvests, undefined)).toEqual([new Date("2025-06-01")])
  })
})

describe("selectGrazingInputForField", () => {
  const grazing = (l_id_grazing: string, b_id: string, start: string, end: string | null) => ({
    l_id_grazing,
    l_id_herd: "herd1",
    b_id,
    l_grazing_start: new Date(start),
    l_grazing_end: end ? new Date(end) : null,
    l_grazing_hours: 8,
    l_grazing_area_grazed: null,
  })
  const farm = {
    grazings: [
      grazing("g2024", "f1", "2024-05-01", "2024-05-10"),
      grazing("g2025", "f1", "2025-05-01", null),
      grazing("other", "f2", "2025-05-01", "2025-05-10"),
    ],
    herds: [{ l_id_herd: "herd1", l_id_category: "rvo_100", animalCounts: [] }],
    today: new Date("2025-06-01"),
  }

  it("should select the grazings of the field that overlap the timeframe", () => {
    const year2025 = { start: new Date("2025-01-01"), end: new Date("2025-12-31") }
    expect(
      selectGrazingInputForField(farm, "f1", year2025)?.grazings.map((g) => g.l_id_grazing),
    ).toEqual(["g2025"])
    expect(selectGrazingInputForField(farm, "f1")?.grazings).toHaveLength(2)
    expect(selectGrazingInputForField(farm, "f3")).toBeUndefined()
  })

  it("should select from a longer period what a collection for the timeframe would give", () => {
    const longer = {
      ...farm,
      herds: [
        {
          l_id_herd: "herd1",
          l_id_category: "rvo_100",
          animalCounts: [
            { start: new Date("2023-01-01"), end: new Date("2024-12-01"), count: 1 },
            { start: new Date("2024-06-01"), end: null, count: 1 },
            { start: new Date("2025-01-01"), end: new Date("2025-01-01"), count: 1 },
          ],
        },
      ],
      grassAnalyses: [
        { b_id: "f1", date: new Date("2020-06-01"), b_lu_n_harvestable: 30, b_lu_p_harvestable: 7 },
        { b_id: "f1", date: new Date("2021-06-01"), b_lu_n_harvestable: 31, b_lu_p_harvestable: 8 },
        // On the last day of the timeframe, after midnight UTC
        {
          b_id: "f1",
          date: new Date("2025-12-31T12:00:00Z"),
          b_lu_n_harvestable: 32,
          b_lu_p_harvestable: 9,
        },
        { b_id: "f2", date: new Date("2025-06-01"), b_lu_n_harvestable: 33, b_lu_p_harvestable: 9 },
      ],
    }
    const year2025 = { start: new Date("2025-01-01"), end: new Date("2025-12-31") }
    const selected = selectGrazingInputForField(longer, "f1", year2025)
    // An assignment that ended before the timeframe, or on its first moment, does not overlap it
    expect(selected?.herds[0].animalCounts.map((c) => c.start)).toEqual([new Date("2024-06-01")])
    // Analyses from the timeframe and the four years before it
    expect(selected?.grassAnalyses?.map((a) => a.b_lu_n_harvestable)).toEqual([31, 32])
    // Without a timeframe, everything of the field is kept
    expect(selectGrazingInputForField(longer, "f1")?.grassAnalyses).toHaveLength(3)
    expect(selectGrazingInputForField(longer, "f1")?.herds[0].animalCounts).toHaveLength(3)
  })

  it("should keep a grazing that ends on the first Dutch day of the timeframe", () => {
    const year2025 = { start: new Date("2025-01-01T00:00:00Z"), end: new Date("2025-12-31") }
    const edges = {
      ...farm,
      grazings: [
        // 00:30 on 1 January in Amsterdam: before the timeframe's start in UTC, but on its first day
        grazing("firstDay", "f1", "2024-12-20", "2024-12-31T23:30:00Z"),
        // 31 December in Amsterdam: the day before the timeframe
        grazing("dayBefore", "f1", "2024-12-20", "2024-12-31T12:00:00Z"),
      ],
    }
    expect(
      selectGrazingInputForField(edges, "f1", year2025)?.grazings.map((g) => g.l_id_grazing),
    ).toEqual(["firstDay"])
  })

  it("should keep the grass cuts of the field within the whole days of the timeframe", () => {
    const year2025 = { start: new Date("2025-01-01"), end: new Date("2025-12-31") }
    const withCuts = {
      ...farm,
      grassCutDates: [
        { b_id: "f1", date: new Date("2024-06-01") },
        // Later on the last day than the timeframe's end at midnight UTC
        { b_id: "f1", date: new Date("2025-12-31T15:00:00Z") },
        { b_id: "f2", date: new Date("2025-06-01") },
      ],
    }
    expect(selectGrazingInputForField(withCuts, "f1", year2025)?.grassCutDates).toEqual([
      { b_id: "f1", date: new Date("2025-12-31T15:00:00Z") },
    ])
  })
})

describe("getStartOfDutchDay", () => {
  it("should give the Dutch midnight that starts the day, in winter and in summer", () => {
    // Midnight UTC on 1 January is 01:00 in Amsterdam; the day started at 23:00 UTC
    expect(getStartOfDutchDay(new Date("2025-01-01T00:00:00Z")).toISOString()).toBe(
      "2024-12-31T23:00:00.000Z",
    )
    expect(getStartOfDutchDay(new Date("2025-06-30T12:00:00Z")).toISOString()).toBe(
      "2025-06-29T22:00:00.000Z",
    )
    // 30 March 2025: the day starts in winter time (the clock goes forward at 02:00)
    expect(getStartOfDutchDay(new Date("2025-03-30T10:00:00Z")).toISOString()).toBe(
      "2025-03-29T23:00:00.000Z",
    )
  })
})
