import { describe, expect, it } from "vitest"
import type { ImportFarmStep } from "./schemas"
import { lacksOnlyGrazingCount } from "./grazing-count"

function grazing(change: Partial<ImportFarmStep> = {}, args: Record<string, unknown> = {}) {
  return {
    functionName: "addGrazing",
    status: "invalid",
    warnings: ["missing_grazing_count"],
    arguments: {
      l_id_grazing_source: "g1",
      l_id_herd_source: null,
      b_id_source: "f1",
      l_grazing_start: "2023-06-01",
      l_grazing_end: "2023-06-10",
      ...args,
    },
    ...change,
  } as ImportFarmStep
}

describe("lacksOnlyGrazingCount", () => {
  it.each([
    [["missing_grazing_count"]],
    [["invalid_grazing_count"]],
    [["missing_cattle_type", "missing_grazing_count"]],
  ])("is true for a grazing with %j", (warnings) => {
    expect(lacksOnlyGrazingCount(grazing({ warnings }))).toBe(true)
  })

  it.each<[string, ImportFarmStep]>([
    ["a corrected grazing", grazing({ status: "corrected" })],
    ["another problem", grazing({ warnings: ["missing_grazing_count", "unknown_cattle_type"] })],
    ["no count problem", grazing({ warnings: ["missing_cattle_type"] })],
    ["no field", grazing({}, { b_id_source: null })],
    ["no end date", grazing({}, { l_grazing_end: null })],
    ["another step", grazing({ functionName: "addHerd" } as Partial<ImportFarmStep>)],
  ])("is false for %s", (_, step) => {
    expect(lacksOnlyGrazingCount(step)).toBe(false)
  })
})
