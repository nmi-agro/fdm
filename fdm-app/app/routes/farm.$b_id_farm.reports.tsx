import {
  checkPermission,
  getFarm,
  getFarms,
  getLimitedReportTypesForFarm,
  getReport,
  getReports,
  listDataRequestsForFarm,
  listReportSharings,
} from "@nmi-agro/fdm-core"
import {
  createReportStatusChecker,
  establishReport,
  isReportYear,
  removeReportWithFile,
  reportTypes,
} from "@nmi-agro/fdm-reports"
import { AlertCircle } from "lucide-react"
import { data, MetaFunction, Outlet, useLoaderData } from "react-router"
import { dataWithError, redirectWithSuccess, redirectWithWarning } from "remix-toast"
import z from "zod"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { FarmDataRequests } from "~/components/blocks/data-requests/farm-requests"
import { isRequestOpen } from "~/components/blocks/data-requests/util"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { columns } from "~/components/blocks/reports/columns"
import { NewReportForm } from "~/components/blocks/reports/new-form"
import { DataTable } from "~/components/blocks/reports/table"
import {
  getGeneratableReportTypes,
  getReportTypeLabel,
  getSharingsPerReport,
} from "~/components/blocks/reports/util"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { BreadcrumbItem, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "~/components/ui/empty"
import { gcsStorage, isGcsConfigured } from "~/integrations/gcs.server"
import { getNmiApiKey } from "~/integrations/nmi.server"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleActionError, handleLoaderError, isToastResponse, reportError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { extractFormValuesFromRequest } from "~/lib/form"
import { getReportBranding } from "~/lib/report-branding.server"
import { Route } from "./+types/farm.$b_id_farm.reports"

export const handle: HelpHandle = { help: "rapporten" }

export const meta: MetaFunction = () => {
  return [
    { title: `Rapporten | ${clientConfig.name}` },
    {
      name: "description",
      content: "Rapporten van uw bedrijf per teeltjaar, zoals het bemestingsplan, als PDF en JSON.",
    },
  ]
}

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const b_id_farm = params.b_id_farm
    const session = await getSession(request)

    const [farm, farms, reports, sharings, dataRequests, reportTypeLimits, farmWritePermission] =
      await Promise.all([
        getFarm(fdm, session.principal_id, b_id_farm),
        getFarms(fdm, session.principal_id),
        getReports(fdm, session.principal_id, b_id_farm),
        listReportSharings(fdm, session.principal_id, b_id_farm),
        listDataRequestsForFarm(fdm, session.principal_id, b_id_farm),
        getLimitedReportTypesForFarm(fdm, session.principal_id, b_id_farm),
        checkPermission(
          fdm,
          "farm",
          "write",
          b_id_farm,
          session.principal_id,
          "routes/farm.$b_id_farm.reports",
          false,
        ),
      ])

    const checkStatus = createReportStatusChecker(fdm, session.principal_id, b_id_farm)
    const sharingsPerReport = getSharingsPerReport(sharings)
    const requestTitles = new Map(
      [...dataRequests.participating, ...dataRequests.open, ...dataRequests.declined].map(
        (entry) => [entry.request.b_id_request, entry.request.b_request_title],
      ),
    )
    // The requests the farm can still submit a new version to
    const submittable = new Set(
      dataRequests.participating
        .filter((entry) => entry.participation?.active && isRequestOpen(entry.request))
        .map((entry) => entry.request.b_id_request),
    )
    const reportsExtended = reports.map((report) => {
      // A report of only the matching fields is made for one data request
      const b_id_request = report.b_report_parameters.b_id_request
      return {
        ...report,
        status: checkStatus(report),
        sharedWith: sharingsPerReport.get(report.b_id_report) ?? [],
        forRequest:
          typeof b_id_request === "string"
            ? {
                b_id_request,
                b_request_title: requestTitles.get(b_id_request) ?? null,
                canSubmit: submittable.has(b_id_request),
              }
            : null,
      }
    })

    const farmOptions = farms.map((farm) => {
      return {
        b_id_farm: farm.b_id_farm,
        b_name_farm: farm.b_name_farm,
      }
    })

    return {
      reports: reportsExtended,
      reportTypeOptions: getGeneratableReportTypes(reportTypeLimits),
      // Declined requests last: they no longer ask for attention
      dataRequests: [
        ...dataRequests.participating,
        ...dataRequests.open,
        ...dataRequests.declined,
      ].map((entry) => ({
        b_id_request: entry.request.b_id_request,
        b_request_title: entry.request.b_request_title,
        b_report_type: entry.request.b_report_type,
        b_request_years: entry.request.b_request_years,
        b_request_deadline: entry.request.b_request_deadline,
        b_request_access_end: entry.request.b_request_access_end,
        b_request_status: entry.request.b_request_status,
        organization: entry.organization,
        participation: entry.participation,
        b_request_declined: entry.b_request_declined,
      })),
      farmWritePermission: farmWritePermission,
      b_name_farm: farm.b_name_farm,
      b_id_farm: farm.b_id_farm,
      farmOptions: farmOptions,
      isGcsConfigured: isGcsConfigured(),
    }
  } catch (err) {
    throw handleLoaderError(err)
  }
}

const ActionSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("establish_report"),
    b_report_type: z.enum(Object.keys(reportTypes) as [string, ...string[]]),
    year: z
      .string()
      .min(1)
      .transform((x) => Number.parseInt(x, 10))
      .pipe(z.int().refine(isReportYear, { error: "Kies een teeltjaar uit de lijst" })),
  }),
  z.object({ intent: z.literal("delete_report"), b_id_report: z.string().min(1) }),
])

