import { renderToBuffer } from "@react-pdf/renderer"
import { createElement } from "react"
import type { ReportBranding } from "../pdf/branding"
import type { ReportType } from "../registry"
import type { BbwpReport } from "./types"
import { type BbwpInput, collectBbwpInput, computeBbwpData, getBbwpInputHash } from "./data"
import { BbwpPdf } from "./pdf/BbwpPdf"
import { BBWP_SCHEMA_VERSION, bbwpBlocks, bbwpReportSchema } from "./schema"

/**
 * Renders the PDF of a BBWP report.
 *
 * @param report - The content of the report, from `computeBbwpData`.
 * @param branding - Name and images shown in the PDF.
 * @returns The PDF file.
 */
export async function renderBbwpPdf(report: BbwpReport, branding: ReportBranding): Promise<Buffer> {
  const document = createElement(BbwpPdf, {
    data: { ...report, config: branding },
  }) as unknown as Parameters<typeof renderToBuffer>[0]
  return renderToBuffer(document)
}

/** The BedrijfsBodemWaterPlan ("BBWP") as a report type. */
export const bbwpReportType: ReportType<BbwpInput, BbwpReport> = {
  id: "bbwp",
  label: "BedrijfsBodemWaterPlan",
  description:
    "The soil and water scores of a farm for one year (the nine BBWP indicators of the Open Bodem Index, with and without measures), the measures taken and the fields that need attention, per field and for the farm.",
  schemaVersion: BBWP_SCHEMA_VERSION,
  outputSchema: bbwpReportSchema,
  blocks: Object.entries(bbwpBlocks).map(([id, block]) => ({
    id,
    description: block.description,
  })),
  storagePrefix: "bbwp",
  collectInput: (fdm, principal_id, b_id_farm, year, parameters) =>
    collectBbwpInput(fdm, principal_id, b_id_farm, year, parameters),
  hashInput: getBbwpInputHash,
  // The input holds only the farm's own data of the year, so it is stored whole
  pruneInput: (input) => input,
  computeOutput: (fdm, input, options) =>
    computeBbwpData(fdm, input, { nmiApiKey: options.nmiApiKey }),
  renderPdf: renderBbwpPdf,
}
