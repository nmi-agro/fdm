import { beforeEach, describe, expect, it, vi } from "vitest"
import { prefetchFarmData } from "./prefetch"

const invokes: { name: string; args: any; config: any }[] = []
let failing = new Set<string>()

vi.mock("../../tools/fertilizer-planner", () => ({
  createFertilizerPlannerTools: vi.fn(() =>
    [
      "getFarmFields",
      "getFarmNutrientAdvice",
      "getFarmLegalNorms",
      "searchFertilizers",
      "simulateFarmPlan",
      "getCropFertilizerGuide",
    ].map((name) => ({
      name,
      invoke: async (args: any, config: any) => {
        invokes.push({ name, args, config })
        if (failing.has(name)) throw new Error(`${name} failed`)
        return { tool: name, args }
      },
    })),
  ),
}))

const context = { principalId: "principal-1", b_id_farm: "farm-1", calendar: "2025" }
const fields = { b_ids: ["field-1", "field-2"], b_lu_catalogues: ["nl_265"] }

describe("prefetchFarmData", () => {
  beforeEach(() => {
    invokes.length = 0
    failing = new Set()
    vi.spyOn(console, "warn").mockImplementation(() => {})
  })

  it("should fetch the guide, advice, norms and fertilizers per type with the run context", async () => {
    const block = await prefetchFarmData({} as any, context, fields, "nmi-key")

    expect(invokes.map((call) => [call.name, call.args])).toEqual([
      ["getCropFertilizerGuide", { b_lu_catalogues: ["nl_265"] }],
      ["getFarmNutrientAdvice", { b_ids: ["field-1", "field-2"] }],
      ["getFarmLegalNorms", { b_id_farm: "farm-1", b_ids: ["field-1", "field-2"] }],
      ["searchFertilizers", { b_id_farm: "farm-1", p_type: "manure" }],
      ["searchFertilizers", { b_id_farm: "farm-1", p_type: "mineral" }],
      ["searchFertilizers", { b_id_farm: "farm-1", p_type: "compost" }],
    ])
    expect(invokes.every((call) => call.config.configurable === context)).toBe(true)
    expect(block).toContain("VOORAF OPGEHAALDE GEGEVENS")
    expect(block).toContain("### getFarmNutrientAdvice")
    expect(block).toContain("### searchFertilizers (p_type: compost)")
  })

  it("should pass the NMI API key to the tools", async () => {
    const { createFertilizerPlannerTools } = await import("../../tools/fertilizer-planner")
    await prefetchFarmData({} as any, context, fields, "nmi-key")
    expect(createFertilizerPlannerTools).toHaveBeenLastCalledWith(expect.anything(), {
      nmiApiKey: "nmi-key",
    })
  })

  it("should leave out a part that fails", async () => {
    failing = new Set(["getFarmNutrientAdvice"])
    const block = await prefetchFarmData({} as any, context, fields)
    expect(block).not.toContain("### getFarmNutrientAdvice")
    expect(block).toContain("### getFarmLegalNorms")
  })

  it("should return an empty string when nothing could be fetched", async () => {
    failing = new Set([
      "getCropFertilizerGuide",
      "getFarmNutrientAdvice",
      "getFarmLegalNorms",
      "searchFertilizers",
    ])
    expect(await prefetchFarmData({} as any, context, fields)).toBe("")
  })
})
