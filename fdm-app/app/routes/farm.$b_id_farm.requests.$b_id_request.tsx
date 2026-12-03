import {
  checkPermission,
  type DataRequestForFarm,
  getDataRequestForFarm,
  getFarm,
  getFarms,
  getReports,
  joinDataRequest,
  leaveDataRequest,
  listReportSharings,
  submitReport,
  withdrawReport,
} from "@nmi-agro/fdm-core"
import { createReportStatusChecker, establishReport } from "@nmi-agro/fdm-reports"
import { AlertCircle } from "lucide-react"
import { data, Link, NavLink, useFetcher, useLoaderData } from "react-router"
import { dataWithError, dataWithSuccess } from "remix-toast"
import z from "zod"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { RequestOrganization } from "~/components/blocks/data-requests/farm-requests"
import { RequestSummary } from "~/components/blocks/data-requests/request-summary"
import { formatShortDate, isRequestOpen } from "~/components/blocks/data-requests/util"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { getReportTypeLabel } from "~/components/blocks/reports/util"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Spinner } from "~/components/ui/spinner"
import { gcsStorage, isGcsConfigured } from "~/integrations/gcs.server"
import { getNmiApiKey } from "~/integrations/nmi.server"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { getRequestLabels } from "~/lib/data-request.server"
import { handleActionError, handleLoaderError, isToastResponse } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { extractFormValuesFromRequest } from "~/lib/form"
import { getReportBranding } from "~/lib/report-branding.server"
import { notifyReportShared } from "~/lib/report-sharing.server"
import type { Route } from "./+types/farm.$b_id_farm.requests.$b_id_request"

export const handle: HelpHandle = { help: "uitvragen" }

export const meta: Route.MetaFunction = ({ loaderData }) => {
  return [
    {
      title: `${loaderData?.request.b_request_title ?? "Uitvraag"} - Rapporten | ${clientConfig.name}`,
    },
    {
      name: "description",
      content: "Bekijk wat een organisatie vraagt en beslis of uw bedrijf deelneemt.",
    },
  ]
}

/**
 * The report type and years the farm submits under: those of the version it accepted while it
 * takes part (a change applies once it accepts it), otherwise those of the request as it is now.
 */
function submitTerms(entry: DataRequestForFarm): {
  b_report_type: string
  b_request_years: number[]
} {
  return entry.participation?.active ? entry.participation.accepted : entry.request
}

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const { b_id_farm, b_id_request } = params
    const session = await getSession(request)
    const entry = await getDataRequestForFarm(fdm, session.principal_id, b_id_request, b_id_farm)
    const terms = submitTerms(entry)
    const [farm, farms, reports, sharings, labels, farmSharePermission, farmWritePermission] =
      await Promise.all([
        getFarm(fdm, session.principal_id, b_id_farm),
        getFarms(fdm, session.principal_id),
        // Newest first per year
        getReports(fdm, session.principal_id, b_id_farm, {
          b_report_type: terms.b_report_type,
        }),
        listReportSharings(fdm, session.principal_id, b_id_farm),
        getRequestLabels([entry.request]),
        checkPermission(
          fdm,
          "farm",
          "share",
          b_id_farm,
          session.principal_id,
          "routes/farm.$b_id_farm.requests.$b_id_request",
          false,
        ),
        checkPermission(
          fdm,
          "farm",
          "write",
          b_id_farm,
          session.principal_id,
          "routes/farm.$b_id_farm.requests.$b_id_request",
          false,
        ),
      ])

    // Per requested year: the report submitted now, and the latest report of the farm with its status
    const checkStatus = createReportStatusChecker(fdm, session.principal_id, b_id_farm)
    const years = await Promise.all(
      [...terms.b_request_years]
        .sort((a, b) => b - a)
        .map(async (year) => {
          const ofYear = reports.filter((report) => report.b_report_year === year)
          const latest = ofYear[0] ?? null
          const submitted =
            sharings.find(
              (sharing) =>
                sharing.b_id_request === b_id_request &&
                ofYear.some((report) => report.b_id_report === sharing.b_id_report),
            ) ?? null
          return {
            year,
            submitted: submitted
              ? {
                  b_id_report: submitted.b_id_report,
                  b_sharing_date: submitted.b_sharing_date,
                  isLatest: submitted.b_id_report === latest?.b_id_report,
                }
              : null,
            latest: latest
              ? {
                  b_id_report: latest.b_id_report,
                  b_report_date: latest.b_report_date,
                  status: await checkStatus(latest),
                }
              : null,
          }
        }),
    )

    const region = entry.eligibility.region
    return {
      b_id_farm,
      b_name_farm: farm.b_name_farm,
      farmOptions: farms.map((f) => ({ b_id_farm: f.b_id_farm, b_name_farm: f.b_name_farm })),
      request: entry.request,
      organization: entry.organization,
      participation: entry.participation,
      fits: entry.eligibility.fits,
      regionNote: region
        ? `${region.matchingFields} van de ${region.totalFields} percelen van uw bedrijf in de gevraagde jaren liggen in het gebied.`
        : undefined,
      labels,
      years,
      submitReportType: terms.b_report_type,
      farmSharePermission,
      canGenerate: farmWritePermission && isGcsConfigured(),
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

const ActionSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("join") }),
  z.object({ intent: z.literal("leave") }),
  z.object({
    intent: z.literal("submit"),
    year: z.coerce.number().int(),
    /** The report to submit; empty to generate a new one first. */
    b_id_report: z.string().optional(),
  }),
  z.object({ intent: z.literal("withdraw"), b_id_report: z.string().min(1) }),
])

