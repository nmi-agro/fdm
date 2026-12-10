import { startOfDayInFdmTimeZone } from "@nmi-agro/fdm-core"
import { describe, expect, it } from "vitest"
import type {
  SeasonPlanCropRotation,
  SeasonPlanCultivation,
  SeasonPlanData,
  SeasonPlanField,
  SeasonPlanMeasure,
} from "./types"
import {
  buildSeasonPlanProposal,
  classifyField,
  detectSequenceCycle,
  getFieldStatus,
  getFollowCrops,
  getMainCultivationHistory,
  getSequenceWarnings,
  groupMeasures,
  isCatchCrop,
  isHarvestExpected,
  isUnfertilized,
} from "./rules"

// Synthetic fixtures only.
/** Start of a calendar day in Europe/Amsterdam. */
const day = (year: number, month: number, d: number) => startOfDayInFdmTimeZone(year, month, d)

let counter = 0
/** Creates a synthetic cultivation with a unique `b_lu`. */
function cultivation(
  b_id: string,
  b_lu_catalogue: string,
  b_lu_croprotation: SeasonPlanCropRotation | null,
  b_lu_start: Date | null,
  b_lu_end: Date | null,
  b_lu_harvestable: SeasonPlanCultivation["b_lu_harvestable"] = "once",
): SeasonPlanCultivation {
  counter++
  return {
    b_lu: `lu_${counter}`,
    b_id,
    b_lu_catalogue,
    b_lu_name: b_lu_catalogue,
    b_lu_croprotation,
    b_lu_harvestable,
    b_lu_start,
    b_lu_end,
  }
}

/** A main cultivation from 1 April to 15 September of a year. */
function arable(
  b_id: string,
  b_lu_catalogue: string,
  rotation: SeasonPlanCropRotation,
  year: number,
) {
  return cultivation(b_id, b_lu_catalogue, rotation, day(year, 4, 1), day(year, 9, 15))
}

/** Creates a synthetic field. */
function field(
  b_id: string,
  b_start: Date,
  b_end: Date | null = null,
  bufferstrip = false,
): SeasonPlanField {
  return { b_id, b_name: `Perceel ${b_id}`, b_start, b_end, b_bufferstrip: bufferstrip }
}

/** Creates farm data with the given fields and no other records. */
function emptyData(fields: SeasonPlanField[]): SeasonPlanData {
  return {
    fields,
    cultivations: new Map(),
    fertilizerApplications: new Map(),
    harvests: new Map(),
    measures: new Map(),
  }
}

/** Creates a synthetic measure on field `f1`. */
function measure(
  b_id_measure: string,
  m_id: string,
  m_start: Date | null,
  m_end: Date | null,
): SeasonPlanMeasure {
  return { b_id_measure, b_id: "f1", m_id, m_name: m_id, m_start, m_end }
}

describe("field status", () => {
  it("keeps, drops and adds fields", () => {
    expect(getFieldStatus(field("f1", day(2020, 1, 1)), 2027)).toBe("kept")
    expect(getFieldStatus(field("f1", day(2020, 1, 1), day(2026, 12, 31)), 2027)).toBe("dropped")
    expect(getFieldStatus(field("f1", day(2020, 1, 1), day(2027, 1, 1)), 2027)).toBe("dropped")
    expect(getFieldStatus(field("f1", day(2027, 1, 1)), 2027)).toBe("new")
    expect(getFieldStatus(field("f1", day(2020, 1, 1), day(2024, 12, 31)), 2027)).toBeNull()
  })
})

