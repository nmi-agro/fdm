import { describe, expect, it } from "vitest"
import type { CultivationDetail, FieldInput } from "../types"
import { calculateGrazingTerms } from "../../shared/grazing/index"
import { calculateOrganicMatterSupplyByGrazing } from "./grazing"

describe("calculateOrganicMatterSupplyByGrazing", () => {
  const timeFrame = { start: new Date("2025-01-01"), end: new Date("2025-12-31") }
  const grazing = {
    grazings: [
      {
        l_id_grazing: "grazing1",
        l_id_herd: "herd1",
        b_id: "field1",
        l_grazing_start: new Date("2025-05-01"),
        l_grazing_end: new Date("2025-05-10"),
        l_grazing_hours: 8,
        l_grazing_area_grazed: null,
      },
      {
        // Herd without defaults (meat lambs): skipped and reported
        l_id_grazing: "grazing2",
        l_id_herd: "lambs",
        b_id: "field1",
        l_grazing_start: new Date("2025-06-01"),
        l_grazing_end: new Date("2025-06-05"),
        l_grazing_hours: 8,
        l_grazing_area_grazed: null,
      },
    ],
    herds: [
      {
        l_id_herd: "herd1",
        l_id_category: "rvo_100",
        animalCounts: [{ start: new Date("2025-01-01"), end: null, count: 50 }],
      },
      {
        l_id_herd: "lambs",
        l_id_category: "rvo_551",
        animalCounts: [{ start: new Date("2025-01-01"), end: null, count: 20 }],
      },
    ],
  }
  const fieldInput = {
    field: { b_id: "field1", b_area: 2, b_bufferstrip: false },
    cultivations: [{ b_lu: "c1", b_lu_catalogue: "nl_265" }],
    fertilizerApplications: [],
    currentSoilData: [],
    grazing,
  } as unknown as FieldInput
  const details = new Map<string, CultivationDetail>([
    [
      "nl_265",
      {
        b_lu_catalogue: "nl_265",
        b_lu_croprotation: "grass",
        b_lu_eom: 3975,
        b_lu_eom_residue: 0,
      },
    ],
  ])

  it("should give the EOM of urine and dung per grazing", () => {
    const result = calculateOrganicMatterSupplyByGrazing(fieldInput, details, timeFrame)
    const terms = calculateGrazingTerms({
      fields: [{ b_id: "field1", b_area: 2, isGrassland: true }],
      herds: grazing.herds,
      grazings: grazing.grazings,
      timeFrame,
    })
    const expected = terms.fields.field1.eom
    expect(result?.supply.total.toNumber()).toBeGreaterThan(0)
    expect(result?.supply.total.toNumber()).toBeCloseTo(expected.total.toNumber(), 6)
    expect(result?.supply.grazings.map((g) => g.id)).toEqual(["grazing1"])
    expect(result?.info.incompleteRecords).toEqual([
      { l_id_grazing: "grazing2", reason: "no_defaults" },
    ])
    // The flags are about grass contents, not about organic matter; the grass check also matters
    // here, as too many animals, hours or too little area also overestimate the excreta
    expect(result?.info.flags).toEqual([])
    expect(result?.info.grassCheckWarnings).toEqual(terms.grassCheckWarnings)
  })

  it("should skip the grazings on a field without grassland", () => {
    const arable = new Map<string, CultivationDetail>([
      [
        "nl_265",
        {
          b_lu_catalogue: "nl_265",
          b_lu_croprotation: "cereal",
          b_lu_eom: 0,
          b_lu_eom_residue: 0,
        },
      ],
    ])
    const result = calculateOrganicMatterSupplyByGrazing(fieldInput, arable, timeFrame)
    expect(result?.supply.total.toNumber()).toBe(0)
    expect(result?.info.incompleteRecords.map((r) => r.reason)).toContain("no_grassland")
  })

  it("should use the cultivation's own crop rotation before that of the catalogue", () => {
    const arable = new Map<string, CultivationDetail>([
      [
        "nl_265",
        { b_lu_catalogue: "nl_265", b_lu_croprotation: null, b_lu_eom: 0, b_lu_eom_residue: 0 },
      ],
    ])
    const ownGrass = {
      ...fieldInput,
      cultivations: [{ ...fieldInput.cultivations[0], b_lu_croprotation: "grass" }],
    } as FieldInput
    const result = calculateOrganicMatterSupplyByGrazing(ownGrass, arable, timeFrame)
    expect(result?.supply.total.toNumber()).toBeGreaterThan(0)
    expect(result?.info.incompleteRecords.map((r) => r.reason)).not.toContain("no_grassland")
  })

  it("should pass the grass check on, as too many animals also overestimate the excreta", () => {
    // 200 cows at 16 h for 10 days eat about 24.000 kg DM, far more than the 2 ha offer
    const crowded = {
      ...fieldInput,
      grazing: {
        ...grazing,
        grazings: [{ ...grazing.grazings[0], l_grazing_hours: 16 }],
        herds: [
          {
            ...grazing.herds[0],
            animalCounts: [{ ...grazing.herds[0].animalCounts[0], count: 200 }],
          },
        ],
      },
    } as unknown as FieldInput
    const result = calculateOrganicMatterSupplyByGrazing(crowded, details, timeFrame)
    expect(result?.info.grassCheckWarnings).toHaveLength(1)
    expect(result?.info.grassCheckWarnings[0].l_id_grazing).toBe("grazing1")
  })

  it("should only count the grazing days within the period of the field", () => {
    const full = calculateOrganicMatterSupplyByGrazing(fieldInput, details, timeFrame)
    // The field ends during the grazing (1-10 May): only its days up to 5 May count
    const endsDuring = calculateOrganicMatterSupplyByGrazing(
      { ...fieldInput, field: { ...fieldInput.field, b_end: new Date("2025-05-05") } },
      details,
      timeFrame,
    )
    const upToFieldEnd = calculateGrazingTerms({
      fields: [{ b_id: "field1", b_area: 2, isGrassland: true }],
      herds: grazing.herds,
      grazings: grazing.grazings,
      timeFrame: { start: timeFrame.start, end: new Date("2025-05-05") },
    }).fields.field1.eom.total.toNumber()
    expect(endsDuring?.supply.total.toNumber()).toBeCloseTo(upToFieldEnd, 6)
    expect(endsDuring?.supply.total.toNumber()).toBeLessThan(full?.supply.total.toNumber() ?? 0)
    // A field that ended before the timeframe has no grazing days
    expect(
      calculateOrganicMatterSupplyByGrazing(
        { ...fieldInput, field: { ...fieldInput.field, b_end: new Date("2024-12-31") } },
        details,
        timeFrame,
      ),
    ).toBeNull()
    // A field that ends on the first day of the timeframe has one day
    expect(
      calculateOrganicMatterSupplyByGrazing(
        { ...fieldInput, field: { ...fieldInput.field, b_end: timeFrame.start } },
        details,
        timeFrame,
      ),
    ).not.toBeNull()
    // A field that starts later on the last (Dutch) day of the timeframe still has that day
    expect(
      calculateOrganicMatterSupplyByGrazing(
        {
          ...fieldInput,
          field: { ...fieldInput.field, b_start: new Date("2025-12-31T10:00:00Z") },
        },
        details,
        timeFrame,
      ),
    ).not.toBeNull()
  })

  it("should return null without grazing input", () => {
    const { grazing: _, ...withoutGrazing } = fieldInput
    expect(calculateOrganicMatterSupplyByGrazing(withoutGrazing, details, timeFrame)).toBeNull()
  })
})
