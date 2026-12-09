import {
  type DataRequestParticipant,
  endDataRequest,
  fdmSchema,
  getDataRequest,
  leaveDataRequest,
  listDataRequestParticipants,
  removeDataRequest,
} from "@nmi-agro/fdm-core"
import { Braces, CircleStop, Pencil } from "lucide-react"
import { data, Link, NavLink, useFetcher, useLoaderData } from "react-router"
import {
  dataWithSuccess,
  dataWithWarning,
  redirectWithSuccess,
  redirectWithWarning,
} from "remix-toast"
import z from "zod"
import type { HelpHandle } from "~/lib/manual/help-targets"
import {
  ApprovalAlert,
  getRequestStage,
  RequestStageBadge,
} from "~/components/blocks/data-requests/approval-status"
import { RemoveRequestDialog } from "~/components/blocks/data-requests/remove-request-dialog"
import { RequestSummary } from "~/components/blocks/data-requests/request-summary"
import { formatShortDate } from "~/components/blocks/data-requests/util"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { getReceivedReportStatus } from "~/components/blocks/reports/util"
import { CopyButton } from "~/components/custom/copy-button"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "~/components/ui/alert-dialog"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
import { Spinner } from "~/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { serverConfig } from "~/lib/config.server"
import {
  getDataRequestFarmsToNotify,
  getOrganizationForRequests,
  getRequestLabels,
  notifyDataRequestFarms,
} from "~/lib/data-request.server"
import { handleActionError, handleLoaderError, isToastResponse } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { extractFormValuesFromRequest } from "~/lib/form"
import type { Route } from "./+types/organization.$slug.requests.$b_id_request._index"

export const handle: HelpHandle = { help: "uitvragen-organisatie" }

/** The rest of the toast when not every farm got the e-mail about the change. */
const NOT_ALL_SENT = "maar niet alle deelnemende bedrijven konden hiervan een e-mail krijgen."

export const meta: Route.MetaFunction = ({ loaderData }) => {
  return [
    {
      title: `${loaderData?.request.b_request_title ?? "Uitvraag"} - Organisatie | ${clientConfig.name}`,
    },
    { name: "description", content: "Bekijk een uitvraag en de bedrijven die deelnemen." },
  ]
}

/** Throws 404 when the request is not one of this organization. */
async function getRequestOfOrganization(
  principal_id: string,
  b_id_request: string,
  b_id_organization: string,
) {
  const request = await getDataRequest(fdm, principal_id, b_id_request)
  if (request.b_id_organization !== b_id_organization) {
    throw data("Uitvraag niet gevonden", { status: 404, statusText: "Uitvraag niet gevonden" })
  }
  return request
}

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationForRequests(
      request,
      params.slug,
      session.principal_id,
    )
    const dataRequest = await getRequestOfOrganization(
      session.principal_id,
      params.b_id_request,
      organization.id,
    )
    const [participants, labels] = await Promise.all([
      listDataRequestParticipants(fdm, session.principal_id, params.b_id_request),
      getRequestLabels([dataRequest]),
    ])
    return {
      organization,
      request: dataRequest,
      participants,
      labels,
      reasonOptions: fdmSchema.reportUnsharingReasonOptions,
      invitationUrl: new URL(
        `/farm/requests/${dataRequest.b_id_request}`,
        serverConfig.url,
      ).toString(),
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

const ActionSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("end_participation"), b_id_farm: z.string().min(1) }),
  z.object({ intent: z.literal("end_request") }),
  z.object({ intent: z.literal("remove_request") }),
])

