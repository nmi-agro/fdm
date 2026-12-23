import { describe, expect, it } from "vitest"
import type { LivestockUnitAssignment } from "../livestock-units/types"
import type { GrazingMetricsInput } from "./types"
import { calculateGrazingMetrics } from "./calculate-grazing-metrics"

/** `count` animals of unknown age that are in a herd since before the year. */
function animals(
  l_id_herd: string,
  l_id_category: string,
  count: number,
): LivestockUnitAssignment[] {
  return Array.from({ length: count }, () => ({
    l_id_herd,
    l_id_category,
    l_birth_date: null,
    l_assigning_start: new Date("2020-01-01T00:00:00.000Z"),
    l_assigning_end: null,
  }))
}

describe("calculateGrazingMetrics", () => {
  it("should calculate distinct weidedagen and prevent double counting across fields on the same day", () => {
    const input: GrazingMetricsInput = {
      year: 2026,
      today: new Date("2026-06-01T23:59:59.999Z"),
      herds: [
        {
          l_id_herd: "herd-1",
          l_herd_name: "Melkkoeien",
          l_id_category: "rvo_100",
        },
      ],
      assignments: animals("herd-1", "rvo_100", 80),
      fields: [
        { b_id: "f1", b_name: "De Hoek", b_area: 4.0, isGrassland: true },
        { b_id: "f2", b_name: "Achter Huis", b_area: 3.5, isGrassland: true },
        { b_id: "f3", b_name: "Bij de Weg", b_area: 2.5, isGrassland: true },
      ],
      grazings: [
        // On 2026-05-10, herd-1 grazed on f1, f2, and f3 concurrently (e.g. block grazing)
        {
          l_id_grazing: "g1",
          l_id_herd: "herd-1",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-10T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-10T23:59:59.999Z"),
          l_grazing_hours: 8,
        },
        {
          l_id_grazing: "g2",
          l_id_herd: "herd-1",
          b_id: "f2",
          l_grazing_start: new Date("2026-05-10T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-10T23:59:59.999Z"),
          l_grazing_hours: 6,
        },
        {
          l_id_grazing: "g3",
          l_id_herd: "herd-1",
          b_id: "f3",
          l_grazing_start: new Date("2026-05-10T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-10T23:59:59.999Z"),
          l_grazing_hours: 4,
        },
        // Another 3 days
        {
          l_id_grazing: "g4",
          l_id_herd: "herd-1",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-11T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-13T23:59:59.999Z"),
          l_grazing_hours: 8,
        },
      ],
    }

    const result = calculateGrazingMetrics(input)
    // 2026-05-10 counts as 1 distinct day + 11, 12, 13 = 4 total days
    expect(result.weidedagen.total).toBe(4)
    expect(result.weidedagen.perHerd["herd-1"].total).toBe(4)

    // The herd's hours on May 10 add up over the fields: 8 + 6 + 4 = 18.
    // Days 11, 12, 13 are 8 hours each -> Total 42 hours, avg 10.5
    expect(result.weideUren.totalHours).toBe(42)
    expect(result.weideUren.averageHoursPerDay).toBe(10.5)
    expect(result.weideUren.perHerd["herd-1"]).toEqual({ totalHours: 42, averageHoursPerDay: 10.5 })
  })

  it("should add up a herd's hours per day, count Weidemelk on them and average the farm per day", () => {
    const day = (d: number) => ({
      l_grazing_start: new Date(Date.UTC(2026, 4, d)),
      l_grazing_end: new Date(Date.UTC(2026, 4, d)),
    })
    const result = calculateGrazingMetrics({
      year: 2026,
      today: new Date("2026-06-01T12:00:00.000Z"),
      herds: [
        {
          l_id_herd: "dairy",
          l_herd_name: "Melkkoeien",
          l_id_category: "rvo_100",
        },
        {
          l_id_herd: "young",
          l_herd_name: "Pinken",
          l_id_category: "rvo_102",
        },
      ],
      assignments: [...animals("dairy", "rvo_100", 80), ...animals("young", "rvo_102", 20)],
      fields: [{ b_id: "f1", b_name: "De Hoek", b_area: 4.0, isGrassland: true }],
      grazings: [
        // Two zones of one field: 4 + 3 = 7 hours, so Weidemelk counts the day
        { l_id_grazing: "a", l_id_herd: "dairy", b_id: "f1", ...day(10), l_grazing_hours: 4 },
        { l_id_grazing: "b", l_id_herd: "dairy", b_id: "f1", ...day(10), l_grazing_hours: 3 },
        // Another herd on the same day: the farm takes the herd that grazed longest
        { l_id_grazing: "c", l_id_herd: "young", b_id: "f1", ...day(10), l_grazing_hours: 10 },
        // More than 24 hours a day counts as 24
        { l_id_grazing: "d", l_id_herd: "young", b_id: "f1", ...day(11), l_grazing_hours: 16 },
        { l_id_grazing: "e", l_id_herd: "young", b_id: "f1", ...day(11), l_grazing_hours: 16 },
        // A planned day (after today, 1 June) does not count in the realised hours
        { l_id_grazing: "f", l_id_herd: "dairy", b_id: "f1", ...day(40), l_grazing_hours: 8 },
      ],
    })

    expect(result.weideUren.perHerd.dairy).toEqual({ totalHours: 7, averageHoursPerDay: 7 })
    expect(result.weideUren.perHerd.young).toEqual({ totalHours: 34, averageHoursPerDay: 17 })
    // Farm: May 10 → 10 hours (Pinken), May 11 → 24 hours: 34 hours over 2 days
    expect(result.weideUren.totalHours).toBe(34)
    expect(result.weideUren.averageHoursPerDay).toBe(17)
    expect(result.weidemelk.qualifyingDays).toBe(1)
    expect(result.weidemelk.plannedQualifyingDays).toBe(1)
    expect(result.weidemelk.todayQualifies).toBe(false)
  })

  it("should say whether today already counts for Weidemelk", () => {
    const today = new Date(Date.UTC(2026, 4, 10))
    const metrics = (grazings: GrazingMetricsInput["grazings"]) =>
      calculateGrazingMetrics({
        year: 2026,
        today,
        herds: [
          { l_id_herd: "dairy", l_herd_name: "Melkkoeien", l_id_category: "rvo_100" },
          { l_id_herd: "young", l_herd_name: "Pinken", l_id_category: "rvo_102" },
        ],
        assignments: [...animals("dairy", "rvo_100", 80), ...animals("young", "rvo_102", 20)],
        fields: [
          { b_id: "f1", b_name: "De Hoek", b_area: 4.0, isGrassland: true },
          { b_id: "f2", b_name: "Achter", b_area: 2.0, isGrassland: true },
        ],
        grazings,
      }).weidemelk.todayQualifies
    const grazing = (id: string, l_id_herd: string, b_id: string, hours: number) => ({
      l_id_grazing: id,
      l_id_herd,
      b_id,
      l_grazing_start: today,
      l_grazing_end: today,
      l_grazing_hours: hours,
    })

    // The dairy herd's hours on two fields add up to 6
    expect(metrics([grazing("a", "dairy", "f1", 3), grazing("b", "dairy", "f2", 3)])).toBe(true)
    // Fewer than 6 hours, or hours of another category, do not count yet
    expect(metrics([grazing("a", "dairy", "f1", 5)])).toBe(false)
    expect(metrics([grazing("a", "young", "f1", 10)])).toBe(false)
  })

  it("should pool all rvo_100 herds together for Weidemelk 120x6 compliance", () => {
    const input: GrazingMetricsInput = {
      year: 2026,
      today: new Date("2026-10-01T23:59:59.999Z"),
      herds: [
        {
          l_id_herd: "herd-group-a",
          l_herd_name: "Melkkoeien A",
          l_id_category: "rvo_100",
        },
        {
          l_id_herd: "herd-group-b",
          l_herd_name: "Melkkoeien B",
          l_id_category: "rvo_100",
        },
        {
          l_id_herd: "herd-jongvee",
          l_herd_name: "Jongvee",
          l_id_category: "rvo_101",
        },
      ],
      assignments: [],
      fields: [{ b_id: "f1", b_name: "Weide", b_area: 10.0, isGrassland: true }],
      grazings: [
        // 5 days with group A >= 6 hours
        {
          l_id_grazing: "ga",
          l_id_herd: "herd-group-a",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-01T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-05T23:59:59.999Z"),
          l_grazing_hours: 8,
        },
        // 5 distinct days with group B >= 6 hours
        {
          l_id_grazing: "gb",
          l_id_herd: "herd-group-b",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-06T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-10T23:59:59.999Z"),
          l_grazing_hours: 7,
        },
        // 2 days with group A < 6 hours (does NOT qualify for Weidemelk)
        {
          l_id_grazing: "ga-short",
          l_id_herd: "herd-group-a",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-11T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-12T23:59:59.999Z"),
          l_grazing_hours: 4,
        },
        // Jongvee grazing (category rvo_101) - should not count towards Weidemelk
        {
          l_id_grazing: "gj",
          l_id_herd: "herd-jongvee",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-15T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-20T23:59:59.999Z"),
          l_grazing_hours: 10,
        },
      ],
    }

    const result = calculateGrazingMetrics(input)
    // 5 days (May 1-5) + 5 days (May 6-10) = 10 qualifying days
    expect(result.weidemelk.qualifyingDays).toBe(10)
    expect(result.weidemelk.isMet).toBe(false)
    expect(result.weidemelk.marginDays).toBe(-110)
  })

  it("should separate realised and future planned periods without adding planned to realised", () => {
    const today = new Date("2026-05-15T12:00:00.000Z")
    const input: GrazingMetricsInput = {
      year: 2026,
      today,
      herds: [{ l_id_herd: "h1", l_herd_name: "Melkkoeien", l_id_category: "rvo_100" }],
      assignments: [],
      fields: [{ b_id: "f1", b_name: "Field 1", b_area: 5.0, isGrassland: true }],
      grazings: [
        // Past / realised: May 1 to May 5 (5 days)
        {
          l_id_grazing: "g-past",
          l_id_herd: "h1",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-01T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-05T23:59:59.999Z"),
          l_grazing_hours: 8,
        },
        // Future / planned: June 1 to June 10 (10 days)
        {
          l_id_grazing: "g-future",
          l_id_herd: "h1",
          b_id: "f1",
          l_grazing_start: new Date("2026-06-01T00:00:00.000Z"),
          l_grazing_end: new Date("2026-06-10T23:59:59.999Z"),
          l_grazing_hours: 8,
        },
      ],
    }

    const result = calculateGrazingMetrics(input)
    expect(result.weidedagen.total).toBe(5)
    expect(result.weidedagen.planned).toBe(10)
    expect(result.weidemelk.qualifyingDays).toBe(5)
    expect(result.weidemelk.plannedQualifyingDays).toBe(10)
  })

  it("should calculate beweidingsplatform, veebezetting and identify overgrazing (rest below the threshold)", () => {
    const input: GrazingMetricsInput = {
      year: 2026,
      today: new Date("2026-07-01T00:00:00.000Z"),
      herds: [
        {
          l_id_herd: "h1",
          l_herd_name: "Melkkoeien",
          l_id_category: "rvo_100",
        },
      ],
      assignments: animals("h1", "rvo_100", 96),
      fields: [
        { b_id: "f1", b_name: "De Hoek", b_area: 4.2, isGrassland: true },
        { b_id: "f2", b_name: "Achter Huis", b_area: 3.8, isGrassland: true },
        { b_id: "f3", b_name: "Akker Maïs", b_area: 5.0, isGrassland: false },
      ],
      grazings: [
        // First grazing on f1: May 1 - May 4
        {
          l_id_grazing: "g1",
          l_id_herd: "h1",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-01T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-04T00:00:00.000Z"),
          l_grazing_hours: 8,
        },
        // Second grazing on f1: May 12 - May 15 (7 growth days after May 4 -> overgrazing alert!)
        {
          l_id_grazing: "g2",
          l_id_herd: "h1",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-12T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-15T00:00:00.000Z"),
          l_grazing_hours: 8,
        },
        // Grazing on f2 with partial area
        {
          l_id_grazing: "g3",
          l_id_herd: "h1",
          b_id: "f2",
          l_grazing_start: new Date("2026-05-20T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-24T23:59:59.999Z"),
          l_grazing_hours: 8,
          l_grazing_area_grazed: 2.0,
        },
      ],
      harvests: [
        // Mowing on f1 on June 7 (22 growth days after May 15 -> compliant rest of at least 21 days)
        {
          b_id: "f1",
          b_harvest_date: new Date("2026-06-07T10:00:00.000Z"),
        },
      ],
    }

    const result = calculateGrazingMetrics(input)

    // Platform: f1 full (4.2 ha) + f2 partial (2.0 ha) = 6.2 ha
    expect(result.beweidingsplatform.areaHa).toBe(6.2)
    expect(result.beweidingsplatform.fieldCount).toBe(2)

    // Stocking density: 96 GVE / 6.2 ha = 15.5 GVE/ha (intensief)
    expect(result.veebezetting.totalGve).toBe(96.0)
    expect(result.veebezetting.platformGvePerHa).toBe(15.5)
    expect(result.veebezetting.platformStockingCategory).toBe("intensief")

    // Rest periods: f1 was free from May 5 and grazed again on May 12 (7 growth days), and free
    // from May 16 until the mowing on June 7 (22 growth days)
    expect(result.rustperiodes.map((r) => [r.b_id, r.nextUseType, r.restDays])).toEqual([
      ["f1", "weiden", 7],
      ["f1", "maaien", 22],
    ])
  })

  it("should count rest in growth days from the day after the end, whatever the end time", () => {
    const run = (end: string, nextStart = "2026-05-26T00:00:00.000Z") =>
      calculateGrazingMetrics({
        year: 2026,
        today: new Date("2026-07-01T00:00:00.000Z"),
        herds: [{ l_id_herd: "h1", l_herd_name: "Melkkoeien", l_id_category: "rvo_100" }],
        assignments: [],
        fields: [{ b_id: "f1", b_name: "De Hoek", b_area: 4, isGrassland: true }],
        grazings: [
          {
            l_id_grazing: "g1",
            l_id_herd: "h1",
            b_id: "f1",
            l_grazing_start: new Date("2026-05-01T00:00:00.000Z"),
            l_grazing_end: new Date(end),
            l_grazing_hours: 8,
          },
          {
            l_id_grazing: "g2",
            l_id_herd: "h1",
            b_id: "f1",
            l_grazing_start: new Date(nextStart),
            l_grazing_end: new Date(nextStart),
            l_grazing_hours: 8,
          },
        ],
      })

    // End 4 May, free from 5 May, next start 26 May: 21 growth days, with a midnight or an
    // end-of-day end
    for (const end of ["2026-05-04T00:00:00.000Z", "2026-05-04T23:59:59.999Z"]) {
      expect(run(end).rustperiodes.map((r) => r.restDays)).toEqual([21])
    }
    // Next start 25 May: 20 growth days
    const earlier = run("2026-05-04T00:00:00.000Z", "2026-05-25T00:00:00.000Z")
    expect(earlier.rustperiodes.map((r) => r.restDays)).toEqual([20])
  })

  it("should count the days up to today as realised and the later days as planned", () => {
    const result = calculateGrazingMetrics({
      year: 2026,
      today: new Date("2026-05-15T12:00:00.000Z"),
      herds: [{ l_id_herd: "h1", l_herd_name: "Melkkoeien", l_id_category: "rvo_100" }],
      assignments: [],
      fields: [{ b_id: "f1", b_name: "De Hoek", b_area: 4, isGrassland: true }],
      grazings: [
        // 12 to 17 May: 12, 13, 14 and 15 May have happened, 16 and 17 May are planned
        {
          l_id_grazing: "current",
          l_id_herd: "h1",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-12T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-17T00:00:00.000Z"),
          l_grazing_hours: 8,
        },
        // A planned day
        {
          l_id_grazing: "planned",
          l_id_herd: "h1",
          b_id: "f1",
          l_grazing_start: new Date("2026-06-01T00:00:00.000Z"),
          l_grazing_end: new Date("2026-06-01T00:00:00.000Z"),
          l_grazing_hours: 8,
        },
      ],
    })

    expect(result.weidedagen.total).toBe(4)
    expect(result.weidedagen.planned).toBe(3)
    expect(result.weidemelk.qualifyingDays).toBe(4)
  })

  it("should count only the days in the selected year of a grazing from the previous year", () => {
    const result = calculateGrazingMetrics({
      year: 2026,
      today: new Date("2026-01-03T12:00:00.000Z"),
      herds: [{ l_id_herd: "h1", l_herd_name: "Pinken", l_id_category: "rvo_101" }],
      assignments: [],
      fields: [{ b_id: "f1", b_name: "De Hoek", b_area: 4, isGrassland: true }],
      grazings: [
        {
          l_id_grazing: "winter",
          l_id_herd: "h1",
          b_id: "f1",
          l_grazing_start: new Date("2025-12-30T00:00:00.000Z"),
          l_grazing_end: new Date("2026-01-03T00:00:00.000Z"),
          l_grazing_hours: 8,
        },
      ],
    })

    // 1, 2 and 3 January
    expect(result.weidedagen.total).toBe(3)
  })

  it("should use the combined grazed area of a field for the platform", () => {
    const strip = (id: string, day: number) => ({
      l_id_grazing: id,
      l_id_herd: "h1",
      b_id: "f1",
      l_grazing_start: new Date(Date.UTC(2026, 4, day)),
      l_grazing_end: new Date(Date.UTC(2026, 4, day + 1)),
      l_grazing_hours: 8,
      l_grazing_area_grazed: 0.3,
    })
    const base: GrazingMetricsInput = {
      year: 2026,
      today: new Date("2026-06-01T00:00:00.000Z"),
      herds: [{ l_id_herd: "h1" }],
      assignments: animals("h1", "rvo_100", 30),
      fields: [{ b_id: "f1", b_area: 3.0, isGrassland: true }],
      grazings: [strip("s1", 1), strip("s2", 2)],
      harvests: [],
    }

    // Without the combined area, a single strip is counted
    expect(calculateGrazingMetrics(base).beweidingsplatform.areaHa).toBe(0.3)

    // With the combined area, both strips count
    const combined = calculateGrazingMetrics({
      ...base,
      fields: [{ b_id: "f1", b_area: 3.0, b_area_grazed: 0.6, isGrassland: true }],
    })
    expect(combined.beweidingsplatform.areaHa).toBe(0.6)
    expect(combined.veebezetting.platformGvePerHa).toBe(50)
  })

  it("should identify incomplete records where grazing hours are missing", () => {
    const input: GrazingMetricsInput = {
      year: 2026,
      today: new Date("2026-06-01T00:00:00.000Z"),
      herds: [{ l_id_herd: "h1", l_herd_name: "Melkkoeien" }],
      assignments: [],
      fields: [{ b_id: "f1", b_name: "Field 1", b_area: 4.0, isGrassland: true }],
      grazings: [
        {
          l_id_grazing: "g-complete",
          l_id_herd: "h1",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-01T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-01T00:00:00.000Z"),
          l_grazing_hours: 8,
        },
        {
          l_id_grazing: "g-missing-hours",
          l_id_herd: "h1",
          b_id: "f1",
          l_grazing_start: new Date("2026-05-05T00:00:00.000Z"),
          l_grazing_end: new Date("2026-05-05T00:00:00.000Z"),
          l_grazing_hours: null,
        },
      ],
    }

    const result = calculateGrazingMetrics(input)
    expect(result.incompleteRecords.count).toBe(1)
    expect(result.incompleteRecords.grazingIds).toContain("g-missing-hours")
  })
})
