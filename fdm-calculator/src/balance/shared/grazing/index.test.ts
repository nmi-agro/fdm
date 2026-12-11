import { differenceInCalendarDays, format } from "date-fns"
import { describe, expect, it } from "vitest"
import type {
  GrazingActivityInput,
  GrazingBalanceField,
  GrazingBalanceGrazing,
  GrazingBalanceHerd,
} from "./types"
import { GRAZING_DEFAULTS_BY_YEAR, getGrazingRatesPerHour } from "./constants"
import { calculateGrazingActivity, DUTCH_DAYS } from "./index"

// Synthetic grassland field of 2 ha
const fieldA: GrazingBalanceField = { b_id: "field-a", b_area: 2 }

const dairyHerd: GrazingBalanceHerd = {
  l_id_herd: "herd-dairy",
  l_id_category: "rvo_100",
  animalCounts: [{ start: new Date("2025-01-01"), count: 10 }],
}

const dairy = GRAZING_DEFAULTS_BY_YEAR[2025].categories.rvo_100
const dairyRates = getGrazingRatesPerHour(dairy)

/** Dairy herd on field A from 1 to 3 May 2025, 8 hours per day. */
const grazingA: GrazingBalanceGrazing = {
  l_id_grazing: "grazing-a",
  l_id_herd: "herd-dairy",
  b_id: "field-a",
  l_grazing_start: new Date("2025-05-01"),
  l_grazing_end: new Date("2025-05-03"),
  l_grazing_hours: 8,
}

function input(overrides: Partial<GrazingActivityInput> = {}): GrazingActivityInput {
  return {
    field: fieldA,
    herds: [dairyHerd],
    grazings: [grazingA],
    timeFrame: { start: new Date("2025-01-01"), end: new Date("2025-12-31") },
    ...overrides,
  }
}

/** N excreted (kg N/ha) on field A, summed over the activity. */
function nExcreted(overrides: Partial<GrazingActivityInput> = {}): number {
  return calculateGrazingActivity(input(overrides)).activity.reduce(
    (sum, a) => sum + a.nExcreted.toNumber(),
    0,
  )
}

describe("DUTCH_DAYS", () => {
  it("counts calendar days in the Netherlands, whatever the time zone of the machine", () => {
    const dayOf = (date: Date) => format(date, "yyyy-MM-dd", DUTCH_DAYS)
    // 31 December 23:30 UTC is 1 January in Amsterdam
    expect(dayOf(new Date("2025-12-31T23:30:00Z"))).toBe("2026-01-01")
    // A date-only value stays on its day
    expect(dayOf(new Date("2025-06-15"))).toBe("2025-06-15")
    // The night summer time starts has 23 hours, and is still one day
    expect(
      differenceInCalendarDays(
        new Date("2025-03-31T00:00:00+02:00"),
        new Date("2025-03-30T00:00:00+01:00"),
        DUTCH_DAYS,
      ),
    ).toBe(1)
  })
})

