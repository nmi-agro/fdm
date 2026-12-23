import type { z } from "zod"
import type { ReportBranding } from "../pdf/branding"
import type { bbwpReportSchema } from "./schema"

/**
 * The content of a BBWP report, as calculated by `computeBbwpData`. Scores are on a 0–1 scale;
 * the PDF shows them on 0–100. This is the output stored with the report.
 */
export type BbwpReport = z.infer<typeof bbwpReportSchema>

/** The content of a BBWP report as rendered in its PDF: the report itself plus the branding. */
export type BbwpData = BbwpReport & { config: ReportBranding }