export async function action({ request, params }: Route.ActionArgs) {
  try {
    const { b_id_farm, b_id_request } = params
    const session = await getSession(request)
    const formValues = await extractFormValuesFromRequest(request, ActionSchema)
    const entry = await getDataRequestForFarm(fdm, session.principal_id, b_id_request, b_id_farm)

    if (formValues.intent === "join") {
      await joinDataRequest(fdm, session.principal_id, b_id_request, b_id_farm)
      return dataWithSuccess(
        null,
        entry.participation?.active
          ? "U werkt nu met de gewijzigde uitvraag."
          : `Uw bedrijf neemt deel. ${entry.organization.name} ziet nu de naam van uw bedrijf, en de rapporten die u indient.`,
      )
    }

    if (formValues.intent === "leave") {
      await leaveDataRequest(fdm, session.principal_id, b_id_request, b_id_farm)
      return dataWithSuccess(
        null,
        "Uw deelname is beëindigd. Ingediende rapporten blijven gedeeld tot u ze intrekt.",
      )
    }

    if (formValues.intent === "withdraw") {
      await withdrawReport(
        fdm,
        session.principal_id,
        formValues.b_id_report,
        entry.organization.b_id_organization,
      )
      return dataWithSuccess(null, "Het rapport is ingetrokken.")
    }

    if (formValues.intent === "submit") {
      const terms = submitTerms(entry)
      if (!terms.b_request_years.includes(formValues.year)) {
        return dataWithError(null, "De uitvraag vraagt geen rapport van dit jaar.")
      }
      let b_id_report = formValues.b_id_report
      if (!b_id_report) {
        if (!isGcsConfigured()) {
          return dataWithError(
            null,
            "Het opslaan van rapporten is niet beschikbaar omdat Google Cloud Storage niet is geconfigureerd (GCS_BUCKET_NAME ontbreekt).",
          )
        }
        b_id_report = await establishReport({
          fdm,
          principal_id: session.principal_id,
          b_id_farm,
          b_report_type: terms.b_report_type,
          year: formValues.year,
          storage: gcsStorage,
          nmiApiKey: getNmiApiKey(),
          branding: await getReportBranding(),
        })
      }
      const result = await submitReport(
        fdm,
        session.principal_id,
        b_id_request,
        b_id_farm,
        b_id_report,
      )
      await notifyReportShared(
        session.principal_id,
        session.userName,
        result.b_id_sharing,
        result.replaced,
      )
      const label = `${getReportTypeLabel(terms.b_report_type)} ${formValues.year}`
      return dataWithSuccess(
        null,
        result.afterDeadline
          ? `${label} is ingediend, na de deadline. ${entry.organization.name} ziet dat het later is ingediend.`
          : `${label} is ingediend bij ${entry.organization.name}.`,
      )
    }

    throw data("Ongeldige actie", { status: 400 })
  } catch (error) {
    if (isToastResponse(error)) return error
    return handleActionError(error)
  }
}

