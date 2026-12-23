import type { FdmType } from "@nmi-agro/fdm-core"
import * as fdmCore from "@nmi-agro/fdm-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  collectGrazingInputForFarm,
  collectGrazingInputForFarms,
  selectGrazingInputForField,
} from "./input"

vi.mock("@nmi-agro/fdm-core", async () => {
  const original = await vi.importActual("@nmi-agro/fdm-core")
  return {
    ...original,
    getGrazingForFarm: vi.fn(),
    getHerdsForFarmInPeriod: vi.fn(),
    getAnimalAssignmentsForFarm: vi.fn(),
    getGrazingForFarms: vi.fn(),
    getHerdsForFarmsInPeriod: vi.fn(),
    getAnimalAssignmentsForFarms: vi.fn(),
  }
})

describe("collectGrazingInputForFarms", () => {
  const fdm = {} as FdmType
  const timeframe = { start: new Date("2025-01-01"), end: new Date("2025-12-31") }
  const grazingsByFarm: Record<string, unknown[]> = {
    farm1: [
      {
        l_id_grazing: "g1",
        l_id_herd: "herd1",
        b_id: "f1",
        l_grazing_start: new Date("2025-05-01"),
        l_grazing_end: new Date("2025-05-10"),
        l_grazing_hours: 8,
        l_grazing_area_grazed: 2,
      },
    ],
    farm2: [],
  }
  const herdsByFarm: Record<string, unknown[]> = {
    farm1: [
      { l_id_herd: "herd1", l_id_category: "rvo_100" },
      { l_id_herd: "herd2", l_id_category: "rvo_101" },
    ],
    farm2: [{ l_id_herd: "herd3", l_id_category: "rvo_100" }],
  }
  const assignmentsByFarm: Record<string, unknown[]> = {
    farm1: [
      {
        l_id_herd: "herd1",
        l_id_animal: "a1",
        l_assigning_start: new Date("2024-01-01"),
        l_assigning_end: null,
      },
    ],
    farm2: [],
  }
  const perFarm =
    (records: Record<string, unknown[]>) =>
    async (_fdm: unknown, _principal: unknown, b_id_farms: string[]) =>
      new Map(b_id_farms.map((b_id_farm) => [b_id_farm, records[b_id_farm] ?? []]))

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(fdmCore.getGrazingForFarms).mockImplementation(perFarm(grazingsByFarm) as never)
    vi.mocked(fdmCore.getHerdsForFarmsInPeriod).mockImplementation(perFarm(herdsByFarm) as never)
    vi.mocked(fdmCore.getAnimalAssignmentsForFarms).mockImplementation(
      perFarm(assignmentsByFarm) as never,
    )
    vi.mocked(fdmCore.getGrazingForFarm).mockImplementation(
      (async (_fdm: unknown, _principal: unknown, b_id_farm: string) =>
        grazingsByFarm[b_id_farm]) as never,
    )
    vi.mocked(fdmCore.getHerdsForFarmInPeriod).mockImplementation(
      (async (_fdm: unknown, _principal: unknown, b_id_farm: string) =>
        herdsByFarm[b_id_farm]) as never,
    )
    vi.mocked(fdmCore.getAnimalAssignmentsForFarm).mockImplementation(
      (async (_fdm: unknown, _principal: unknown, b_id_farm: string) =>
        assignmentsByFarm[b_id_farm]) as never,
    )
  })

  it("should give each farm the same input as a collection for that farm alone", async () => {
    const result = await collectGrazingInputForFarms(fdm, "user", ["farm1", "farm2"], timeframe)
    for (const b_id_farm of ["farm1", "farm2"]) {
      expect(result.get(b_id_farm)).toEqual(
        await collectGrazingInputForFarm(fdm, "user", b_id_farm, timeframe),
      )
    }
    expect(result.get("farm1")?.herds.map((h) => h.l_id_herd)).toEqual(["herd1"])
  })

  it("should read the herds and animals only of the farms with grazings", async () => {
    await collectGrazingInputForFarms(fdm, "user", ["farm1", "farm2"], timeframe)
    expect(fdmCore.getGrazingForFarms).toHaveBeenCalledTimes(1)
    expect(fdmCore.getHerdsForFarmsInPeriod).toHaveBeenCalledWith(
      fdm,
      "user",
      ["farm1"],
      expect.anything(),
    )
    expect(fdmCore.getAnimalAssignmentsForFarms).toHaveBeenCalledWith(
      fdm,
      "user",
      ["farm1"],
      expect.anything(),
    )
  })

  it("should read nothing without grazings or without a closed timeframe", async () => {
    const empty = await collectGrazingInputForFarms(fdm, "user", ["farm2"], timeframe)
    expect(empty.get("farm2")).toEqual({ grazings: [], herds: [] })
    expect(fdmCore.getHerdsForFarmsInPeriod).not.toHaveBeenCalled()

    const open = await collectGrazingInputForFarms(fdm, "user", ["farm1"], {
      start: undefined,
      end: timeframe.end,
    })
    expect(open.get("farm1")).toEqual({ grazings: [], herds: [] })
    expect(fdmCore.getGrazingForFarms).toHaveBeenCalledTimes(1)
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