export async function action({ request, params }: Route.ActionArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationForRequests(
      request,
      params.slug,
      session.principal_id,
    )
    await getRequestOfOrganization(session.principal_id, params.b_id_request, organization.id)
    const formValues = await extractFormValuesFromRequest(request, ActionSchema)
    if (formValues.intent === "remove_request") {
      // Read before deleting: afterwards the participations are gone
      const notification = await getDataRequestFarmsToNotify(
        session.principal_id,
        params.b_id_request,
      )
      await removeDataRequest(fdm, session.principal_id, params.b_id_request)
      const allSent = await notifyDataRequestFarms(notification, "removed")
      const to = `/organization/${organization.slug}/requests`
      return allSent
        ? redirectWithSuccess(
            to,
            "De uitvraag is verwijderd. De deelnemende bedrijven krijgen hiervan een e-mail.",
          )
        : redirectWithWarning(to, `De uitvraag is verwijderd, ${NOT_ALL_SENT}`)
    }
    if (formValues.intent === "end_request") {
      // Read before ending: afterwards no farm takes part any more
      const notification = await getDataRequestFarmsToNotify(
        session.principal_id,
        params.b_id_request,
      )
      await endDataRequest(fdm, session.principal_id, params.b_id_request)
      const allSent = await notifyDataRequestFarms(notification, "closed")
      const stayShared =
        "Ingediende rapporten blijven gedeeld tot het bedrijf ze intrekt of de toegang eindigt."
      return allSent
        ? dataWithSuccess(
            null,
            `De uitvraag is beëindigd. De deelnemende bedrijven krijgen hiervan een e-mail. ${stayShared}`,
          )
        : dataWithWarning(null, `De uitvraag is beëindigd, ${NOT_ALL_SENT} ${stayShared}`)
    }
    if (formValues.intent === "end_participation") {
      await leaveDataRequest(fdm, session.principal_id, params.b_id_request, formValues.b_id_farm)
      const allSent = await notifyDataRequestFarms(
        await getDataRequestFarmsToNotify(
          session.principal_id,
          params.b_id_request,
          formValues.b_id_farm,
        ),
        "ended",
      )
      const stayShared =
        "Ingediende rapporten blijven gedeeld tot het bedrijf ze intrekt of de toegang eindigt."
      return allSent
        ? dataWithSuccess(
            null,
            `De deelname is beëindigd en het bedrijf krijgt hiervan een e-mail. ${stayShared}`,
          )
        : dataWithWarning(
            null,
            `De deelname is beëindigd, maar de e-mail aan het bedrijf kon niet worden verstuurd. ${stayShared}`,
          )
    }
    throw data("Ongeldige actie", { status: 400 })
  } catch (error) {
    if (isToastResponse(error)) return error
    return handleActionError(error)
  }
}

