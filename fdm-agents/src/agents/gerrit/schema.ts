import { z } from "zod"
import type { ProposedApplication, SimulatedFieldPlan } from "../../tools/fertilizer-planner"

/**
 * Zod schema for the explanation of a group of fields that receive the same applications.
 */
export const FieldSummarySchema = z.object({
  b_ids: z.array(z.string()).min(1).describe("IDs of the fields this explanation applies to"),
  fieldSummary: z
    .string()
    .describe("Brief Dutch explanation (≤ 75 words) specific to these fields"),
})

/**
 * Zod schema for the final answer of the Gerrit agent: the explanations only. The applications
 * are taken from the last `simulateFarmPlan` call (see {@link assembleFertilizerPlan}), so the
 * agent does not have to write the whole plan again and the plan shown is the one it checked.
 * This schema is used with LangChain's `responseFormat` to guarantee structured output.
 */
export const FertilizerPlanSchema = z.object({
  summary: z.string().describe("Dutch explanation of the plan (< 250 words)"),
  fieldSummaries: z
    .array(FieldSummarySchema)
    .describe("Explanations per group of fields with identical applications"),
})

/** TypeScript type inferred from the FertilizerPlanSchema. */
export type FertilizerPlanOutput = z.infer<typeof FertilizerPlanSchema>

/** A field of an assembled fertilizer plan. */
export interface FertilizerPlanField {
  b_id: string
  fieldSummary?: string
  applications: ProposedApplication[]
}

/** A fertilizer plan: the summary, and the applications and explanation per field. */
export interface FertilizerPlan {
  summary: string
  plan: FertilizerPlanField[]
}

/**
 * Combines the final answer of the Gerrit agent with the last simulated plan.
 *
 * @param final - The structured final answer, or `undefined` when the agent gave none.
 * @param simulatedFields - The fields of the last `simulateFarmPlan` call.
 * @returns The plan, with one entry per simulated field that has applications.
 */
export function assembleFertilizerPlan(
  final: FertilizerPlanOutput | undefined,
  simulatedFields: SimulatedFieldPlan[],
): FertilizerPlan {
  const summaryByField = new Map<string, string>()
  for (const { b_ids, fieldSummary } of final?.fieldSummaries ?? []) {
    for (const b_id of b_ids) summaryByField.set(b_id, fieldSummary)
  }
  return {
    summary: final?.summary ?? "",
    plan: simulatedFields
      .filter((field) => field.applications.length > 0)
      .map((field) => ({
        b_id: field.b_id,
        fieldSummary: summaryByField.get(field.b_id),
        applications: field.applications,
      })),
  }
}
