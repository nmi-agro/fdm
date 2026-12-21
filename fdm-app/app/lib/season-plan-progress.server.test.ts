import {
  NORMS_YEARS,
  type SeasonPlanCropRotation,
  type SeasonPlanCultivation,
  type SeasonPlanData,
  type SeasonPlanField,
} from "@nmi-agro/fdm-calculator"
import { startOfDayInFdmTimeZone } from "@nmi-agro/fdm-core"
import { describe, expect, it } from "vitest"
import { PLAN_NEXT_STEPS } from "~/components/blocks/plan-next/steps"
import {
  evaluateSeasonPlanProgress,
  getResumeStep,
  resolveSeasonPlanTargetFromData,
  summarizeSeasonPlanProgress,
} from "./season-plan-progress.server"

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
  category: SeasonPlanCropRotation,
  year: number,
) {
  return cultivation(b_id, b_lu_catalogue, category, day(year, 4, 1), day(year, 9, 15))
}

/** Creates a synthetic field. */
function field(b_id: string, b_start: Date, b_end: Date | null = null): SeasonPlanField {
  return { b_id, b_name: `Perceel ${b_id}`, b_start, b_end, b_bufferstrip: false }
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

describe("evaluateSeasonPlanProgress", () => {
  it("starts with the data-dependent steps open", () => {
    const { data, grass } = farm2026()
    const progress = evaluateSeasonPlanProgress(data, 2027)
    const step = (name: string) => progress.steps.find((s) => s.step === name)
    expect(progress.steps.map((s) => s.step)).toEqual(PLAN_NEXT_STEPS.map((s) => s.key))
    // f4 is a new field, so the plan has started
    expect(progress.started).toBe(true)
    expect(progress.firstIncompleteStep).toBe("cultivations")
    expect(step("cultivations")?.pending).toEqual(["f1", "f4"])
    expect(step("fertilizers")?.pending).toEqual(["f1", "f2", "f4"])
    expect(step("harvests")?.pending).toEqual([grass.b_lu])
    expect(progress.fieldStatus.get("f3")).toBe("dropped")
  })

  it("is complete once every blocking item is recorded; catch crops only give notices", () => {
    const { data, grass } = farm2026()
    const wheat = arable("f1", "wheat", "cereal", 2027)
    const maize = arable("f4", "maize", "maize", 2027)
    data.cultivations.get("f1")?.push(wheat)
    data.cultivations.set("f4", [
      maize,
      cultivation("f4", "nl_428", "catchcrop", day(2027, 9, 20), day(2028, 3, 1)),
    ])
    for (const b_id of ["f1", "f2", "f4"]) {
      const list = data.fertilizerApplications.get(b_id) ?? []
      list.push({ p_app_id: `${b_id}-2027`, p_id: "p1", p_app_date: day(2027, 3, 1) })
      data.fertilizerApplications.set(b_id, list)
    }
    for (const c of [wheat, maize, grass]) {
      data.harvests.set(c.b_lu, [
        { b_id_harvesting: `h-${c.b_lu}`, b_lu: c.b_lu, b_lu_harvest_date: day(2027, 8, 1) },
      ])
    }
    const progress = evaluateSeasonPlanProgress(data, 2027)
    expect(progress.complete).toBe(true)
    // f4 has gele mosterd after its main cultivation, f1 has nothing after it
    expect(progress.steps.find((s) => s.step === "catch_crops")?.notices).toEqual(["f1"])
  })

  it("counts a crop of the category catchcrop as a catch crop, like the catch crop step", () => {
    const data = emptyData([field("f1", day(2020, 1, 1))])
    data.cultivations.set("f1", [
      arable("f1", "maize", "maize", 2027),
      cultivation("f1", "own_mix", "catchcrop", day(2027, 9, 20), day(2028, 3, 1)),
    ])
    const progress = evaluateSeasonPlanProgress(data, 2027)
    expect(progress.steps.find((s) => s.step === "catch_crops")?.notices).toEqual([])
  })

  it("does not count a field that ended in the year before as a start of the plan", () => {
    const data = emptyData([
      field("f1", day(2020, 1, 1)),
      field("f2", day(2020, 1, 1), day(2026, 3, 1)),
    ])
    data.cultivations.set("f1", [arable("f1", "wheat", "cereal", 2026)])
    const progress = evaluateSeasonPlanProgress(data, 2027)
    expect(progress.fieldStatus.get("f2")).toBe("dropped")
    expect(progress.started).toBe(false)
    expect(getResumeStep(summarizeSeasonPlanProgress(progress))).toBe("start")
  })
})

describe("getResumeStep", () => {
  it("opens the first incomplete step once started, and the last step when complete", () => {
    const { data } = farm2026()
    const summary = summarizeSeasonPlanProgress(evaluateSeasonPlanProgress(data, 2027))
    expect(getResumeStep(summary)).toBe("cultivations")
    expect(getResumeStep({ ...summary, complete: true, firstIncompleteStep: null })).toBe(
      "harvests",
    )
  })
})

describe("resolveSeasonPlanTargetFromData", () => {
  const lastNormsYear = Number(NORMS_YEARS.at(-1))

  it("offers the current and the next year when both have norms", () => {
    const data = emptyData([field("f1", day(2020, 1, 1))])
    data.cultivations.set("f1", [arable("f1", "wheat", "cereal", lastNormsYear - 2)])
    expect(resolveSeasonPlanTargetFromData(data, lastNormsYear - 1)).toEqual({
      targetYear: lastNormsYear - 1,
      complete: false,
      availableYears: [lastNormsYear - 1, lastNormsYear],
    })
  })

  it("does not offer a year without norms", () => {
    const data = emptyData([field("f1", day(2020, 1, 1))])
    data.cultivations.set("f1", [arable("f1", "wheat", "cereal", lastNormsYear - 1)])
    expect(resolveSeasonPlanTargetFromData(data, lastNormsYear)?.availableYears).toEqual([
      lastNormsYear,
    ])
    expect(resolveSeasonPlanTargetFromData(data, lastNormsYear + 1)).toBeNull()
  })
})
