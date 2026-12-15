import type { FdmType } from "@nmi-agro/fdm-core"
import type { z } from "zod"
import type { ReportBranding } from "./fertilizer-plan/types"

/** A named part of a report type's content, with a plain-language description. */
export interface ReportBlock {
  /** Name of the block, also the key of its data in the output where it has one. */
  id: string
  /** What the block contains, in plain language. */
  description: string
}

/** The parameters a report is generated with, stored as `b_report_parameters`. */
export type ReportParameters = {
  /**
   * The data request the report is made for, when that request asks for a report of only the
   * matching fields (`b_request_matching_fields_only`). Without it, the report covers the whole
   * farm.
   */
  b_id_request?: string
}

/**
 * A report type: what a report contains, how its input is collected, how its content is
 * calculated and how it is rendered. Register new types in {@link reportTypes}.
 *
 * @typeParam TInput - The collected input of the report.
 * @typeParam TOutput - The content of the report, its JSON rendition.
 */
export interface ReportType<TInput, TOutput> {
  /** Stable ID, stored as `b_report_type`. */
  id: string
  /** Dutch name shown in the app. */
  label: string
  /** What the report contains, in plain language. */
  description: string
  /** Version of the JSON schema of the output, stored with each report. */
  schemaVersion: string
  /** Schema of the output; exported as JSON Schema by {@link getReportJsonSchema}. */
  outputSchema: z.ZodType<TOutput>
  /** The blocks the content consists of. */
  blocks: ReportBlock[]
  /** Prefix of the storage key of the PDF. */
  storagePrefix: string
  /**
   * Collects the input of a farm for a year, with the parameters of the report. Needs read access
   * to the farm.
   */
  collectInput(
    fdm: FdmType,
    principal_id: string,
    b_id_farm: string,
    year: number,
    parameters: ReportParameters,
  ): Promise<TInput>
  /** Hash of the input; a report is up to date while the hash of the current input equals it. */
  hashInput(input: TInput): string
  /** The part of the input that is stored with the report. */
  pruneInput(input: TInput): unknown
  /** Calculates the content of the report. */
  computeOutput(
    fdm: FdmType,
    input: TInput,
    options: { nmiApiKey: string | undefined },
  ): Promise<TOutput>
  /** Renders the PDF of the report. */
  renderPdf(output: TOutput, branding: ReportBranding): Promise<Buffer>
}

/** Any registered report type. */
// oxlint-disable-next-line typescript/no-explicit-any -- the registry holds types with different inputs and outputs
export type AnyReportType = ReportType<any, any>