describe("history and crop sequence", () => {
  it("uses the hoofdteelt, not cultivations that only overlap the year", () => {
    const winterWheat = cultivation("f1", "nl_233", "cereal", day(2026, 10, 15), day(2027, 8, 1))
    const catchCrop = cultivation("f1", "nl_428", "catchcrop", day(2026, 8, 15), day(2027, 2, 15))
    const history = getMainCultivationHistory([winterWheat, catchCrop], 2026, 2027)
    expect(history.map((h) => [h.year, h.b_lu_catalogue])).toEqual([[2027, "nl_233"]])
  })

  it("detects a 4-year cycle and uses the year one cycle ago as source", () => {
    const crops: [string, SeasonPlanCropRotation][] = [
      ["potato", "potato"],
      ["wheat", "cereal"],
      ["beet", "sugarbeet"],
      ["onion", "other"],
    ]
    const cultivations = [2021, 2022, 2023, 2024, 2025, 2026].map((year, i) =>
      arable("f1", crops[i % 4][0], crops[i % 4][1], year),
    )
    const history = getMainCultivationHistory(cultivations, 2021, 2026)
    expect(detectSequenceCycle(history, 2027)).toBe(4)
    expect(classifyField(cultivations, history, 2027)).toEqual({
      fieldType: "sequence",
      sequenceCycle: 4,
      sourceYear: 2023,
    })
  })

  it("classifies continuing grassland and a monoculture as permanent", () => {
    const grass = cultivation("f1", "grass", "grass", day(2015, 1, 1), null, "multiple")
    expect(
      classifyField([grass], getMainCultivationHistory([grass], 2021, 2026), 2027).fieldType,
    ).toBe("permanent")
    const maize = [2024, 2025, 2026].map((year) => arable("f1", "maize", "maize", year))
    const history = getMainCultivationHistory(maize, 2021, 2026)
    expect(detectSequenceCycle(history, 2027)).toBeNull()
    expect(classifyField(maize, history, 2027)).toEqual({
      fieldType: "permanent",
      sequenceCycle: null,
      sourceYear: 2026,
    })
  })

  it("warns when a crop category returns too soon", () => {
    const history = getMainCultivationHistory(
      [arable("f1", "potato", "potato", 2025), arable("f1", "wheat", "cereal", 2026)],
      2021,
      2026,
    )
    expect(getSequenceWarnings(history, 2027, "potato")).toEqual([
      { b_lu_croprotation: "potato", minYearsBetween: 3, lastYear: 2025 },
    ])
    expect(getSequenceWarnings(history, 2028, "potato")).toEqual([])
  })
})

describe("catch crops and fertilizer plan", () => {
  it("counts statutory catch crops and the catalogue category catchcrop", () => {
    // nl_428 (gele mosterd) is on the statutory list; the other code only has the category
    expect(isCatchCrop({ b_lu_catalogue: "nl_428", b_lu_croprotation: "catchcrop" }, 2027)).toBe(
      true,
    )
    expect(isCatchCrop({ b_lu_catalogue: "own_mix", b_lu_croprotation: "catchcrop" }, 2027)).toBe(
      true,
    )
    // nl_259 (snijmaïs) is not on the statutory list
    expect(isCatchCrop({ b_lu_catalogue: "nl_259", b_lu_croprotation: "maize" }, 2027)).toBe(false)
  })

  it("expects no fertilizer plan for buffer strips and nature", () => {
    const wheat = arable("f1", "wheat", "cereal", 2027)
    const nature = cultivation("f1", "nature", "nature", day(2020, 1, 1), null, "none")
    expect(isUnfertilized({ b_bufferstrip: true }, wheat)).toBe(true)
    expect(isUnfertilized({ b_bufferstrip: false }, nature)).toBe(true)
    expect(isUnfertilized({ b_bufferstrip: false }, wheat)).toBe(false)
    expect(isUnfertilized({ b_bufferstrip: false }, null)).toBe(false)
  })
})

describe("measures", () => {
  it("groups ongoing, expiring and ended measures and recognises a renewal", () => {
    const groups = groupMeasures(
      [
        measure("m1", "bln_A", day(2024, 1, 1), null),
        measure("m2", "bln_B", day(2024, 1, 1), day(2026, 12, 31)),
        measure("m3", "bln_C", day(2023, 1, 1), day(2024, 12, 31)),
        measure("m4", "bln_D", day(2024, 1, 1), day(2026, 12, 31)),
        measure("m5", "bln_D", day(2027, 1, 1), null),
      ],
      2027,
    )
    expect(groups.ongoing.map((m) => m.b_id_measure)).toEqual(["m1", "m5"])
    expect(groups.expiring.map((m) => m.b_id_measure)).toEqual(["m2"])
    expect(groups.ended.map((m) => m.b_id_measure)).toEqual(["m3"])
  })
})

describe("follow crops and harvests", () => {
  it("finds cultivations after the main cultivation, including undersown ones", () => {
    const main = arable("f1", "maize", "maize", 2027)
    const after = cultivation("f1", "nl_237", "cereal", day(2027, 9, 20), day(2028, 2, 15))
    const undersown = cultivation("f1", "grass_under", "catchcrop", day(2027, 6, 1), null)
    const before = cultivation("f1", "nl_428", "catchcrop", day(2026, 9, 1), day(2027, 2, 15))
    expect(getFollowCrops([main, after, undersown, before], main, 2027).map((c) => c.b_lu)).toEqual(
      [after.b_lu, undersown.b_lu],
    )
  })

  it("expects a harvest only when the crop is harvested in the year", () => {
    expect(isHarvestExpected(arable("f1", "wheat", "cereal", 2027), 2027)).toBe(true)
    expect(
      isHarvestExpected(
        cultivation("f1", "grass", "grass", day(2015, 1, 1), null, "multiple"),
        2027,
      ),
    ).toBe(true)
    expect(
      isHarvestExpected(cultivation("f1", "x", "other", day(2027, 4, 1), day(2028, 9, 1)), 2027),
    ).toBe(false)
  })
})

