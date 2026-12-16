import { describe, expect, it } from "vitest"
import { selectGrazingInputForField } from "./input"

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
    }
    const year2025 = { start: new Date("2025-01-01"), end: new Date("2025-12-31") }
    const selected = selectGrazingInputForField(longer, "f1", year2025)
    // An assignment that ended before the timeframe, or on its first moment, does not overlap it
    expect(selected?.herds[0].animalCounts.map((c) => c.start)).toEqual([new Date("2024-06-01")])
    // Without a timeframe, everything of the field is kept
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

  it("should keep a grazing that starts on the last Dutch day of the timeframe", () => {
    const year2025 = { start: new Date("2025-01-01"), end: new Date("2025-12-31T22:59:59.999Z") }
    const edges = {
      ...farm,
      grazings: [
        // 23:30 on 31 December in Amsterdam
        grazing("lastDay", "f1", "2025-12-31T22:30:00Z", null),
        // 00:30 on 1 January in Amsterdam: the day after the timeframe
        grazing("dayAfter", "f1", "2025-12-31T23:30:00Z", null),
      ],
    }
    expect(
      selectGrazingInputForField(edges, "f1", year2025)?.grazings.map((g) => g.l_id_grazing),
    ).toEqual(["lastDay"])
  })

  it("should select whole Dutch days on the days of the clock changes", () => {
    // 30 March 2025 (the clock goes forward) up to 26 October 2025 (the clock goes back)
    const summer = {
      start: new Date("2025-03-30T10:00:00Z"),
      end: new Date("2025-10-26T10:00:00Z"),
    }
    const edges = {
      ...farm,
      grazings: [
        // 00:30 on 30 March in Amsterdam (winter time, UTC+1)
        grazing("endsFirstDay", "f1", "2025-03-20", "2025-03-29T23:30:00Z"),
        // 23:30 on 29 March in Amsterdam
        grazing("endsDayBefore", "f1", "2025-03-20", "2025-03-29T22:30:00Z"),
        // 23:30 on 26 October in Amsterdam (winter time again, UTC+1)
        grazing("startsLastDay", "f1", "2025-10-26T22:30:00Z", null),
        // 00:30 on 27 October in Amsterdam
        grazing("startsDayAfter", "f1", "2025-10-26T23:30:00Z", null),
      ],
    }
    expect(
      selectGrazingInputForField(edges, "f1", summer)?.grazings.map((g) => g.l_id_grazing),
    ).toEqual(["endsFirstDay", "startsLastDay"])
  })
})
