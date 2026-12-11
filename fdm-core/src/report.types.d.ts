import * as schema from "./db/schema"

/**
 * A report of a farm without its content: what a list of reports shows. The collected input and
 * the output are left out, because they can be large and the input is never shown to recipients.
 */
export type Report = Omit<
  schema.reportsTypeSelect,
  "b_report_input" | "b_report_output" | "created" | "updated"
> &
  Omit<schema.reportEstablishingTypeSelect, "b_id_report" | "created" | "updated">

/**
 * A report with its content (`b_report_output`), the JSON rendition of the report, and the name
 * of its farm. The farm and date may be unknown. The collected input is never included.
 */
export type ReportWithOutput = Omit<
  schema.reportsTypeSelect,
  "b_report_input" | "created" | "updated"
> & {
  b_id_farm: string | null
  b_name_farm: string | null
  b_report_date: Date | null
}

/**
 * What a new report consists of, see {@link addReport}. A new report always has its content and
 * the schema version of that content; only reports made before reports existed lack them.
 */
export type ReportToAdd = Pick<
  schema.reportsTypeInsert,
  | "b_report_type"
  | "b_report_year"
  | "b_report_parameters"
  | "b_report_hash"
  | "b_report_input"
  | "b_report_file_path"
> & {
  b_report_output: NonNullable<schema.reportsTypeInsert["b_report_output"]>
  b_report_schema_version: NonNullable<schema.reportsTypeInsert["b_report_schema_version"]>
}
