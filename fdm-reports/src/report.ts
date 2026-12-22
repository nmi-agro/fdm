import type { FdmType, Report } from "@nmi-agro/fdm-core"
import { addReport, checkPermission, removeReport } from "@nmi-agro/fdm-core"
import { buildObjectKey, type FileStorage } from "@nmi-agro/fdm-storage"
import { randomUUID } from "node:crypto"
import { z } from "zod"
import type { AnyReportType, ReportParameters } from "./registry"
import { bbwpReportType } from "./bbwp/index"
import { fertilizerPlanReportType } from "./fertilizer-plan/index"
import { getBrandingForReportType, type ReportBranding } from "./pdf/branding"

/** The registered report types, by ID. */
export const reportTypes: Readonly<Record<string, AnyReportType>> = {
  [fertilizerPlanReportType.id]: fertilizerPlanReportType,
  [bbwpReportType.id]: bbwpReportType,
}

/**
 * Returns a registered report type.
 *
 * @param b_report_type - The ID of the type, for example `"fertilizer_plan"`.
 * @returns The report type.
 * @throws {Error} When no type with this ID is registered.
 */
export function getReportType(b_report_type: string): AnyReportType {
  // Own properties only, so names such as "constructor" are not mistaken for a type
  if (!Object.hasOwn(reportTypes, b_report_type)) {
    throw new Error(`Unknown report type: ${b_report_type}`)
  }
  return reportTypes[b_report_type]
}

/**
 * Returns the JSON Schema of the content of a report type, with its version.
 *
 * @param b_report_type - The ID of the type.
 * @returns The JSON Schema (draft 2020-12) and the schema version stored with each report.
 */
export function getReportJsonSchema(b_report_type: string): {
  schemaVersion: string
  jsonSchema: Record<string, unknown>
} {
  const type = getReportType(b_report_type)
  return {
    schemaVersion: type.schemaVersion,
    jsonSchema: z.toJSONSchema(type.outputSchema) as Record<string, unknown>,
  }
}

/** The first year a report can be generated for. */
const FIRST_REPORT_YEAR = 2020

/**
 * Checks whether a report can be generated for a year: from 2020 up to and including next year.
 * A report about a later year would hold no data yet.
 *
 * @param year - The calendar year.
 * @returns `true` when a report can be generated for the year.
 */
export function isReportYear(year: number): boolean {
  return Number.isInteger(year) && year >= FIRST_REPORT_YEAR && year <= new Date().getFullYear() + 1
}

/** Input for {@link establishReport}. */
export interface EstablishReportInput {
  /** The FDM instance. */
  fdm: FdmType
  /** The principal generating the report. Needs write access to the farm. */
  principal_id: string
  /** The farm. */
  b_id_farm: string
  /** The report type, for example `"fertilizer_plan"`. */
  b_report_type: string
  /** Calendar year of the report, see {@link isReportYear}. */
  year: number
  /** Storage for the PDF. */
  storage: FileStorage
  /** NMI API key, used for example for the nutrient advice. */
  nmiApiKey: string | undefined
  /** Name and images shown in the PDF. */
  branding: ReportBranding
  /**
   * The data request the report is made for, when that request asks for a report of only the
   * matching fields. Leave it out for a report of the whole farm.
   */
  b_id_request?: string
}

/**
 * Reads the parameters a report was generated with from its stored `b_report_parameters`.
 *
 * @param stored - The stored parameters.
 * @returns The parameters; unknown keys are left out.
 */
function toReportParameters(stored: Record<string, unknown> | null | undefined): ReportParameters {
  const b_id_request = stored?.b_id_request
  return typeof b_id_request === "string" ? { b_id_request } : {}
}

/**
 * Generates a report for a farm and year: collects the input, calculates the content, checks it
 * against the schema of the type, stores the PDF and saves the report with its input and output.
 *
 * The PDF is uploaded before the report is saved, so a saved report always has a file. When
 * saving the report fails, the uploaded file is deleted again. Write access to the farm is checked
 * first, so a principal who may only read the farm does not start the work.
 *
 * @param input - Farm, report type, year, storage, NMI API key and branding.
 * @returns The ID of the new report.
 * @throws {Error} When the principal has no write access to the farm, before any input is read.
 * @example
 * ```ts
 * const b_id_report = await establishReport({ fdm, principal_id, b_id_farm, b_report_type: "fertilizer_plan", year: 2026, storage, nmiApiKey, branding })
 * ```
 */
