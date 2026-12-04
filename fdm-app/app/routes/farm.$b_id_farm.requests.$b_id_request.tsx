import {
  checkPermission,
  type DataRequestForFarm,
  declineDataRequest,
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
import {
  describeTermChanges,
  formatShortDate,
  isRequestOpen,
  type TermChange,
} from "~/components/blocks/data-requests/util"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import { getReportTypeLabel, REPORT_TYPE_CONTENTS } from "~/components/blocks/reports/util"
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
    // Why the farm no longer fits, for the criteria a farm may see (never the KvK list)
    const missedCriteria = [
      region && !region.fits ? "geen perceel in het gebied" : null,
      entry.eligibility.cultivations && !entry.eligibility.cultivations.fits
        ? "geen van de gevraagde gewassen"
        : null,
      entry.eligibility.croprotations && !entry.eligibility.croprotations.fits
        ? "geen gewas uit de gevraagde gewasgroepen"
        : null,
      entry.eligibility.species && !entry.eligibility.species.fits
        ? "geen dieren van de gevraagde soorten"
        : null,
    ].filter((reason): reason is string => reason !== null)
    return {
      b_id_farm,
      b_name_farm: farm.b_name_farm,
      farmOptions: farms.map((f) => ({ b_id_farm: f.b_id_farm, b_name_farm: f.b_name_farm })),
      request: entry.request,
      organization: entry.organization,
      participation: entry.participation,
      declined: entry.b_request_declined,
      fits: entry.eligibility.fits,
      missedCriteria,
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
  z.object({ intent: z.literal("decline") }),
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

    if (formValues.intent === "decline") {
      await declineDataRequest(fdm, session.principal_id, b_id_request, b_id_farm)
      return dataWithSuccess(
        null,
        `U neemt niet deel. ${entry.organization.name} ziet dat niet, en de uitvraag vraagt niet langer uw aandacht. U kunt later alsnog deelnemen.`,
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
            "Rapporten genereren kan nu niet: de opslag voor rapporten is niet ingesteld. Neem contact op met Ondersteuning.",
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
          wrapTitle
          description={`Een uitvraag is een verzoek van een organisatie om een rapport van uw bedrijf. ${organization.name} vraagt het u; u beslist zelf of u deelneemt en welk rapport u indient. De organisatie krijgt geen toegang tot uw bedrijf.`}
        />
        {/* Aligned with the title above */}
        <div className="space-y-6 px-4 pb-6 md:px-8 md:pb-8">
          {/* A change waiting to be accepted leads, above what the request asks */}
          {participation?.changed && active && (
            <ChangedAlert
              changes={describeTermChanges(participation.accepted, request, getReportTypeLabel)}
              isOwner={loaderData.farmSharePermission}
              missedCriteria={loaderData.fits ? null : loaderData.missedCriteria}
            />
          )}
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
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
                  isOwner={loaderData.farmSharePermission}
                  open={open}
                  missedCriteria={loaderData.fits ? null : loaderData.missedCriteria}
                  leaved={participation?.b_request_leaved ?? null}
                  declined={participation ? null : loaderData.declined}
                  reportNamesFarm={reportNamesFarm(request.b_report_type)}
                />
              )}
            </div>
          </div>
        </div>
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

/** Whether a report of this type contains the name and KvK number of the farm. */
function reportNamesFarm(b_report_type: string): boolean {
  return REPORT_TYPE_CONTENTS[b_report_type]?.some((block) => block.id === "farm") ?? false
}

/** Why the farm does not fit the target group, as one sentence. */
function notFitting(missedCriteria: string[]): string {
  return missedCriteria.length > 0
    ? `Uw bedrijf hoort niet bij de doelgroep: het heeft in de gevraagde jaren ${missedCriteria.join(" en ")}.`
    : "Uw bedrijf hoort niet bij de doelgroep van deze uitvraag."
}

/**
 * A request that changed since the farm accepted it: what changed in the terms ("Was" and
 * "Wordt"), and accepting the change, or why the farm cannot.
 */
function ChangedAlert({
  changes,
  isOwner,
  missedCriteria,
}: {
  changes: TermChange[]
  isOwner: boolean
  /** Why the farm no longer fits after the change; `null` when it fits. */
  missedCriteria: string[] | null
}) {
  return (
    <Alert className="border-amber-200 bg-amber-50 text-amber-900">
      <AlertCircle className="h-4 w-4 text-amber-900!" />
      <AlertTitle>De uitvraag is gewijzigd</AlertTitle>
      <AlertDescription className="space-y-3">
        {changes.length > 0 ? (
          // On a phone each change stacks, with "Was" and "Wordt" in the text instead of columns
          <table className="w-full text-left text-sm max-sm:block">
            <caption className="sr-only">Wat er is gewijzigd</caption>
            <thead className="max-sm:hidden">
              <tr className="text-amber-900/80">
                <th scope="col" className="py-1 pr-3 font-medium">
                  <span className="sr-only">Onderdeel</span>
                </th>
                <th scope="col" className="py-1 pr-3 font-medium">
                  Was
                </th>
                <th scope="col" className="py-1 font-medium">
                  Wordt
                </th>
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {changes.map((change) => (
                <tr
                  key={change.label}
                  className="border-t border-amber-200 align-top max-sm:block max-sm:space-y-0.5 max-sm:py-2"
                >
                  <th scope="row" className="py-1.5 pr-3 font-medium max-sm:block max-sm:p-0">
                    {change.label}
                  </th>
                  <td className="py-1.5 pr-3 max-sm:block max-sm:p-0">
                    <span className="sm:hidden">Was: </span>
                    <span>{change.before}</span>
                  </td>
                  <td className="py-1.5 font-medium max-sm:block max-sm:p-0">
                    <span className="font-normal sm:hidden">Wordt: </span>
                    <span>{change.after}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>
            Het rapport, de jaren, de deadline en het einde van de toegang bleven gelijk. Lees het
            doel en de doelgroep na bij &quot;Wat wordt gevraagd&quot;.
          </p>
        )}
        <p>Tot u de wijziging accepteert, dient u in volgens de versie die u eerder accepteerde.</p>
        {missedCriteria !== null ? (
          <p>{`${notFitting(missedCriteria)} Daarom kunt u de wijziging niet accepteren.`}</p>
        ) : isOwner ? (
          <IntentButton intent="join" label="Wijziging accepteren" />
        ) : (
          <p>Alleen de eigenaar van het bedrijf kan de wijziging accepteren.</p>
        )}
      </AlertDescription>
    </Alert>
  )
}

function JoinCard({
  organizationName,
  isOwner,
  open,
  missedCriteria,
  leaved,
  declined,
  reportNamesFarm,
}: {
  organizationName: string
  isOwner: boolean
  open: boolean
  /** Why the farm does not fit the target group; `null` when it fits. */
  missedCriteria: string[] | null
  leaved: Date | null
  /** When the farm said it does not take part, for a request it never took part in. */
  declined: Date | null
  /** The report contains the name and KvK number of the farm. */
  reportNamesFarm: boolean
}) {
  // The first reason that applies: a closed request, a farm outside the target group, or a user
  // who is not the owner
  const reason = !open
    ? "De uitvraag is gesloten: deelnemen kan niet meer."
    : missedCriteria !== null
      ? `${notFitting(missedCriteria)} Daarom kunt u niet deelnemen.`
      : !isOwner
        ? "Alleen de eigenaar van het bedrijf kan deelnemen. Vraag de eigenaar om deel te nemen."
        : null
  return (
    <Card>
      <CardHeader>
        <CardTitle>Deelnemen</CardTitle>
        <CardDescription>
          {leaved
            ? `De deelname van uw bedrijf is beëindigd op ${formatShortDate(leaved)}.`
            : declined
              ? `U gaf op ${formatShortDate(declined)} aan niet deel te nemen. U kunt alsnog deelnemen zolang de uitvraag open is.`
              : "Uw bedrijf neemt nog niet deel."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="max-w-prose">
          {`Neemt u deel, dan krijgt ${organizationName} de naam van uw bedrijf en het e-mailadres van de eigenaren, voor berichten over deze uitvraag. Daarna dient u per jaar een rapport in${reportNamesFarm ? ", met de naam en het KvK-nummer van uw bedrijf" : ""}. Verder krijgt de organisatie alleen die rapporten, zoals ze waren toen u ze maakte, en geen toegang tot uw bedrijf. U kunt een rapport intrekken en uw deelname beëindigen wanneer u wilt.`}
        </p>
        {reason === null ? (
          <div className="flex flex-wrap items-center gap-2">
            <IntentButton intent="join" label="Deelnemen" />
            {/* A request the farm never took part in can be set aside; the organization does
                not see it */}
            {!leaved && !declined && (
              <IntentButton intent="decline" label="Niet deelnemen" variant="outline" />
            )}
          </div>
        ) : (
          <p className="text-muted-foreground">{reason}</p>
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
          {`Uw bedrijf neemt deel sinds ${formatShortDate(joined)}. Per jaar dient u één ${getReportTypeLabel(b_report_type).toLowerCase()} in. Dient u opnieuw in, dan vervangt het nieuwe rapport het eerdere.${canSubmit && canGenerate ? ' Met "Genereren en indienen" maakt u eerst een nieuw rapport van uw gegevens van nu; dat kan een minuut duren.' : ""}`}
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