export async function action({ params, request }: Route.ActionArgs) {
  try {
    const b_id_farm = params.b_id_farm
    const session = await getSession(request)
    const formValues = await extractFormValuesFromRequest(request, ActionSchema)

    if (!isGcsConfigured()) {
      return dataWithError(
        null,
        "Rapporten genereren kan nu niet: de opslag voor rapporten is niet ingesteld. Neem contact op met Ondersteuning.",
      )
    }

    if (formValues.intent === "establish_report") {
      const limits = await getLimitedReportTypesForFarm(fdm, session.principal_id, b_id_farm)
      if (
        !getGeneratableReportTypes(limits).some(
          (option) => option.value === formValues.b_report_type,
        )
      ) {
        return dataWithError(
          null,
          "Dit soort rapport maakt u alleen voor een uitvraag waaraan uw bedrijf deelneemt.",
        )
      }
      const b_id_report = await establishReport({
        fdm,
        principal_id: session.principal_id,
        b_id_farm,
        b_report_type: formValues.b_report_type,
        year: formValues.year,
        storage: gcsStorage,
        nmiApiKey: getNmiApiKey(),
        branding: await getReportBranding(),
      })

      return redirectWithSuccess(
        `/farm/${b_id_farm}/reports/${b_id_report}`,
        `${getReportTypeLabel(formValues.b_report_type)} voor teeltjaar ${formValues.year} is gegenereerd.`,
      )
    }

    if (formValues.intent === "delete_report") {
      const report = await getReport(fdm, session.principal_id, formValues.b_id_report)
      if (!report) {
        return dataWithError(null, "Dit rapport bestaat niet meer.")
      }
      const label = `${getReportTypeLabel(report.b_report_type)} voor teeltjaar ${report.b_report_year}`
      const deleteError = await removeReportWithFile(fdm, session.principal_id, report, gcsStorage)
      if (deleteError) {
        // The report itself is gone; redirect anyway so the list refreshes, and report the orphaned file
        const errorId = reportError(deleteError, { scope: "action" })
        return redirectWithWarning(
          `/farm/${b_id_farm}/reports`,
          `${label} is verwijderd, maar het bijbehorende PDF-bestand kon niet worden opgeruimd. Neem contact op met Ondersteuning en meld de volgende foutcode: ${errorId}.`,
        )
      }

      return redirectWithSuccess(`/farm/${b_id_farm}/reports`, `${label} is verwijderd.`)
    }

    throw data("Ongeldige actie", { status: 400 })
  } catch (err) {
    // extractFormValuesFromRequest already turned validation errors into a toast response
    if (isToastResponse(err)) return err
    return handleActionError(err)
  }
}

export default function ReportsPage() {
  const {
    reports,
    b_name_farm,
    b_id_farm,
    farmWritePermission,
    farmOptions,
    isGcsConfigured,
    reportTypeOptions,
    dataRequests,
  } = useLoaderData<typeof loader>()

  return (
    <>
      <Header
        action={{
          to: `/farm/${b_id_farm}`,
          label: "Terug",
          disabled: false,
        }}
      >
        <HeaderFarm b_id_farm={b_id_farm} farmOptions={farmOptions} />
        <BreadcrumbSeparator />
        <BreadcrumbItem>Rapporten</BreadcrumbItem>
      </Header>
      <div>
        <FarmTitle
          help="rapporten"
          title="Rapporten"
          description="Uw bedrijf per teeltjaar vastgelegd, zoals in het bemestingsplan, als PDF en JSON."
        />
        {/* Aligned with the title above */}
        <div className="space-y-6 px-4 pb-6 md:px-8 md:pb-8">
          {!isGcsConfigured && (
            <Alert variant="default" className="border-amber-200 bg-amber-50 text-amber-800">
              <AlertCircle className="h-4 w-4 text-amber-800!" />
              <AlertTitle>Rapporten genereren kan nu niet</AlertTitle>
              <AlertDescription>
                De opslag voor rapporten is niet ingesteld. Bestaande rapporten kunt u wel bekijken.
                Neem contact op met Ondersteuning als dit zo blijft.
              </AlertDescription>
            </Alert>
          )}
          {/* Always first, so a new or changed request is found in the same place */}
          {dataRequests.length > 0 && (
            <FarmDataRequests b_id_farm={b_id_farm} requests={dataRequests} />
          )}
          {reports.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Nog geen rapporten</EmptyTitle>
                <EmptyContent>
                  {farmWritePermission && isGcsConfigured
                    ? "Genereer een rapport per teeltjaar, bijvoorbeeld het bemestingsplan."
                    : "Voor dit bedrijf is nog geen rapport gegenereerd."}
                </EmptyContent>
              </EmptyHeader>
              {farmWritePermission && isGcsConfigured && (
                <EmptyContent className="mt-2 flex justify-center">
                  <NewReportForm reportTypeOptions={reportTypeOptions} />
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <DataTable
              data={reports}
              columns={columns}
              b_name_farm={b_name_farm}
              b_id_farm={b_id_farm}
              canModify={farmWritePermission && isGcsConfigured}
              reportTypeOptions={reportTypeOptions}
            />
          )}
        </div>
        {/* for the PDF viewer dialog */}
        <Outlet />
      </div>
    </>
  )
}
