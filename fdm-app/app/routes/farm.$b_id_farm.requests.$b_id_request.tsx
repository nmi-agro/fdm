import { IndicatorsUnavailableError } from "@nmi-agro/fdm-calculator"
import {
  checkPermission,
  declineDataRequest,
  getDataRequestForFarm,
  getFarm,
  getFarms,
  getFields,
  getMatchingFieldIds,
  getReport,
  getReports,
  joinDataRequest,
  leaveDataRequest,
  listReportSharings,
  submitReport,
  withdrawReport,
} from "@nmi-agro/fdm-core"
import { createReportStatusChecker, establishReport } from "@nmi-agro/fdm-reports"
import { data, Link, NavLink, useFetcher, useLoaderData } from "react-router"
import { dataWithError, dataWithSuccess } from "remix-toast"
import z from "zod"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { RequestOrganization } from "~/components/blocks/data-requests/farm-requests"
import { RequestSummary } from "~/components/blocks/data-requests/request-summary"
import {
  describeMatchingFields,
  formatShortDate,
  isRequestOpen,
} from "~/components/blocks/data-requests/util"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { Header } from "~/components/blocks/header/base"
import { HeaderFarm } from "~/components/blocks/header/farm"
import {
  getReportTypeLabel,
  REPORT_SCORES_UNAVAILABLE_MESSAGE,
  REPORT_TYPE_CONTENTS,
} from "~/components/blocks/reports/util"
import { BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator } from "~/components/ui/breadcrumb"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Spinner } from "~/components/ui/spinner"
import { gcsStorage, isGcsConfigured } from "~/integrations/gcs.server"
import { getNmiApiKey } from "~/integrations/nmi.server"
import { getSession } from "~/lib/auth.server"
import { getTimeframeForYears } from "~/lib/calendar"
import { clientConfig } from "~/lib/config"
import { getFarmsThatFitRequest, getRequestLabels } from "~/lib/data-request.server"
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

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const { b_id_farm, b_id_request } = params
    const session = await getSession(request)
    const entry = await getDataRequestForFarm(fdm, session.principal_id, b_id_request, b_id_farm)
    const terms = entry.request
    const [
      farm,
      fitting,
      reportsOfType,
      sharings,
      labels,
      farmSharePermission,
      farmWritePermission,
    ] = await Promise.all([
      getFarm(fdm, session.principal_id, b_id_farm),
      getFarms(fdm, session.principal_id).then((farms) =>
        getFarmsThatFitRequest(session.principal_id, b_id_request, farms),
      ),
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
    // Only reports of the scope the request asks for can be submitted: made for this request when
    // it asks for the matching fields only, of the whole farm otherwise
    const reports = reportsOfType.filter(
      (report) =>
        report.b_report_parameters.b_id_request ===
        (terms.b_request_matching_fields_only ? b_id_request : undefined),
    )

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
                  // Still submitted to another request of the organization, such as one it ended:
                  // the organization holds this report already, so only a new version can be submitted
                  heldByOrganization: sharings.some(
                    (sharing) =>
                      sharing.b_id_report === latest.b_id_report &&
                      sharing.b_id_organization === entry.organization.b_id_organization &&
                      sharing.b_id_request !== b_id_request,
                  ),
                }
              : null,
          }
        }),
    )

    // For a report of only the matching fields: how many fields of the farm that is, in the newest
    // requested year
    let scopeNote: string | undefined
    if (terms.b_request_matching_fields_only) {
      const year = Math.max(...terms.b_request_years)
      const [matching, fields] = await Promise.all([
        getMatchingFieldIds(fdm, session.principal_id, b_id_farm, terms, year),
        getFields(fdm, session.principal_id, b_id_farm, getTimeframeForYears(year, year)),
      ])
      scopeNote = `In ${year}: ${matching.length} van de ${fields.length} percelen van uw bedrijf.`
    }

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
      // Switching farms stays on this request, so only farms it is open to are offered
      farmOptions: [
        ...(fitting.candidates.some(({ farm: f }) => f.b_id_farm === b_id_farm)
          ? []
          : [{ b_id_farm, b_name_farm: farm.b_name_farm }]),
        ...fitting.candidates.map(({ farm: f }) => ({
          b_id_farm: f.b_id_farm,
          b_name_farm: f.b_name_farm,
        })),
      ],
      request: entry.request,
      organization: entry.organization,
      participation: entry.participation,
      declined: entry.b_request_declined,
      fits: entry.eligibility.fits,
      missedCriteria,
      regionNote: region
        ? `${region.matchingFields} van de ${region.totalFields} percelen van uw bedrijf in de gevraagde jaren liggen in het gebied.`
        : undefined,
      scopeNote,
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
        `Uw bedrijf neemt deel. ${entry.organization.name} ziet nu de naam van uw bedrijf, en de rapporten die u indient.`,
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
      // Only a report submitted to this request: from a page that is out of date, the same report
      // may by now be submitted to another request of the organization
      const sharings = await listReportSharings(fdm, session.principal_id, b_id_farm)
      const submittedHere = sharings.some(
        (sharing) =>
          sharing.b_id_report === formValues.b_id_report && sharing.b_id_request === b_id_request,
      )
      if (!submittedHere) {
        return dataWithError(null, "Dit rapport is niet (meer) ingediend bij deze uitvraag.", {
          status: 400,
        })
      }
      await withdrawReport(
        fdm,
        session.principal_id,
        formValues.b_id_report,
        entry.organization.b_id_organization,
      )
      return dataWithSuccess(null, "Het rapport is ingetrokken.")
    }

    if (formValues.intent === "submit") {
      const terms = entry.request
      if (!terms.b_request_years.includes(formValues.year)) {
        return dataWithError(null, "De uitvraag vraagt geen rapport van dit jaar.")
      }
      // Refuse before generating, so no report is made that cannot be submitted. Core checks again
      if (!entry.participation?.active || !isRequestOpen(entry.request)) {
        return dataWithError(
          null,
          "U kunt niets meer indienen: de uitvraag is gesloten of uw deelname is beëindigd.",
          { status: 400 },
        )
      }
      // Submitting shares the report, which only the owner may do (an advisor may generate)
      const canShare = await checkPermission(
        fdm,
        "farm",
        "share",
        b_id_farm,
        session.principal_id,
        "routes/farm.$b_id_farm.requests.$b_id_request",
        false,
      )
      if (!canShare) {
        return dataWithError(null, "Alleen de eigenaar van het bedrijf dient rapporten in.", {
          status: 400,
        })
      }
      let b_id_report = formValues.b_id_report
      if (b_id_report) {
        const report = await getReport(fdm, session.principal_id, b_id_report)
        // An unknown report is refused by core
        if (report && report.b_report_year !== formValues.year) {
          return dataWithError(null, "Dit rapport is van een ander jaar.", { status: 400 })
        }
      } else {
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
          // A report of only the matching fields is made for this request
          b_id_request: terms.b_request_matching_fields_only ? b_id_request : undefined,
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
    // The soil scores of a report (such as the BBWP) are unavailable: a known state, not a bug
    if (error instanceof IndicatorsUnavailableError) {
      return dataWithError(null, REPORT_SCORES_UNAVAILABLE_MESSAGE)
    }
    return handleActionError(error)
  }
}