/** A farm with a kept arable field (f1), kept grassland (f2), a dropped field (f3) and a new field (f4). */
function farm2026() {
  const data = emptyData([
    field("f1", day(2020, 1, 1)),
    field("f2", day(2020, 1, 1)),
    field("f3", day(2020, 1, 1), day(2026, 12, 31)),
    field("f4", day(2027, 1, 1)),
  ])
  const grass = cultivation("f2", "grass", "grass", day(2015, 1, 1), null, "multiple")
  data.cultivations.set("f1", [arable("f1", "potato", "potato", 2026)])
  data.cultivations.set("f2", [grass])
  data.cultivations.set("f3", [arable("f3", "wheat", "cereal", 2026)])
  data.fertilizerApplications.set("f1", [
    { p_app_id: "a1", p_id: "p1", p_app_date: day(2026, 3, 20) },
  ])
  data.fertilizerApplications.set("f2", [
    { p_app_id: "a2", p_id: "p2", p_app_date: day(2026, 2, 20) },
  ])
  return { data, grass }
}

describe("buildSeasonPlanProposal", () => {
  it("proposes per field, marks continuing crops and lists dropped fields", () => {
    const { data } = farm2026()
    const proposal = buildSeasonPlanProposal(data, 2027)
    expect(proposal.droppedFields.map((f) => f.b_id)).toEqual(["f3"])
    const f2 = proposal.fields.find((f) => f.b_id === "f2")
    expect(f2).toMatchObject({ fieldType: "permanent", sourceYear: 2026, continuing: true })
    expect(f2?.fertilizerTemplate?.applications).toEqual([
      { p_app_id: "a2", p_id: "p2", p_app_date: day(2027, 2, 20) },
    ])
    expect(proposal.fields.find((f) => f.b_id === "f4")).toMatchObject({
      fieldType: "new",
      suggested: null,
      fertilizerTemplate: null,
    })
  })

  it("follows a chosen source year and copies from another field with the same crop", () => {
    const data = emptyData([field("f1", day(2015, 1, 1)), field("f2", day(2015, 1, 1))])
    data.cultivations.set("f1", [
      arable("f1", "wheat", "cereal", 2024),
      arable("f1", "beet", "sugarbeet", 2025),
      arable("f1", "onion", "other", 2026),
    ])
    data.cultivations.set("f2", [arable("f2", "wheat", "cereal", 2026)])
    data.fertilizerApplications.set("f2", [
      { p_app_id: "w26", p_id: "p1", p_app_date: day(2026, 3, 1) },
    ])
    const f1 = buildSeasonPlanProposal(data, 2027, new Map([["f1", 2024]])).fields.find(
      (f) => f.b_id === "f1",
    )
    expect(f1?.sourceYear).toBe(2024)
    expect(f1?.suggested?.b_lu_catalogue).toBe("wheat")
    expect(f1?.fertilizerTemplate).toMatchObject({ b_id: "f2", year: 2026 })
  })

  it("takes the source year from the suggested crop when no cycle is recognised", () => {
    const data = emptyData([field("f1", day(2015, 1, 1))])
    data.cultivations.set("f1", [
      arable("f1", "potato", "potato", 2022),
      arable("f1", "wheat", "cereal", 2023),
      arable("f1", "beet", "sugarbeet", 2024),
      arable("f1", "maize", "maize", 2025),
      arable("f1", "onion", "other", 2026),
    ])
    data.fertilizerApplications.set("f1", [
      { p_app_id: "b24", p_id: "p1", p_app_date: day(2024, 4, 1) },
      { p_app_id: "o26", p_id: "p2", p_app_date: day(2026, 4, 1) },
    ])
    const f1 = buildSeasonPlanProposal(data, 2027).fields[0]
    expect(f1).toMatchObject({ fieldType: "sequence", sequenceCycle: null, sourceYear: 2024 })
    expect(f1.suggested?.b_lu_catalogue).toBe("beet")
    expect(f1.fertilizerTemplate).toMatchObject({ b_id: "f1", year: 2024 })
  })

  it("does not suggest a source when there is no field history", () => {
    const data = emptyData([field("f1", day(2027, 1, 1))])
    expect(buildSeasonPlanProposal(data, 2027).fields[0]).toMatchObject({
      status: "new",
      sourceYear: null,
      suggested: null,
    })
  })
})