export async function establishReport(input: EstablishReportInput): Promise<string> {
  const { fdm, principal_id, b_id_farm, year, storage } = input
  const type = getReportType(input.b_report_type)
  if (!isReportYear(year)) {
    throw new Error(`No report can be generated for the year ${year}`)
  }
  // Fail early, before the scores, the PDF and the upload: saving needs this access too, and
  // `addReport` checks it again when it saves
  await checkPermission(fdm, "farm", "write", b_id_farm, principal_id, "establishReport")

  const generatedAt = new Date()
  const parameters: ReportParameters = input.b_id_request
    ? { b_id_request: input.b_id_request }
    : {}
  const collected = await type.collectInput(fdm, principal_id, b_id_farm, year, parameters)
  const hash = type.hashInput(collected)
  const computed = await type.computeOutput(fdm, collected, { nmiApiKey: input.nmiApiKey })
  // The content as it is stored (jsonb): undefined values drop out, non-finite numbers become null
  const asStored: unknown = JSON.parse(JSON.stringify(computed))
  // The JSON rendition must match its published schema; never save a report that does not
  const checked = type.outputSchema.safeParse(asStored)
  if (!checked.success) {
    const fields = checked.error.issues.map((issue) => issue.path.join(".")).join(", ")
    throw new Error(
      `The content of the ${type.id} report does not match its schema ${type.schemaVersion} at: ${fields}`,
    )
  }
  const output = checked.data
  const pdf = await type.renderPdf(output, getBrandingForReportType(input.branding, type.id))

  const objectKey = buildObjectKey(type.storagePrefix, randomUUID(), "pdf")
  await storage.upload(objectKey, pdf, "application/pdf")
  try {
    return await addReport(
      fdm,
      principal_id,
      b_id_farm,
      {
        b_report_type: type.id,
        b_report_year: year,
        b_report_parameters: parameters,
        b_report_hash: hash,
        b_report_input: type.pruneInput(collected),
        b_report_output: output,
        b_report_schema_version: type.schemaVersion,
        b_report_file_path: objectKey,
      },
      generatedAt,
    )
  } catch (error) {
    await storage.delete(objectKey).catch(() => {})
    throw error
  }
}

/**
 * Removes a report and its PDF. The report is removed first; when the PDF cannot be deleted
 * afterwards, the error is returned so the caller can report the leftover file.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal removing the report. Needs write access to the report.
 * @param report - The report, from `getReport` or `getReports`.
 * @param storage - Storage that holds the PDF.
 * @returns `undefined`, or the error of deleting the PDF.
 */
export async function removeReportWithFile(
  fdm: FdmType,
  principal_id: string,
  report: Pick<Report, "b_id_report" | "b_report_file_path">,
  storage: FileStorage,
): Promise<unknown> {
  await removeReport(fdm, principal_id, report.b_id_report)
  if (!report.b_report_file_path) return undefined
  try {
    await storage.delete(report.b_report_file_path)
    return undefined
  } catch (error) {
    return error
  }
}

/**
 * Whether a saved report still matches the current data of the farm.
 *
 * - `fresh`: the data the report is based on has not changed ("actueel").
 * - `expired`: the data or the calculation method has changed since ("verouderd").
 * - `unknown`: the current data could not be read, or the type is not registered.
 */
export type ReportStatus = "fresh" | "expired" | "unknown"

/**
 * Creates a function that returns the status of the saved reports of a farm. The current input
 * of each type, year and data request is collected once, and only when a report of it is checked,
 * one after the other to limit the database load.
 *
 * @param fdm - The FDM instance.
 * @param principal_id - The principal reading the reports. Needs read access to the farm.
 * @param b_id_farm - The farm.
 * @returns A function that returns the status of a report of this farm.
 */
export function createReportStatusChecker(
  fdm: FdmType,
  principal_id: string,
  b_id_farm: string,
): (
  report: Pick<Report, "b_report_type" | "b_report_year" | "b_report_hash" | "b_report_parameters">,
) => Promise<ReportStatus> {
  const hashes = new Map<string, Promise<string | undefined>>()
  let previous: Promise<unknown> = Promise.resolve()

  return async (report) => {
    const parameters = toReportParameters(report.b_report_parameters)
    const key = `${report.b_report_type}:${report.b_report_year}:${parameters.b_id_request ?? "farm"}`
    let hash = hashes.get(key)
    if (!hash) {
      hash = previous.then(async () => {
        try {
          const type = getReportType(report.b_report_type)
          const input = await type.collectInput(
            fdm,
            principal_id,
            b_id_farm,
            report.b_report_year,
            parameters,
          )
          return type.hashInput(input)
        } catch {
          return undefined
        }
      })
      hashes.set(key, hash)
      previous = hash
    }
    const current = await hash
    if (current === undefined) return "unknown"
    return current === report.b_report_hash ? "fresh" : "expired"
  }
}