describe("calculateGrazingActivity", () => {
  it("calculates what a dairy herd ate and excreted, per hectare", () => {
    const result = calculateGrazingActivity(input())
    const animalHours = 10 * 8 * 3
    const excreted = (animalHours * dairyRates.nExcretionG) / 1000

    expect(result.activity).toHaveLength(1)
    const [activity] = result.activity
    expect(activity).toMatchObject({
      l_id_grazing: "grazing-a",
      b_id: "field-a",
      l_id_category: "rvo_100",
      defaultsYear: 2025,
    })
    // 10 cows × (2 + 0.75 × 6) kg DM × 3 days / 2 ha
    expect(activity.grassIntake.toNumber()).toBeCloseTo((10 * 6.5 * 3) / 2, 6)
    expect(activity.nExcreted.toNumber()).toBeCloseTo(excreted / 2, 6)
    expect(activity.nExcreted.toNumber()).toBeCloseTo(2.05, 2)
    expect(activity.p2o5Excreted.toNumber()).toBeCloseTo(
      (animalHours * dairyRates.p2o5ExcretionG) / 1000 / 2,
      6,
    )
    expect(activity.tan.toNumber()).toBeCloseTo((excreted * 0.55) / 2, 6)
    expect(result.incompleteRecords).toEqual([])
    expect(result.defaultsUsed).toEqual({ years: [2025] })
  })

  it("only counts the days of a grazing inside the timeframe", () => {
    const grazings = [
      {
        ...grazingA,
        l_grazing_start: new Date("2024-12-30"),
        l_grazing_end: new Date("2025-01-02"),
      },
    ]
    expect(nExcreted({ grazings })).toBeCloseTo((10 * 8 * 2 * dairyRates.nExcretionG) / 1000 / 2, 6)
  })

  it("counts an open-ended grazing until the end of the timeframe", () => {
    const grazings = [{ ...grazingA, l_grazing_start: new Date("2025-12-30"), l_grazing_end: null }]
    expect(nExcreted({ grazings })).toBeCloseTo((10 * 8 * 2 * dairyRates.nExcretionG) / 1000 / 2, 6)
  })

  it("follows the number of animals per day, with the end day of a period excluded", () => {
    const herd: GrazingBalanceHerd = {
      ...dairyHerd,
      animalCounts: [
        { start: new Date("2025-01-01"), end: new Date("2025-05-02"), count: 10 },
        { start: new Date("2025-05-02"), count: 15 },
      ],
    }
    // 10 cows on 1 May, 15 cows on 2 and 3 May: the change day counts once
    expect(nExcreted({ herds: [herd] })).toBeCloseTo(
      ((10 + 15 + 15) * 8 * dairyRates.nExcretionG) / 1000 / 2,
      6,
    )
  })

  it("uses calendar days in the Netherlands for a timeframe in Dutch time", () => {
    // 2025 in Amsterdam: 1 January 00:00 (CET) up to 31 December 23:59:59.999 (CET)
    const timeFrame = {
      start: new Date("2024-12-31T23:00:00.000Z"),
      end: new Date("2025-12-31T22:59:59.999Z"),
    }
    const grazings = [
      {
        ...grazingA,
        l_grazing_start: new Date("2024-12-30"),
        l_grazing_end: new Date("2025-01-02"),
      },
    ]
    // Only 1 and 2 January count, not 31 December 2024
    expect(nExcreted({ timeFrame, grazings })).toBeCloseTo(
      (10 * 8 * 2 * dairyRates.nExcretionG) / 1000 / 2,
      6,
    )
  })

  it("returns nothing for a timeframe whose end is on a day before its start", () => {
    const result = calculateGrazingActivity(
      input({
        timeFrame: { start: new Date("2025-06-01"), end: new Date("2025-05-31") },
        grazings: [grazingA, { ...grazingA, l_id_grazing: "no-hours", l_grazing_hours: 0 }],
      }),
    )
    expect(result).toEqual({
      activity: [],
      incompleteRecords: [],
      grassCheckWarnings: [],
      defaultsUsed: { years: [] },
    })
  })

  it("counts a timeframe of one day", () => {
    const timeFrame = { start: new Date("2025-05-02"), end: new Date("2025-05-02") }
    expect(nExcreted({ timeFrame })).toBeCloseTo((10 * 8 * dairyRates.nExcretionG) / 1000 / 2, 6)
  })

  it("skips and reports grazings without the data they need", () => {
    const deerHerd: GrazingBalanceHerd = {
      l_id_herd: "herd-deer",
      l_id_category: "rvo_971",
      animalCounts: [{ start: new Date("2025-01-01"), count: 20 }],
    }
    const prototypeHerd: GrazingBalanceHerd = {
      ...dairyHerd,
      l_id_herd: "herd-proto",
      l_id_category: "constructor",
    }
    const result = calculateGrazingActivity(
      input({
        herds: [dairyHerd, deerHerd, prototypeHerd],
        grazings: [
          { ...grazingA, l_id_grazing: "no-field", b_id: null },
          { ...grazingA, l_id_grazing: "other-field", b_id: "field-b" },
          { ...grazingA, l_id_grazing: "no-hours", l_grazing_hours: 0 },
          { ...grazingA, l_id_grazing: "unknown-herd", l_id_herd: "herd-x" },
          { ...grazingA, l_id_grazing: "deer", l_id_herd: "herd-deer" },
          { ...grazingA, l_id_grazing: "prototype", l_id_herd: "herd-proto" },
        ],
      }),
    )
    expect(result.incompleteRecords).toEqual([
      // A grazing on another field is ignored
      { l_id_grazing: "no-field", reason: "no_field" },
      { l_id_grazing: "no-hours", reason: "no_hours" },
      { l_id_grazing: "unknown-herd", reason: "no_herd" },
      { l_id_grazing: "deer", reason: "no_defaults" },
      { l_id_grazing: "prototype", reason: "no_defaults" },
    ])
    expect(result.activity).toEqual([])
  })

  it("skips the grazings of a field without an area", () => {
    expect(
      calculateGrazingActivity(input({ field: { ...fieldA, b_area: 0 } })).incompleteRecords,
    ).toEqual([{ l_id_grazing: "grazing-a", reason: "no_area" }])
  })

  it("counts at most 20 hours a day for the excretion of dairy cows, as the KringloopWijzer", () => {
    const excretion = (hours: number) =>
      calculateGrazingActivity(input({ grazings: [{ ...grazingA, l_grazing_hours: hours }] }))
        .activity[0]
    expect(dairy.l_grazing_hours_max).toBe(20)
    for (const key of ["nExcreted", "p2o5Excreted"] as const) {
      // 18 hours count in full, 24 hours as 20
      expect(excretion(18)[key].toNumber()).toBeCloseTo((excretion(9)[key].toNumber() * 18) / 9, 9)
      expect(excretion(24)[key].toNumber()).toBeCloseTo(excretion(20)[key].toNumber(), 9)
    }
  })

  it("counts the grass eaten by dairy cows as the KringloopWijzer: 2 + 0.75 × (h − 2), at most 15.5 kg DM", () => {
    const grassIntake = (hours: number) =>
      calculateGrazingActivity(
        input({ grazings: [{ ...grazingA, l_grazing_hours: hours }] }),
      ).activity[0].grassIntake.toNumber()
    // 10 cows × 3 days on 2 ha
    expect(grassIntake(1)).toBeCloseTo((10 * 3 * 1) / 2, 9)
    expect(grassIntake(16)).toBeCloseTo((10 * 3 * 12.5) / 2, 9)
    expect(grassIntake(20)).toBeCloseTo((10 * 3 * 15.5) / 2, 9)
    expect(grassIntake(24)).toBeCloseTo((10 * 3 * 15.5) / 2, 9)
  })

  it("counts the other grazing animals as the KringloopWijzer: a full day on pasture is 1/365 of a year", () => {
    const goats: GrazingBalanceHerd = {
      l_id_herd: "herd-goats",
      l_id_category: "rvo_600",
      animalCounts: [{ start: new Date("2025-01-01"), count: 5 }],
    }
    const activity = (hours: number) =>
      calculateGrazingActivity(
        input({
          herds: [goats],
          grazings: [{ ...grazingA, l_id_herd: "herd-goats", l_grazing_hours: hours }],
        }),
      ).activity[0]
    const fullDays = activity(24)
    expect(fullDays.l_id_category).toBe("rvo_600")
    // 5 goats × 3 days on 2 ha; WPR-1591 tables 3.1, 2.6 and 2.3
    expect(fullDays.nExcreted.toNumber()).toBeCloseTo((5 * 3 * 16) / 365 / 2, 6)
    expect(fullDays.p2o5Excreted.toNumber()).toBeCloseTo((5 * 3 * 4.7) / 365 / 2, 6)
    expect(fullDays.tan.toNumber()).toBeCloseTo(((5 * 3 * 16) / 365 / 2) * 0.63, 6)
    expect(fullDays.grassIntake.toNumber()).toBeCloseTo((5 * 3 * 811_000) / 365 / 943 / 2, 6)
    // 12 hours is half of it
    const halfDays = activity(12)
    expect(halfDays.nExcreted.toNumber()).toBeCloseTo(fullDays.nExcreted.toNumber() / 2, 9)
    expect(halfDays.grassIntake.toNumber()).toBeCloseTo(fullDays.grassIntake.toNumber() / 2, 9)
  })

  it("warns when the grass eaten exceeds the estimated grass on offer", () => {
    const herd = { ...dairyHerd, animalCounts: [{ start: new Date("2025-01-01"), count: 500 }] }
    const result = calculateGrazingActivity(
      input({ herds: [herd], grazings: [{ ...grazingA, l_grazing_area_grazed: 0.5 }] }),
    )
    // Offer: (1.700 + 45 × 3) × 0,5 ha = 917,5 kg DM; intake: 500 × 8 × 3 × 0,75 ≈ 9.015 kg DM
    expect(result.grassCheckWarnings).toHaveLength(1)
    expect(result.grassCheckWarnings[0]).toMatchObject({
      l_id_grazing: "grazing-a",
      b_id: "field-a",
      grassOnOfferKgDm: 918,
    })
    expect(calculateGrazingActivity(input()).grassCheckWarnings).toEqual([])
  })

  it("counts the regrowth of every day of the grazing in the grass check", () => {
    // 280 cows on 1 May only; the grazing runs from 1 to 3 May on 1 ha
    const herd: GrazingBalanceHerd = {
      ...dairyHerd,
      animalCounts: [{ start: new Date("2025-01-01"), end: new Date("2025-05-02"), count: 280 }],
    }
    const result = calculateGrazingActivity(
      input({ herds: [herd], grazings: [{ ...grazingA, l_grazing_area_grazed: 1 }] }),
    )
    // Intake: 280 × (2 + 0.75 × 6) = 1,820 kg DM; offer over 3 days: 1,700 + 45 × 3 = 1,835 kg DM,
    // over 1 day only 1,745 kg DM
    expect(result.grassCheckWarnings).toEqual([])
  })

  it("uses the whole field for the grass check when the grazed area is not positive", () => {
    for (const area of [0, -1]) {
      const result = calculateGrazingActivity(
        input({ grazings: [{ ...grazingA, l_grazing_area_grazed: area }] }),
      )
      expect(result.grassCheckWarnings).toEqual([])
    }
  })

  it("returns no activity without grazings", () => {
    const result = calculateGrazingActivity(input({ grazings: [] }))
    expect(result.activity).toEqual([])
    expect(result.defaultsUsed).toEqual({ years: [] })
  })
})
