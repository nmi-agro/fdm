import {
  checkPermission,
  getFarm,
  getFarms,
  getReport,
  getReports,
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
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { columns } from "~/components/blocks/reports/columns"
import { NewReportForm } from "~/components/blocks/reports/new-form"
import { DataTable } from "~/components/blocks/reports/table"
import { getReportTypeLabel, getSharingsPerReport } from "~/components/blocks/reports/util"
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

    const [farm, farms, reports, sharings, farmWritePermission] = await Promise.all([
      getFarm(fdm, session.principal_id, b_id_farm),
      getFarms(fdm, session.principal_id),
      getReports(fdm, session.principal_id, b_id_farm),
      listReportSharings(fdm, session.principal_id, b_id_farm),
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
    const reportsExtended = reports.map((report) => ({
      ...report,
      status: checkStatus(report),
      sharedWith: sharingsPerReport.get(report.b_id_report) ?? [],
    }))

    const farmOptions = farms.map((farm) => {
      return {
        b_id_farm: farm.b_id_farm,
        b_name_farm: farm.b_name_farm,
      }
    })

    return {
      reports: reportsExtended,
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
        "Het opslaan van rapporten is niet beschikbaar omdat Google Cloud Storage niet is geconfigureerd (GCS_BUCKET_NAME ontbreekt).",
      )
    }

    if (formValues.intent === "establish_report") {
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
  const { reports, b_name_farm, b_id_farm, farmWritePermission, farmOptions, isGcsConfigured } =
    useLoaderData<typeof loader>()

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
          description="Momentopnames van uw bedrijf per teeltjaar, zoals het bemestingsplan, als PDF en JSON."
        />
        <div className="space-y-6 p-6">
          {!isGcsConfigured && (
            <Alert variant="default" className="border-amber-200 bg-amber-50 text-amber-800">
              <AlertCircle className="h-4 w-4 text-amber-800!" />
              <AlertTitle>Opslag van rapporten niet beschikbaar</AlertTitle>
              <AlertDescription>
                Het genereren en opslaan van rapporten vereist Google Cloud Storage (GCS_BUCKET_NAME
                ontbreekt).
              </AlertDescription>
            </Alert>
          )}
          {reports.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Er zijn nog geen rapporten gegenereerd voor dit bedrijf.</EmptyTitle>
                <EmptyContent>
                  Hieronder kunt u een nieuw rapport genereren per teeltjaar.
                </EmptyContent>
              </EmptyHeader>
              {farmWritePermission && isGcsConfigured && (
                <EmptyContent className="mt-2 flex justify-center">
                  <NewReportForm />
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
            />
          )}
        </div>
        {/* for the PDF viewer dialog */}
        <Outlet />
      </div>
    </>
  )
}
