import { renderToBuffer } from "@react-pdf/renderer"
import { createElement } from "react"
import type { ReportBranding } from "../pdf/branding"
import type { ReportType } from "../registry"
import type { FertilizerPlanReport } from "./types"
import {
  collectFertilizerPlanInput,
  computeFertilizerPlanData,
  getFertilizerPlanInputHash,
  type FertilizerPlanInput,
} from "./data"
import { FertilizerPlanPdf } from "./pdf/FertilizerPlanPdf"
import {
  FERTILIZER_PLAN_SCHEMA_VERSION,
  fertilizerPlanBlocks,
  fertilizerPlanReportSchema,
} from "./schema"

/**
 * Renders the PDF of a fertilizer plan.
 *
 * @param report - The content of the plan, from `computeFertilizerPlanData`.
 * @param branding - Name and images shown in the PDF.
 * @returns The PDF file.
 */
export async function renderFertilizerPlanPdf(
  report: FertilizerPlanReport,
  branding: ReportBranding,
): Promise<Buffer> {
  const document = createElement(FertilizerPlanPdf, {
    data: { ...report, config: branding },
  }) as unknown as Parameters<typeof renderToBuffer>[0]
  return renderToBuffer(document)
}

/**
 * Reduces the collected input of a fertilizer plan to what is stored with the report: the
 * fertilizer and cultivation catalogues only keep the entries the farm uses in that year. The
 * hash is still calculated over the full input.
 *
 * @param input - The input from `collectFertilizerPlanInput`.
 * @returns The input without unused catalogue entries.
 */
export function pruneFertilizerPlanInput(input: FertilizerPlanInput): FertilizerPlanInput {
  const usedFertilizers = new Set(
    input.fields.flatMap((field) => field.fertilizerApplications.map((app) => app.p_id)),
  )
  const usedCultivations = new Set(
    input.fields.flatMap((field) => field.cultivations.map((c) => c.b_lu_catalogue)),
  )
  return {
    ...input,
    fertilizersCatalogue: input.fertilizersCatalogue.filter((f) => usedFertilizers.has(f.p_id)),
    cultivationsCatalogue: input.cultivationsCatalogue.filter((c) =>
      usedCultivations.has(c.b_lu_catalogue),
    ),
  }
}

/** The fertilizer plan ("Bemestingsplan") as a report type. */
export const fertilizerPlanReportType: ReportType<FertilizerPlanInput, FertilizerPlanReport> = {
  id: "fertilizer_plan",
  label: "Bemestingsplan",
  description:
    "Usage norms and their filling, nutrient advice, planned fertilizer applications and the organic matter balance of a farm for one year, per field and for the farm.",
  schemaVersion: FERTILIZER_PLAN_SCHEMA_VERSION,
  outputSchema: fertilizerPlanReportSchema,
  blocks: Object.entries(fertilizerPlanBlocks).map(([id, block]) => ({
    id,
    description: block.description,
  })),
  storagePrefix: "bemestingsplan",
  collectInput: (fdm, principal_id, b_id_farm, year, parameters) =>
    collectFertilizerPlanInput(fdm, principal_id, b_id_farm, year, parameters),
  hashInput: getFertilizerPlanInputHash,
  pruneInput: pruneFertilizerPlanInput,
  computeOutput: (fdm, input, options) =>
    computeFertilizerPlanData(fdm, input, { nmiApiKey: options.nmiApiKey }),
  renderPdf: renderFertilizerPlanPdf,
}