export default function FarmDataRequestPage() {
  const loaderData = useLoaderData<typeof loader>()
  const { b_id_farm, farmOptions, request, organization, participation } = loaderData
  const active = participation?.active ?? false
  const open = isRequestOpen(request)
  const ended = request.b_request_status === "ended"
  // A farm that took part until the organization ended the request still sees what it submitted
  const showSubmissions =
    active || (ended && participation !== null && !participation.b_request_leaved)
  // After leaving, submitted reports stay shared until the farm withdraws them, so they stay listed
  const submittedYears = loaderData.years.filter((row) => row.submitted)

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
                  scopeNote={loaderData.scopeNote}
                  audience="farm"
                />
              </CardContent>
            </Card>
            <div className="space-y-6">
              {showSubmissions && participation ? (
                <SubmissionsCard
                  b_id_farm={b_id_farm}
                  years={loaderData.years}
                  joined={participation.b_request_joined}
                  canSubmit={loaderData.farmSharePermission && open && active}
                  // Also after the end date of access, when nothing can be submitted any more
                  canLeave={loaderData.farmSharePermission && active}
                  // After the organization ends the request, submitted reports stay shared until
                  // the farm withdraws them, so withdrawing stays possible here
                  canWithdraw={loaderData.farmSharePermission && (open || ended)}
                  closedReason={
                    !loaderData.farmSharePermission
                      ? "Alleen de eigenaar van het bedrijf dient rapporten in of trekt ze in."
                      : ended
                        ? `${organization.name} heeft de uitvraag beëindigd: u kunt niets meer indienen. Ingediende rapporten blijven gedeeld tot u ze intrekt of de toegang eindigt.`
                        : "De uitvraag is gesloten: u kunt niets meer indienen."
                  }
                  canGenerate={loaderData.canGenerate}
                  b_report_type={loaderData.submitReportType}
                  matchingFieldsOnly={request.b_request_matching_fields_only}
                />
              ) : (
                <>
                  <JoinCard
                    organizationName={organization.name}
                    isOwner={loaderData.farmSharePermission}
                    open={open}
                    ended={ended}
                    missedCriteria={loaderData.fits ? null : loaderData.missedCriteria}
                    leaved={participation?.b_request_leaved ?? null}
                    declined={participation ? null : loaderData.declined}
                    reportNamesFarm={reportNamesFarm(request.b_report_type)}
                    matchingFields={
                      request.b_request_matching_fields_only
                        ? describeMatchingFields(request)
                        : null
                    }
                  />
                  {participation && submittedYears.length > 0 && (
                    <SubmissionsCard
                      b_id_farm={b_id_farm}
                      years={submittedYears}
                      joined={participation.b_request_joined}
                      leaved={participation.b_request_leaved}
                      canSubmit={false}
                      canWithdraw={loaderData.farmSharePermission}
                      closedReason={
                        loaderData.farmSharePermission
                          ? "U kunt niets meer indienen. Ingediende rapporten blijven gedeeld tot u ze intrekt of de toegang eindigt."
                          : "Alleen de eigenaar van het bedrijf trekt rapporten in."
                      }
                      canGenerate={false}
                      b_report_type={loaderData.submitReportType}
                      matchingFieldsOnly={request.b_request_matching_fields_only}
                    />
                  )}
                </>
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
  return (
    Object.hasOwn(REPORT_TYPE_CONTENTS, b_report_type) &&
    REPORT_TYPE_CONTENTS[b_report_type].some((block) => block.id === "farm")
  )
}

/** Why the farm does not fit the target group, as one sentence. */
function notFitting(missedCriteria: string[]): string {
  return missedCriteria.length > 0
    ? `Uw bedrijf hoort niet bij de doelgroep: het heeft in de gevraagde jaren ${missedCriteria.join(" en ")}.`
    : "Uw bedrijf hoort niet bij de doelgroep van deze uitvraag."
}

function JoinCard({
  organizationName,
  isOwner,
  open,
  ended,
  missedCriteria,
  leaved,
  declined,
  reportNamesFarm,
  matchingFields,
}: {
  organizationName: string
  isOwner: boolean
  /**
   * For a report of only the fields that meet the region and crop criteria: those fields, as
   * "de percelen die …"; `null` for a report of the whole farm.
   */
  matchingFields: string | null
  open: boolean
  /** The organization ended the request. */
  ended: boolean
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
  const reason = ended
    ? `${organizationName} heeft de uitvraag beëindigd: deelnemen kan niet meer.`
    : !open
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
          {`Neemt u deel, dan krijgt ${organizationName} de naam van uw bedrijf en het e-mailadres van de eigenaren, voor berichten over deze uitvraag. Daarna dient u per jaar een rapport in${reportNamesFarm ? ", met de naam en het KvK-nummer van uw bedrijf" : ""}.${matchingFields ? ` Dat rapport bevat alleen ${matchingFields}, maar de totalen van het bedrijf gaan over al uw percelen.` : ""} Verder krijgt de organisatie alleen die rapporten, zoals ze waren toen u ze maakte, en geen toegang tot uw bedrijf. U kunt een rapport intrekken en uw deelname beëindigen wanneer u wilt.`}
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
  latest: {
    b_id_report: string
    b_report_date: Date
    status: string
    heldByOrganization: boolean
  } | null
}

function SubmissionsCard({
  b_id_farm,
  years,
  joined,
  leaved = null,
  canSubmit,
  canWithdraw,
  canLeave = false,
  closedReason,
  canGenerate,
  b_report_type,
  matchingFieldsOnly,
}: {
  b_id_farm: string
  years: YearRow[]
  /** Only reports made for this request, of the matching fields, count. */
  matchingFieldsOnly: boolean
  joined: Date
  /** When the participation ended; the reports submitted before stay listed. */
  leaved?: Date | null
  canSubmit: boolean
  canWithdraw: boolean
  /** The owner can end the participation ("Deelname beëindigen"). */
  canLeave?: boolean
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
          {leaved
            ? `Uw bedrijf nam deel van ${formatShortDate(joined)} tot ${formatShortDate(leaved)}. Deze rapporten diende u in.`
            : `Uw bedrijf neemt deel sinds ${formatShortDate(joined)}. Per jaar dient u één ${getReportTypeLabel(b_report_type).toLowerCase()} in. Dient u opnieuw in, dan vervangt het nieuwe rapport het eerdere.${matchingFieldsOnly ? " Hier telt alleen een rapport dat u voor deze uitvraag maakt, met alleen de passende percelen; rapporten van uw hele bedrijf staan hier daarom niet." : ""}${canSubmit && canGenerate ? ' Met "Genereren en indienen" maakt u eerst een nieuw rapport van uw gegevens van nu; dat kan een minuut duren.' : ""}`}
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
              {(canSubmit || (canWithdraw && row.submitted)) && (
                <YearActions row={row} canGenerate={canGenerate} canSubmit={canSubmit} />
              )}
            </li>
          ))}
        </ul>
        {canLeave && (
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
 * otherwise generate a new report and submit that; withdraw a submitted report. Without
 * `canSubmit` only withdrawing is offered.
 */
function YearActions({
  row,
  canGenerate,
  canSubmit,
}: {
  row: YearRow
  canGenerate: boolean
  canSubmit: boolean
}) {
  // A report the organization already holds through another request cannot be submitted again
  const latestIsFresh = row.latest?.status === "fresh" && !row.latest.heldByOrganization
  const latestSubmitted = row.submitted?.isLatest ?? false
  return (
    <span className="flex flex-wrap items-center gap-2">
      {!canSubmit ? null : latestIsFresh && !latestSubmitted && row.latest ? (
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
