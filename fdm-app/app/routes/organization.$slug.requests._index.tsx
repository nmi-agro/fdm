import { listDataRequestParticipants, listDataRequests } from "@nmi-agro/fdm-core"
import { LifeBuoy, Pencil, Plus } from "lucide-react"
import { Link, NavLink, useLoaderData } from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { RemoveRequestDialog } from "~/components/blocks/data-requests/remove-request-dialog"
import { formatShortDate, formatYears, isRequestOpen } from "~/components/blocks/data-requests/util"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { VerifiedMark } from "~/components/blocks/organization/organization-name"
import { getReportTypeLabel } from "~/components/blocks/reports/util"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { getOrganizationForRequests } from "~/lib/data-request.server"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import type { Route } from "./+types/organization.$slug.requests._index"

export const handle: HelpHandle = { help: "uitvragen-organisatie" }

export const meta: Route.MetaFunction = () => {
  return [
    { title: `Uitvragen - Organisatie | ${clientConfig.name}` },
    {
      name: "description",
      content: "Vraag bedrijven om een rapport en bekijk wie deelneemt.",
    },
  ]
}

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationForRequests(
      request,
      params.slug,
      session.principal_id,
    )
    const requests = await listDataRequests(fdm, session.principal_id, organization.id)
    // Per request: the farms that take part now and the reports that are shared now
    const counts = await Promise.all(
      requests.map(async (dataRequest) => {
        const participants = await listDataRequestParticipants(
          fdm,
          session.principal_id,
          dataRequest.b_id_request,
        )
        return {
          participating: participants.filter((p) => p.participation.active).length,
          reports: participants
            .flatMap((p) => p.submissions)
            .filter((submission) => submission.b_unsharing_reason === null).length,
        }
      }),
    )
    return {
      organization,
      requests: requests.map((dataRequest, index) => ({ ...dataRequest, ...counts[index] })),
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

/** A new support ticket that asks to verify the organization. */
function verificationTicketUrl(organization: { name: string; slug: string }) {
  const message = `Graag laten we onze organisatie "${organization.name}" (${organization.slug}) verifiëren, zodat we uitvragen kunnen plaatsen.`
  return `/support/new?message=${encodeURIComponent(message)}`
}

export default function OrganizationDataRequests() {
  const { organization, requests } = useLoaderData<typeof loader>()
  const canCreate = organization.isAdmin && organization.isVerified

  return (
    <div>
      <FarmTitle
        title={`Uitvragen van ${organization.name}`}
        description="Met een uitvraag vraagt u bedrijven om een rapport. Een bedrijf beslist zelf of het deelneemt en welk rapport het indient; uw organisatie krijgt geen toegang tot het bedrijf."
        action={
          canCreate
            ? {
                to: `/organization/${organization.slug}/requests/new`,
                label: "Nieuwe uitvraag",
              }
            : undefined
        }
      />
      <div className="px-4 pb-6 md:px-8 md:pb-8">
        <div className="space-y-4">
          {organization.isVerified ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <VerifiedMark />
              <span>Uw organisatie is geverifieerd. Bedrijven zien dat bij elke uitvraag.</span>
            </p>
          ) : (
            <Alert>
              <AlertTitle>Alleen geverifieerde organisaties plaatsen uitvragen</AlertTitle>
              <AlertDescription>
                <p>
                  Zo weten bedrijven wie om hun gegevens vraagt. Vraag Ondersteuning om uw
                  organisatie te verifiëren.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  nativeButton={false}
                  render={<Link to={verificationTicketUrl(organization)} />}
                >
                  <LifeBuoy aria-hidden="true" />
                  <span>Verificatie aanvragen</span>
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {requests.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>Nog geen uitvragen</EmptyTitle>
                <EmptyDescription>
                  {canCreate
                    ? "Plaats een uitvraag om bedrijven om een rapport te vragen."
                    : "Beheerders van een geverifieerde organisatie kunnen een uitvraag plaatsen."}
                </EmptyDescription>
              </EmptyHeader>
              {canCreate && (
                <EmptyContent>
                  <Button
                    nativeButton={false}
                    render={<Link to={`/organization/${organization.slug}/requests/new`} />}
                  >
                    <Plus aria-hidden="true" />
                    <span>Nieuwe uitvraag</span>
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <div className="relative overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Uitvraag</TableHead>
                    {/* Left out on narrow screens, like the dates on the reports table */}
                    <TableHead className="hidden lg:table-cell">Rapport</TableHead>
                    <TableHead>Jaren</TableHead>
                    <TableHead className="hidden md:table-cell">Deadline</TableHead>
                    <TableHead className="text-end">Bedrijven</TableHead>
                    <TableHead className="text-end">Rapporten</TableHead>
                    <TableHead>Status</TableHead>
                    {organization.isAdmin && <TableHead className="text-end">Acties</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((request) => (
                    <TableRow key={request.b_id_request}>
                      <TableCell className="min-w-48 font-medium whitespace-normal">
                        <span className="flex flex-wrap items-center gap-2">
                          <NavLink
                            to={`/organization/${organization.slug}/requests/${request.b_id_request}`}
                            className="hover:underline"
                          >
                            {request.b_request_title}
                          </NavLink>
                          {request.b_request_link_only && (
                            <Badge variant="outline" className="font-normal">
                              Alleen via link
                            </Badge>
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {getReportTypeLabel(request.b_report_type)}
                      </TableCell>
                      <TableCell>{formatYears(request.b_request_years)}</TableCell>
                      <TableCell className="text-muted-foreground hidden md:table-cell">
                        {request.b_request_deadline
                          ? formatShortDate(request.b_request_deadline)
                          : "Geen"}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {request.participating}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{request.reports}</TableCell>
                      <TableCell>
                        {isRequestOpen(request) ? (
                          <Badge variant="outline">Open</Badge>
                        ) : (
                          <span className="text-muted-foreground text-sm">Gesloten</span>
                        )}
                      </TableCell>
                      {organization.isAdmin && (
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            {canCreate && isRequestOpen(request) && (
                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="text-muted-foreground h-8 w-8"
                                      aria-label={`Uitvraag ${request.b_request_title} wijzigen`}
                                      nativeButton={false}
                                      render={
                                        <Link
                                          to={`/organization/${organization.slug}/requests/${request.b_id_request}/edit`}
                                        />
                                      }
                                    >
                                      <Pencil className="h-4 w-4" aria-hidden="true" />
                                    </Button>
                                  }
                                />
                                <TooltipContent>Wijzigen</TooltipContent>
                              </Tooltip>
                            )}
                            <RemoveRequestDialog
                              slug={organization.slug}
                              b_id_request={request.b_id_request}
                              title={request.b_request_title}
                              compact
                            />
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