export default function OrganizationDataRequest() {
  const { organization, request, participants, labels, reasonOptions, invitationUrl } =
    useLoaderData<typeof loader>()
  const canEdit = organization.isAdmin && organization.isVerified
  const stage = getRequestStage(request)
  const open = stage === "open"
  const hasSubmissions = participants.some((participant) =>
    participant.submissions.some((submission) => submission.b_unsharing_reason === null),
  )

  return (
    <div>
      <FarmTitle
        title={request.b_request_title}
        wrapTitle
        description={`Uitvraag van ${organization.name}, geplaatst op ${formatShortDate(request.created)}.`}
        rightNode={
          <div className="flex flex-wrap items-center gap-2">
            <RequestStageBadge stage={stage} />
            {canEdit && stage !== "ended" && (
              <Button
                variant="outline"
                nativeButton={false}
                render={
                  <Link
                    to={`/organization/${organization.slug}/requests/${request.b_id_request}/edit`}
                  />
                }
              >
                <Pencil aria-hidden="true" />
                <span>Wijzigen</span>
              </Button>
            )}
            {organization.isAdmin && open && (
              <EndRequestButton
                title={request.b_request_title}
                activeFarms={
                  participants.filter((participant) => participant.participation.active).length
                }
              />
            )}
            {organization.isAdmin && (
              <RemoveRequestDialog
                slug={organization.slug}
                b_id_request={request.b_id_request}
                title={request.b_request_title}
                canEnd={open}
              />
            )}
          </div>
        }
      />
      {(stage === "pending" || stage === "rejected") && (
        <div className="px-4 pb-6 md:px-8">
          <ApprovalAlert
            stage={stage}
            reason={request.b_request_rejecting_reason}
            canEdit={canEdit}
            editTo={`/organization/${organization.slug}/requests/${request.b_id_request}/edit`}
          />
        </div>
      )}
      {/* The link and the farms that take part come first: that is the work on this page; what
          the request asks is there to look up */}
      <div className="grid gap-6 px-4 pb-6 md:px-8 md:pb-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Uitnodigingslink</CardTitle>
              <CardDescription>
                {
                  {
                    open: "Stuur deze link naar de bedrijven. Een bedrijf dat bij de doelgroep hoort, ziet de uitvraag ook zelf bij zijn rapporten.",
                    pending: "De link komt beschikbaar zodra de uitvraag is goedgekeurd.",
                    rejected: "De link komt beschikbaar zodra de uitvraag is goedgekeurd.",
                    closed:
                      "De toegang is geëindigd: bedrijven kunnen niet meer deelnemen en uw organisatie opent de ingediende rapporten niet meer.",
                    ended: "De uitvraag is beëindigd: bedrijven kunnen niet meer deelnemen.",
                  }[stage]
                }
              </CardDescription>
            </CardHeader>
            {open && (
              <CardContent className="flex flex-wrap items-center gap-2">
                <code className="bg-muted min-w-0 flex-1 rounded-md px-3 py-2 text-sm break-all">
                  {invitationUrl}
                </code>
                <CopyButton value={invitationUrl} context="uitnodigingslink" className="h-9" />
              </CardContent>
            )}
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Deelnemende bedrijven</CardTitle>
              <CardDescription>
                U ziet een bedrijf pas als het deelneemt. Uw organisatie krijgt de rapporten die het
                indient, geen toegang tot het bedrijf. Berichten over de uitvraag gaan per e-mail
                naar de eigenaren van het bedrijf.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {participants.length === 0 ? (
                <p className="text-muted-foreground text-sm">Nog geen bedrijven.</p>
              ) : (
                <ParticipantsTable
                  participants={participants}
                  slug={organization.slug}
                  reasonOptions={reasonOptions}
                  canEnd={organization.isAdmin}
                />
              )}
              {hasSubmissions && (
                <a
                  href={`/api/organization/${organization.slug}/requests/${request.b_id_request}/download.json`}
                  download
                  className={buttonVariants({ variant: "outline" })}
                >
                  <Braces aria-hidden="true" />
                  <span>Alle rapporten downloaden (JSON)</span>
                </a>
              )}
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Wat wordt gevraagd</CardTitle>
            <CardDescription>
              {`Zo zien bedrijven de uitvraag${
                organization.isVerified
                  ? ", met het vinkje van een geverifieerde organisatie."
                  : "."
              }${
                request.b_request_businessids?.length
                  ? " De KvK-nummers zien alleen beheerders van uw organisatie."
                  : ""
              }`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RequestSummary request={request} labels={labels} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function ParticipantsTable({
  participants,
  slug,
  reasonOptions,
  canEnd,
}: {
  participants: DataRequestParticipant[]
  slug: string
  reasonOptions: { value: string; label: string }[]
  canEnd: boolean
}) {
  return (
    <div className="relative overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Bedrijf</TableHead>
            <TableHead>Deelname</TableHead>
            <TableHead>Rapporten</TableHead>
            {canEnd && <TableHead className="text-end">Acties</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {participants.map((participant) => (
            <TableRow key={participant.b_id_farm}>
              <TableCell className="font-medium">
                {participant.b_name_farm ?? "Onbekend bedrijf"}
              </TableCell>
              <TableCell className="text-sm">
                {participant.participation.active ? (
                  <span>Sinds {formatShortDate(participant.participation.b_request_joined)}</span>
                ) : (
                  <span className="text-muted-foreground">
                    {`Beëindigd${
                      participant.participation.b_request_leaved
                        ? ` op ${formatShortDate(participant.participation.b_request_leaved)}`
                        : ""
                    }`}
                  </span>
                )}
              </TableCell>
              <TableCell>
                <ul className="space-y-1 text-sm">
                  {participant.submissions.length === 0 && (
                    <li className="text-muted-foreground">Nog geen</li>
                  )}
                  {participant.submissions.map((submission) => (
                    <li key={submission.b_id_sharing} className="flex flex-wrap items-center gap-2">
                      {submission.b_unsharing_reason === null && submission.b_id_report ? (
                        <NavLink
                          to={`/organization/${slug}/reports/${submission.b_id_report}`}
                          className="hover:underline"
                        >
                          {submission.b_report_year}
                        </NavLink>
                      ) : (
                        <span>{submission.b_report_year}</span>
                      )}
                      <span className="text-muted-foreground">
                        {submission.b_unsharing_reason === null
                          ? `ingediend op ${formatShortDate(submission.b_sharing_date)}`
                          : getReceivedReportStatus(submission, reasonOptions).toLowerCase()}
                      </span>
                      {submission.afterDeadline && <Badge variant="outline">Na de deadline</Badge>}
                    </li>
                  ))}
                </ul>
              </TableCell>
              {canEnd && (
                <TableCell className="text-end">
                  {participant.participation.active && (
                    <EndParticipationButton
                      b_id_farm={participant.b_id_farm}
                      farmName={participant.b_name_farm ?? "dit bedrijf"}
                    />
                  )}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/**
 * "Beëindigen" for an open request, confirmed first because the farms that take part are told by
 * e-mail and it cannot be undone.
 */
function EndRequestButton({ title, activeFarms }: { title: string; activeFarms: number }) {
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== "idle"
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button type="button" variant="outline" disabled={isSubmitting}>
            {isSubmitting ? <Spinner /> : <CircleStop aria-hidden="true" />}
            <span>Beëindigen</span>
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`Uitvraag "${title}" beëindigen?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {`Bedrijven kunnen daarna niet meer deelnemen of rapporten indienen. ${
              activeFarms === 0
                ? "Er nemen nog geen bedrijven deel."
                : activeFarms === 1
                  ? "De eigenaren van het deelnemende bedrijf krijgen een e-mail."
                  : `De eigenaren van de ${activeFarms} deelnemende bedrijven krijgen een e-mail.`
            } Ingediende rapporten blijven gedeeld tot het bedrijf ze intrekt of de toegang eindigt. Dit kunt u niet ongedaan maken.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Annuleren</AlertDialogCancel>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="end_request" />
            <Button type="submit" variant="destructive" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Spinner />}
              <span>Uitvraag beëindigen</span>
            </Button>
          </fetcher.Form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** "Deelname beëindigen" for a farm, confirmed first because the farm is told by e-mail. */
function EndParticipationButton({ b_id_farm, farmName }: { b_id_farm: string; farmName: string }) {
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== "idle"
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button type="button" variant="outline" size="sm" disabled={isSubmitting}>
            {isSubmitting && <Spinner />}
            <span>Deelname beëindigen</span>
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`Deelname van ${farmName} beëindigen?`}</AlertDialogTitle>
          <AlertDialogDescription>
            Het bedrijf kan daarna niets meer indienen voor deze uitvraag en krijgt hiervan een
            e-mail. Ingediende rapporten blijven gedeeld tot het bedrijf ze intrekt of de toegang
            eindigt. Het bedrijf kan opnieuw deelnemen zolang de uitvraag open is.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Annuleren</AlertDialogCancel>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="end_participation" />
            <input type="hidden" name="b_id_farm" value={b_id_farm} />
            <Button type="submit" variant="destructive" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Spinner />}
              <span>Deelname beëindigen</span>
            </Button>
          </fetcher.Form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
