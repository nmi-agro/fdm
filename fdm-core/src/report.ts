import { and, desc, eq } from "drizzle-orm"
import type { PrincipalId } from "./authorization.types"
import type { FdmType } from "./fdm.types"
import type { Report, ReportToAdd, ReportWithOutput } from "./report.types"
import { checkPermission } from "./authorization"
import * as schema from "./db/schema"
import { handleError } from "./error"
import { lockFarmOf } from "./farm-scope"
import { createId } from "./id"
import { expireSharings } from "./report-sharing"
import { getCurrentSharings } from "./report-sharing-state"

/** The columns of a report without its input and output. */
const reportColumns = {
  b_id_report: schema.reports.b_id_report,
  b_report_type: schema.reports.b_report_type,
  b_report_year: schema.reports.b_report_year,
  b_report_parameters: schema.reports.b_report_parameters,
  b_report_hash: schema.reports.b_report_hash,
  b_report_schema_version: schema.reports.b_report_schema_version,
  b_report_file_path: schema.reports.b_report_file_path,
} as const satisfies Record<
  Exclude<
    keyof schema.reportsTypeSelect,
    "b_report_input" | "b_report_output" | "created" | "updated"
  >,
  unknown
>
const reportEstablishingColumns = {
  b_id_farm: schema.reportEstablishing.b_id_farm,
  b_report_date: schema.reportEstablishing.b_report_date,
} as const satisfies Record<
  Exclude<keyof schema.reportEstablishingTypeSelect, "b_id_report" | "created" | "updated">,
  unknown
>

/**
 * Lists the reports of a farm, newest year first, without their content.
 *
 * The year is the year the report is about, not the year it was generated in.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The principal requesting the reports. Needs read access to the farm.
 * @param b_id_farm The ID of the farm.
 * @param filter Optional filter on the report type (for example `"fertilizer_plan"`) and the year.
 * @returns The reports of the farm.
 */
export async function getReports(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.reportEstablishingTypeSelect["b_id_farm"],
  filter: { b_report_type?: string; b_report_year?: number } = {},
): Promise<Report[]> {
  try {
    const { b_report_type, b_report_year } = filter
    if (typeof b_report_year === "number" && !Number.isInteger(b_report_year)) {
      throw new Error(`Unsupported year: ${b_report_year}`)
    }
    await checkPermission(fdm, "farm", "read", b_id_farm, principal_id, "getReports")

    return await fdm
      .select({ ...reportColumns, ...reportEstablishingColumns })
      .from(schema.reportEstablishing)
      .innerJoin(
        schema.reports,
        eq(schema.reportEstablishing.b_id_report, schema.reports.b_id_report),
      )
      .where(
        and(
          eq(schema.reportEstablishing.b_id_farm, b_id_farm),
          b_report_type ? eq(schema.reports.b_report_type, b_report_type) : undefined,
          typeof b_report_year === "number"
            ? eq(schema.reports.b_report_year, b_report_year)
            : undefined,
        ),
      )
      .orderBy(desc(schema.reports.b_report_year), desc(schema.reportEstablishing.b_report_date))
  } catch (e) {
    throw handleError(e, "Exception for getReports", { principal_id, b_id_farm, ...filter })
  }
}

/**
 * Gets a report with its content (`b_report_output`), the JSON rendition of the report, and the
 * name of its farm.
 *
 * The collected input the report was calculated from is never returned. An organization a report
 * is shared with may read it, see `shareReport`.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The principal requesting the report. Needs read access to the report.
 * @param b_id_report The ID of the report.
 * @returns The report, or `undefined` when it does not exist.
 */
export async function getReport(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_report: schema.reportsTypeSelect["b_id_report"],
): Promise<ReportWithOutput | undefined> {
  try {
    await checkPermission(fdm, "report", "read", b_id_report, principal_id, "getReport")
    // A report submitted for a data request whose end date of access passed is no longer shared:
    // when that ends a sharing now, the permission is checked again without it
    if ((await expireSharings(fdm, { b_id_report })) > 0) {
      await checkPermission(fdm, "report", "read", b_id_report, principal_id, "getReport")
    }

    const found = await fdm
      .select({
        ...reportColumns,
        b_report_output: schema.reports.b_report_output,
        ...reportEstablishingColumns,
        b_name_farm: schema.farms.b_name_farm,
      })
      .from(schema.reports)
      .leftJoin(
        schema.reportEstablishing,
        eq(schema.reports.b_id_report, schema.reportEstablishing.b_id_report),
      )
      .leftJoin(schema.farms, eq(schema.reportEstablishing.b_id_farm, schema.farms.b_id_farm))
      .where(eq(schema.reports.b_id_report, b_id_report))
      .limit(1)

    return found[0]
  } catch (e) {
    throw handleError(e, "Exception for getReport", { principal_id, b_id_report })
  }
}

/**
 * Adds a report to a farm.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The principal adding the report. Needs write access to the farm.
 * @param b_id_farm The ID of the farm the report is about.
 * @param report The report: its type, year, parameters, input hash, input, output, schema version and the path of its PDF.
 * @param b_report_date The date the report was generated. Now by default.
 * @returns The ID of the new report.
 */
export async function addReport(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_farm: schema.reportEstablishingTypeInsert["b_id_farm"],
  report: ReportToAdd,
  b_report_date?: schema.reportEstablishingTypeInsert["b_report_date"],
): Promise<string> {
  try {
    return await fdm.transaction(async (tx) => {
      await checkPermission(tx, "farm", "write", b_id_farm, principal_id, "addReport")

      const b_id_report = createId()
      await tx.insert(schema.reports).values({ ...report, b_id_report })
      await tx.insert(schema.reportEstablishing).values({ b_id_report, b_id_farm, b_report_date })
      return b_id_report
    })
  } catch (e) {
    throw handleError(e, "Exception for addReport", {
      principal_id,
      b_id_farm,
      b_report_type: report.b_report_type,
      b_report_year: report.b_report_year,
    })
  }
}

/**
 * Removes a report.
 *
 * Removes the record only; deleting its PDF from storage is up to the caller.
 *
 * @param fdm The FDM instance providing the connection to the database.
 * @param principal_id The principal removing the report. Needs write access to the report.
 * @param b_id_report The ID of the report.
 */
export async function removeReport(
  fdm: FdmType,
  principal_id: PrincipalId,
  b_id_report: schema.reportsTypeSelect["b_id_report"],
): Promise<void> {
  try {
    await fdm.transaction(async (tx) => {
      // Sharing takes the farm lock too, so a report cannot be shared while it is removed
      await lockFarmOf(tx, { b_id_report })
      await checkPermission(tx, "report", "write", b_id_report, principal_id, "removeReport")
      await expireSharings(tx, { b_id_report })
      if ((await getCurrentSharings(tx, { b_id_report })).length > 0) {
        throw new Error("Report is shared; withdraw it first")
      }

      // The establishing row refers to the report, so it goes first
      await tx
        .delete(schema.reportEstablishing)
        .where(eq(schema.reportEstablishing.b_id_report, b_id_report))
      await tx.delete(schema.reports).where(eq(schema.reports.b_id_report, b_id_report))
    })
  } catch (e) {
    throw handleError(e, "Exception for removeReport", { principal_id, b_id_report })
  }
}