export default function FarmDataRequestPage() {
  const loaderData = useLoaderData<typeof loader>()
  const { b_id_farm, farmOptions, request, organization, participation } = loaderData
  const active = participation?.active ?? false
  const open = isRequestOpen(request)

  return (
    <>
      <Header action={{ to: `/farm/${b_id_farm}/reports`, label: "Terug", disabled: false }}>
        <HeaderFarm b_id_farm={b_id_farm} farmOptions={farmOptions} />
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink render={<NavLink to={`/farm/${b_id_farm}/reports`} />}>
            Rapporten
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>Uitvraag</BreadcrumbItem>
      </Header>
      <div>
        <FarmTitle
          title={request.b_request_title}
          description={`${organization.name} vraagt uw bedrijf om een rapport. U beslist zelf of u deelneemt en welk rapport u indient; de organisatie krijgt geen toegang tot uw bedrijf.`}
        />
        <FarmContent>
          <div className="grid gap-6 pb-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <CardTitle>Wat wordt gevraagd</CardTitle>
                <CardDescription className="flex flex-wrap items-center gap-2">
                  <span>Door</span>
                  <RequestOrganization organization={organization} logoClassName="size-8" />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RequestSummary
                  request={request}
                  labels={loaderData.labels}
                  regionNote={loaderData.regionNote}
                  audience="farm"
                />
              </CardContent>
            </Card>
            <div className="space-y-6">
              {participation?.changed && active && (
                <ChangedAlert canAccept={loaderData.farmSharePermission && loaderData.fits} />
              )}
              {active && participation ? (
                <SubmissionsCard
                  b_id_farm={b_id_farm}
                  years={loaderData.years}
                  joined={participation.b_request_joined}
                  canSubmit={loaderData.farmSharePermission && open}
                  closedReason={
                    loaderData.farmSharePermission
                      ? "De uitvraag is gesloten: u kunt niets meer indienen."
                      : "Alleen de eigenaar van het bedrijf dient rapporten in of trekt ze in."
                  }
                  canGenerate={loaderData.canGenerate}
                  b_report_type={loaderData.submitReportType}
                />
              ) : (
                <JoinCard
                  organizationName={organization.name}
                  canJoin={loaderData.farmSharePermission && open && loaderData.fits}
                  leaved={participation?.b_request_leaved ?? null}
                  open={open}
                />
              )}
            </div>
          </div>
        </FarmContent>
      </div>
    </>
  )
}

function IntentButton({
  intent,
  label,
  variant = "default",
  fields = {},
}: {
  intent: string
  label: string
  variant?: "default" | "outline"
  fields?: Record<string, string>
}) {
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== "idle"
  return (
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value={intent} />
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" variant={variant} size="sm" disabled={isSubmitting}>
        {isSubmitting && <Spinner />}
        <span>{label}</span>
      </Button>
    </fetcher.Form>
  )
}

function ChangedAlert({ canAccept }: { canAccept: boolean }) {
  return (
    <Alert className="border-amber-200 bg-amber-50 text-amber-900">
      <AlertCircle className="h-4 w-4 text-amber-900!" />
      <AlertTitle>De uitvraag is gewijzigd</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          Deze pagina toont de uitvraag zoals ze nu is. Tot u de wijziging accepteert, dient u in
          volgens de versie die u eerder accepteerde.
        </p>
        {canAccept && <IntentButton intent="join" label="Wijziging accepteren" />}
      </AlertDescription>
    </Alert>
  )
}

