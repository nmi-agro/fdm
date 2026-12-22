import type { OpenAPIHono, RouteHandler } from "@hono/zod-openapi"
import type { FdmType, getReport, getReports, Report } from "@nmi-agro/fdm-core"
import type {
  createReportStatusChecker,
  establishReport,
  ReportBranding,
  removeReportWithFile,
} from "@nmi-agro/fdm-reports"
import type { FileStorage } from "@nmi-agro/fdm-storage"
import { createRoute, z } from "@hono/zod-openapi"
import { isReportYear, reportTypes } from "@nmi-agro/fdm-reports"
import { FileNotFoundError } from "@nmi-agro/fdm-storage"
import type { ApiEnv, ApiPrincipalContext } from "../types"
import { ApiError, getErrorMessages } from "../error"
import { FarmIdSchema, ReportIdSchema } from "../fields"
import { assertFarmSizeSupported, type LimitServices } from "../limits"
import { guardIndicators } from "../operations/indicators"
import { rateLimitMiddleware } from "../rate-limit"
import {
  binaryResponse,
  commonErrorResponses,
  problemResponseDefinition,
  serializeDate,
  writeErrorResponses,
} from "../schemas"
import { requireStorage } from "../storage"

const WRITE_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"])

/** Defines the functions required by the report routes. */
export interface ReportServices extends LimitServices {
  getReports: typeof getReports
  getReport: typeof getReport
  establishReport: typeof establishReport
  removeReportWithFile: typeof removeReportWithFile
  createReportStatusChecker: typeof createReportStatusChecker
  getStorage: () => FileStorage | undefined
  getNmiApiKey: () => string | undefined
  getReportBranding: () => Promise<ReportBranding>
}

const ReportIdParamSchema = ReportIdSchema.openapi({ param: { name: "b_id_report", in: "path" } })

const YearSchema = z.string().regex(/^\d{4}$/, "year must be a four-digit calendar year.")

// The registered report types of fdm-reports
const ReportTypeSchema = z
  .enum(Object.keys(reportTypes) as [string, ...string[]])
  .describe(
    "Type of the report. `fertilizer_plan` is the yearly fertilizer plan (bemestingsplan); `bbwp` is the BedrijfsBodemWaterPlan with the soil and water scores of the farm.",
  )

const ReportContentSchema = z
  .record(z.string(), z.unknown())
  .describe(
    "The content of the report. It follows the JSON schema of the report type in the version given by `schemaVersion`.",
  )
  .openapi("ReportContent")

const ReportSchema = z
  .object({
    b_id_report: z.string().describe("Unique identifier of the report."),
    b_id_farm: FarmIdSchema.describe("Unique identifier of the farm."),
    b_report_type: z.string().describe("Type of the report, for example `fertilizer_plan`."),
    b_report_year: z.number().int().describe("Calendar year the report is about."),
    b_report_date: z
      .string()
      .describe("Date the data of the report was collected, in YYYY-MM-DD format."),
    b_report_schema_version: z
      .string()
      .nullable()
      .describe(
        "Version of the JSON schema of the report's content. `null` for reports generated before reports had a JSON rendition; those only have a PDF.",
      ),
    status: z
      .enum(["fresh", "expired", "unknown"])
      .describe(
        "Whether the report still matches the current data of the farm: `fresh` (nothing changed), `expired` (data or calculation method changed; generate a new report) or `unknown` (the current data could not be read).",
      ),
  })
  .openapi("Report")

const CreateReportBodySchema = z
  .object({
    b_report_type: ReportTypeSchema,
    b_report_year: z
      .number()
      .int()
      .min(2020)
      .describe("Calendar year of the report, from 2020 up to and including next year."),
  })
  .openapi("CreateReport")

const fileUnavailable = problemResponseDefinition(
  "Service unavailable — file storage is not configured on this server.",
)

const listReportsRoute = createRoute({
  operationId: "listReports",
  method: "get",
  path: "/farms/{b_id_farm}/reports",
  tags: ["Reports"],
  summary: "List the reports of a farm",
  description:
    "Returns the saved reports of the farm, newest year first, with whether each report still matches the current data. Checking the status reads the data of each year, so this request counts towards the NMI rate limit.",
  security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }],
  "x-badges": [{ name: "New", color: "#16a34a" }],
  request: {
    params: z.object({ b_id_farm: FarmIdSchema }),
    query: z.object({
      year: YearSchema.optional().describe("Return only the reports about this calendar year."),
      type: ReportTypeSchema.optional().describe("Return only the reports of this type."),
    }),
  },
  responses: {
    200: {
      description: "The reports.",
      content: { "application/json": { schema: z.array(ReportSchema) } },
    },
    ...commonErrorResponses,
  },
})

