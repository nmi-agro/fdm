import { listDataRequests } from "@nmi-agro/fdm-core"
import { BadgeCheck, Plus } from "lucide-react"
import { Link, NavLink, useLoaderData } from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { formatShortDate, formatYears, isRequestOpen } from "~/components/blocks/data-requests/util"
import { FarmContent } from "~/components/blocks/farm/farm-content"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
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
    return { organization, requests }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

export default function OrganizationDataRequests() {
  const { organization, requests } = useLoaderData<typeof loader>()
  const canCreate = organization.isAdmin && organization.isVerified

  return (
    <div>
      <FarmTitle
        title={`Uitvragen van ${organization.name}`}
        description="Met een uitvraag vraag je bedrijven om een rapport. Een bedrijf beslist zelf of het deelneemt en welk rapport het indient; je organisatie krijgt geen toegang tot het bedrijf."
        action={
          canCreate
            ? {
                to: `/organization/${organization.slug}/requests/new`,
                label: "Nieuwe uitvraag",
              }
            : undefined
        }
      />
      <FarmContent>
        <div className="space-y-4 pb-6">
          {organization.isVerified ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <BadgeCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <span>Je organisatie is geverifieerd. Bedrijven zien dat bij elke uitvraag.</span>
            </p>
          ) : (
            <Alert>
              <AlertTitle>Alleen geverifieerde organisaties plaatsen uitvragen</AlertTitle>
              <AlertDescription>
                Zo weten bedrijven wie om hun gegevens vraagt. Neem contact op met Ondersteuning om
                je organisatie te laten verifiëren.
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
                    <TableHead>Rapport</TableHead>
                    <TableHead>Jaren</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.map((request) => (
                    <TableRow key={request.b_id_request}>
                      <TableCell className="font-medium">
                        <NavLink
                          to={`/organization/${organization.slug}/requests/${request.b_id_request}`}
                          className="hover:underline"
                        >
                          {request.b_request_title}
                        </NavLink>
                      </TableCell>
                      <TableCell>{getReportTypeLabel(request.b_report_type)}</TableCell>
                      <TableCell>{formatYears(request.b_request_years)}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {request.b_request_deadline
                          ? formatShortDate(request.b_request_deadline)
                          : "Geen"}
                      </TableCell>
                      <TableCell>
                        {isRequestOpen(request) ? (
                          <Badge variant="outline">Open</Badge>
                        ) : (
                          <span className="text-muted-foreground text-sm">Gesloten</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </FarmContent>
    </div>
  )
}