function JoinCard({
  organizationName,
  canJoin,
  leaved,
  open,
}: {
  organizationName: string
  canJoin: boolean
  leaved: Date | null
  open: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Deelnemen</CardTitle>
        <CardDescription>
          {leaved
            ? `U beëindigde uw deelname op ${formatShortDate(leaved)}.`
            : "Uw bedrijf neemt nog niet deel."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p>
          Neemt u deel, dan ziet {organizationName} de naam van uw bedrijf. Daarna dient u per jaar
          een rapport in. De organisatie krijgt alleen die rapporten, zoals ze waren toen u ze
          maakte, en geen toegang tot uw bedrijf. U kunt een rapport intrekken en uw deelname
          beëindigen wanneer u wilt.
        </p>
        {canJoin ? (
          <IntentButton intent="join" label="Deelnemen" />
        ) : (
          <p className="text-muted-foreground">
            {open
              ? "Alleen de eigenaar van het bedrijf kan deelnemen."
              : "De uitvraag is gesloten: deelnemen kan niet meer."}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

type YearRow = {
  year: number
  submitted: { b_id_report: string; b_sharing_date: Date; isLatest: boolean } | null
  latest: { b_id_report: string; b_report_date: Date; status: string } | null
}

function SubmissionsCard({
  b_id_farm,
  years,
  joined,
  canSubmit,
  closedReason,
  canGenerate,
  b_report_type,
}: {
  b_id_farm: string
  years: YearRow[]
  joined: Date
  canSubmit: boolean
  /** Why nothing can be submitted, shown when `canSubmit` is false. */
  closedReason: string
  canGenerate: boolean
  b_report_type: string
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Uw rapporten voor deze uitvraag</CardTitle>
        <CardDescription>
          Uw bedrijf neemt deel sinds {formatShortDate(joined)}. Per jaar dient u één{" "}
          {getReportTypeLabel(b_report_type).toLowerCase()} in. Dient u opnieuw in, dan vervangt het
          nieuwe rapport het eerdere.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!canSubmit && <p className="text-muted-foreground text-sm">{closedReason}</p>}
        <ul className="divide-y rounded-md border">
          {years.map((row) => (
            <li key={row.year} className="flex flex-wrap items-center gap-3 px-3 py-3">
              <span className="w-12 font-medium">{row.year}</span>
              <span className="text-muted-foreground min-w-48 flex-1 text-sm">
                {row.submitted ? (
                  <span>
                    <Link
                      to={`/farm/${b_id_farm}/reports/${row.submitted.b_id_report}`}
                      className="hover:text-foreground underline underline-offset-4"
                    >
                      Ingediend op {formatShortDate(row.submitted.b_sharing_date)}
                    </Link>
                    {row.submitted.isLatest && row.latest?.status === "expired" && (
                      <span>; uw gegevens zijn sindsdien gewijzigd</span>
                    )}
                  </span>
                ) : (
                  <span>Nog niet ingediend</span>
                )}
              </span>
              {canSubmit && <YearActions row={row} canGenerate={canGenerate} />}
            </li>
          ))}
        </ul>
        {canSubmit && (
          <div className="flex justify-end">
            <IntentButton intent="leave" label="Deelname beëindigen" variant="outline" />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * The action of a year: submit the latest report when it is up to date and not yet submitted,
 * otherwise generate a new report and submit that; withdraw a submitted report.
 */
function YearActions({ row, canGenerate }: { row: YearRow; canGenerate: boolean }) {
  const latestIsFresh = row.latest?.status === "fresh"
  const latestSubmitted = row.submitted?.isLatest ?? false
  return (
    <span className="flex flex-wrap items-center gap-2">
      {latestIsFresh && !latestSubmitted && row.latest ? (
        <IntentButton
          intent="submit"
          label={row.submitted ? "Opnieuw indienen" : "Indienen"}
          fields={{ year: String(row.year), b_id_report: row.latest.b_id_report }}
        />
      ) : !latestIsFresh && canGenerate ? (
        <IntentButton
          intent="submit"
          label={row.submitted ? "Opnieuw genereren en indienen" : "Genereren en indienen"}
          variant={row.submitted ? "outline" : "default"}
          fields={{ year: String(row.year) }}
        />
      ) : null}
      {row.submitted && (
        <IntentButton
          intent="withdraw"
          label="Intrekken"
          variant="outline"
          fields={{ b_id_report: row.submitted.b_id_report }}
        />
      )}
    </span>
  )
}