const createReportRoute = createRoute({
  operationId: "createReport",
  method: "post",
  path: "/farms/{b_id_farm}/reports",
  tags: ["Reports"],
  summary: "Generate a report",
  description:
    "Generates a report of the farm for a year and stores it as PDF and JSON. The fertilizer plan (`fertilizer_plan`) contains the usage norms and their filling, the nutrient advice, the planned doses and the organic matter balance, per field and for the farm. The BedrijfsBodemWaterPlan (`bbwp`) contains the nine BBWP soil indicator scores with and without the adopted measures and the BBWP score, per field and for the farm, the measures of the year and the fields that need attention. They are the same reports as in the web app. Generating takes a while for large farms. Counts towards the NMI rate limit.",
  security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }],
  "x-badges": [{ name: "New", color: "#16a34a" }],
  request: {
    params: z.object({ b_id_farm: FarmIdSchema }),
    body: {
      content: { "application/json": { schema: CreateReportBodySchema } },
      required: true,
    },
  },
  responses: {
    201: {
      description: "The new report.",
      content: { "application/json": { schema: ReportSchema } },
    },
    ...writeErrorResponses,
    422: problemResponseDefinition(
      "Unprocessable entity — the farm has more fields than the API supports.",
    ),
    503: problemResponseDefinition(
      "Service unavailable — file storage is not configured on this server, or the indicator scores a report needs are temporarily unavailable.",
    ),
  },
})

const getReportRoute = createRoute({
  operationId: "getReport",
  method: "get",
  path: "/reports/{b_id_report}",
  tags: ["Reports"],
  summary: "Get a report",
  description: "Returns a report with whether it still matches the current data.",
  security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }],
  "x-badges": [{ name: "New", color: "#16a34a" }],
  request: { params: z.object({ b_id_report: ReportIdParamSchema }) },
  responses: {
    200: {
      description: "The report.",
      content: { "application/json": { schema: ReportSchema } },
    },
    ...commonErrorResponses,
  },
})

const downloadReportPdfRoute = createRoute({
  operationId: "downloadReportPdf",
  method: "get",
  path: "/reports/{b_id_report}/pdf",
  tags: ["Reports"],
  summary: "Download a report as PDF",
  description: "Returns the PDF of the report.",
  security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }],
  "x-badges": [{ name: "New", color: "#16a34a" }],
  request: { params: z.object({ b_id_report: ReportIdParamSchema }) },
  responses: {
    200: binaryResponse("application/pdf", "The report."),
    ...commonErrorResponses,
    503: fileUnavailable,
  },
})

const downloadReportJsonRoute = createRoute({
  operationId: "downloadReportJson",
  method: "get",
  path: "/reports/{b_id_report}/json",
  tags: ["Reports"],
  summary: "Download a report as JSON",
  description:
    "Returns the content of the report as JSON. Its structure is described by the versioned JSON schema of the report type (see `b_report_schema_version`); fields are identified by `b_id`. Reports generated before reports had a JSON rendition only have a PDF and return 404.",
  security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }],
  "x-badges": [{ name: "New", color: "#16a34a" }],
  request: { params: z.object({ b_id_report: ReportIdParamSchema }) },
  responses: {
    200: {
      description: "The content of the report.",
      content: { "application/json": { schema: ReportContentSchema } },
    },
    ...commonErrorResponses,
  },
})

const deleteReportRoute = createRoute({
  operationId: "deleteReport",
  method: "delete",
  path: "/reports/{b_id_report}",
  tags: ["Reports"],
  summary: "Delete a report",
  description:
    "Permanently deletes a report and its PDF. A report that is shared with an organization cannot be deleted; the farm owner withdraws it in the app first.",
  security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }],
  "x-badges": [{ name: "New", color: "#16a34a" }],
  request: { params: z.object({ b_id_report: ReportIdParamSchema }) },
  responses: {
    204: { description: "Report deleted." },
    409: problemResponseDefinition("Conflict — the report is shared with an organization."),
    ...commonErrorResponses,
    503: fileUnavailable,
  },
})

