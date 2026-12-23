import { describe, expect, it } from "vitest"
import { assembleFertilizerPlan, FertilizerPlanSchema } from "./schema"

const application = {
  p_id_catalogue: "fert-1",
  p_app_amount: 1000,
  p_app_date: "2025-04-01",
  p_app_method: "broadcasting",
}

describe("FertilizerPlanSchema", () => {
  it("should accept a summary with explanations per group of fields", () => {
    const result = FertilizerPlanSchema.safeParse({
      summary: "Samenvatting",
      fieldSummaries: [{ b_ids: ["field-1", "field-2"], fieldSummary: "Uitleg" }],
    })
    expect(result.success).toBe(true)
  })

  it("should reject a group without fields", () => {
    const result = FertilizerPlanSchema.safeParse({
      summary: "Samenvatting",
      fieldSummaries: [{ b_ids: [], fieldSummary: "Uitleg" }],
    })
    expect(result.success).toBe(false)
  })
})

describe("assembleFertilizerPlan", () => {
  it("should take the applications from the simulation and the explanations from the answer", () => {
    const plan = assembleFertilizerPlan(
      {
        summary: "Samenvatting",
        fieldSummaries: [
          { b_ids: ["field-1", "field-2"], fieldSummary: "Gedeelde uitleg" },
          { b_ids: ["field-3"], fieldSummary: "Eigen uitleg" },
        ],
      },
      [
        { b_id: "field-1", applications: [application] },
        { b_id: "field-2", applications: [application] },
        { b_id: "field-3", applications: [{ ...application, p_app_amount: 500 }] },
      ],
    )
    expect(plan).toEqual({
      summary: "Samenvatting",
      plan: [
        { b_id: "field-1", fieldSummary: "Gedeelde uitleg", applications: [application] },
        { b_id: "field-2", fieldSummary: "Gedeelde uitleg", applications: [application] },
        {
          b_id: "field-3",
          fieldSummary: "Eigen uitleg",
          applications: [{ ...application, p_app_amount: 500 }],
        },
      ],
    })
  })

  it("should leave out fields without applications", () => {
    const plan = assembleFertilizerPlan({ summary: "", fieldSummaries: [] }, [
      { b_id: "field-1", applications: [] },
      { b_id: "field-2", applications: [application] },
    ])
    expect(plan.plan.map((field) => field.b_id)).toEqual(["field-2"])
  })

  it("should keep the simulated plan when there is no final answer", () => {
    const plan = assembleFertilizerPlan(undefined, [
      { b_id: "field-1", applications: [application] },
    ])
    expect(plan).toEqual({
      summary: "",
      plan: [{ b_id: "field-1", fieldSummary: undefined, applications: [application] }],
    })
  })
})