/**
 * Registers the report routes on the API application.
 *
 * @param app - OpenAPI-enabled Hono application that receives the route registrations.
 * @param fdm - Database and service context used by route handlers and rate limiting.
 * @param services - Report service implementations invoked by the registered handlers.
 * @returns Nothing.
 * @example
 * ```ts
 * registerReportRoutes(app, fdm, services)
 * ```
 */
export function registerReportRoutes(
  app: OpenAPIHono<ApiEnv>,
  fdm: FdmType,
  services: ReportServices,
): void {
  // /farms/*/reports counts in the "nmi" bucket (see rate-limit.ts).
  app.use("/farms/:b_id_farm/reports", (c, next) => rateLimitMiddleware(fdm, "nmi")(c, next))
  app.use("/reports/*", (c, next) =>
    rateLimitMiddleware(fdm, WRITE_METHODS.has(c.req.method) ? "write" : "general")(c, next),
  )

  async function serialiseReports(
    principal_id: string,
    b_id_farm: string,
    reports: Pick<
      Report,
      | "b_id_report"
      | "b_report_type"
      | "b_report_year"
      | "b_report_hash"
      | "b_report_parameters"
      | "b_report_date"
      | "b_report_schema_version"
    >[],
  ) {
    const checkStatus = services.createReportStatusChecker(fdm, principal_id, b_id_farm)
    return Promise.all(
      reports.map(async (report) => ({
        b_id_report: report.b_id_report,
        b_id_farm,
        b_report_type: report.b_report_type,
        b_report_year: report.b_report_year,
        b_report_date: serializeDate(report.b_report_date) ?? "",
        b_report_schema_version: report.b_report_schema_version,
        status: await checkStatus(report),
      })),
    )
  }

  async function requireReport(principal_id: string, b_id_report: string) {
    const report = await services.getReport(fdm, principal_id, b_id_report).catch((err) => {
      if (getErrorMessages(err).some((message) => /not found/i.test(message))) {
        return undefined
      }
      throw err
    })
    if (!report?.b_id_farm || !report.b_report_date) {
      throw new ApiError(404, "not-found", `Report '${b_id_report}' not found.`)
    }
    return report as typeof report & { b_id_farm: string; b_report_date: Date }
  }

  const listReportsHandler: RouteHandler<typeof listReportsRoute> = async (c) => {
    const principal = c.get("principal") as unknown as ApiPrincipalContext
    // @ts-expect-error: @hono/zod-openapi type inference is broken with TypeScript 6 + Zod v4
    const { b_id_farm } = c.req.valid("param") as { b_id_farm: string }
    // @ts-expect-error: @hono/zod-openapi type inference is broken with TypeScript 6 + Zod v4
    const { year, type } = c.req.valid("query") as { year?: string; type?: string }
    const reports = await services.getReports(fdm, principal.effectivePrincipalId, b_id_farm, {
      b_report_year: year ? Number.parseInt(year, 10) : undefined,
      b_report_type: type,
    })
    return c.json(await serialiseReports(principal.effectivePrincipalId, b_id_farm, reports), 200)
  }

  const createReportHandler: RouteHandler<typeof createReportRoute> = async (c) => {
    const principal = c.get("principal") as unknown as ApiPrincipalContext
    // @ts-expect-error: @hono/zod-openapi type inference is broken with TypeScript 6 + Zod v4
    const { b_id_farm } = c.req.valid("param") as { b_id_farm: string }
    // @ts-expect-error: @hono/zod-openapi type inference is broken with TypeScript 6 + Zod v4
    const { b_report_type, b_report_year } = c.req.valid("json") as z.infer<
      typeof CreateReportBodySchema
    >
    if (!isReportYear(b_report_year)) {
      throw new ApiError(
        400,
        "validation-failed",
        "b_report_year must be from 2020 up to and including next year.",
      )
    }
    const storage = requireStorage(services.getStorage)
    await assertFarmSizeSupported(fdm, services, principal.effectivePrincipalId, b_id_farm)
    const branding = await services.getReportBranding()
    // A report with soil scores (such as the BBWP) fails with a 503 when the scores are unavailable
    const b_id_report = await guardIndicators(() =>
      services.establishReport({
        fdm,
        principal_id: principal.effectivePrincipalId,
        b_id_farm,
        b_report_type,
        year: b_report_year,
        storage,
        nmiApiKey: services.getNmiApiKey(),
        branding,
      }),
    )
    const report = await requireReport(principal.effectivePrincipalId, b_id_report)
    const [serialised] = await serialiseReports(principal.effectivePrincipalId, b_id_farm, [report])
    c.header("Location", `${new URL(c.req.url).origin}/reports/${b_id_report}`)
    return c.json(serialised as z.infer<typeof ReportSchema>, 201)
  }

  const getReportHandler: RouteHandler<typeof getReportRoute> = async (c) => {
    const principal = c.get("principal") as unknown as ApiPrincipalContext
    // @ts-expect-error: @hono/zod-openapi type inference is broken with TypeScript 6 + Zod v4
    const { b_id_report } = c.req.valid("param") as { b_id_report: string }
    const report = await requireReport(principal.effectivePrincipalId, b_id_report)
    const [serialised] = await serialiseReports(principal.effectivePrincipalId, report.b_id_farm, [
      report,
    ])
    return c.json(serialised as z.infer<typeof ReportSchema>, 200)
  }

  const downloadReportPdfHandler: RouteHandler<typeof downloadReportPdfRoute> = async (c) => {
    const principal = c.get("principal") as unknown as ApiPrincipalContext
    // @ts-expect-error: @hono/zod-openapi type inference is broken with TypeScript 6 + Zod v4
    const { b_id_report } = c.req.valid("param") as { b_id_report: string }
    const storage = requireStorage(services.getStorage)
    const report = await requireReport(principal.effectivePrincipalId, b_id_report)
    let file: Awaited<ReturnType<FileStorage["download"]>>
    try {
      file = await storage.download(report.b_report_file_path)
    } catch (err) {
      if (err instanceof FileNotFoundError) {
        throw new ApiError(404, "not-found", `The PDF of report '${b_id_report}' is missing.`)
      }
      throw err
    }
    return c.body(new Uint8Array(file.buffer), 200, {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${report.b_report_type}-${report.b_report_year}-${b_id_report}.pdf"`,
    }) as never
  }

  const downloadReportJsonHandler: RouteHandler<typeof downloadReportJsonRoute> = async (c) => {
    const principal = c.get("principal") as unknown as ApiPrincipalContext
    // @ts-expect-error: @hono/zod-openapi type inference is broken with TypeScript 6 + Zod v4
    const { b_id_report } = c.req.valid("param") as { b_id_report: string }
    const report = await requireReport(principal.effectivePrincipalId, b_id_report)
    if (report.b_report_output === null || report.b_report_output === undefined) {
      throw new ApiError(
        404,
        "not-found",
        `Report '${b_id_report}' has no JSON rendition; it was generated before reports had one.`,
      )
    }
    c.header(
      "content-disposition",
      `attachment; filename="${report.b_report_type}-${report.b_report_year}-${b_id_report}.json"`,
    )
    return c.json(report.b_report_output as Record<string, unknown>, 200)
  }

  const deleteReportHandler: RouteHandler<typeof deleteReportRoute> = async (c) => {
    const principal = c.get("principal") as unknown as ApiPrincipalContext
    // @ts-expect-error: @hono/zod-openapi type inference is broken with TypeScript 6 + Zod v4
    const { b_id_report } = c.req.valid("param") as { b_id_report: string }
    const report = await requireReport(principal.effectivePrincipalId, b_id_report)
    const storage = services.getStorage()
    if (!storage) {
      throw new ApiError(
        503,
        "service-unavailable",
        "File storage is not configured on this server.",
      )
    }
    let fileError: unknown
    try {
      fileError = await services.removeReportWithFile(
        fdm,
        principal.effectivePrincipalId,
        report,
        storage,
      )
    } catch (err) {
      if (getErrorMessages(err).includes("Report is shared; withdraw it first")) {
        throw new ApiError(
          409,
          "conflict",
          "The report is shared with an organization; the farm owner withdraws it first.",
        )
      }
      throw err
    }
    if (fileError) {
      // The report is deleted; only the file is left behind.
      console.warn(`[fdm-api] could not delete the PDF of report ${b_id_report}:`, fileError)
    }
    return c.newResponse(null, 204)
  }

  app.openapi(listReportsRoute, listReportsHandler)
  app.openapi(createReportRoute, createReportHandler)
  app.openapi(getReportRoute, getReportHandler)
  app.openapi(downloadReportPdfRoute, downloadReportPdfHandler)
  app.openapi(downloadReportJsonRoute, downloadReportJsonHandler)
  app.openapi(deleteReportRoute, deleteReportHandler)
}
