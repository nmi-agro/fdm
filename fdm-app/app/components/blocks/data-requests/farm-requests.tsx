import type { DataRequestOrganization, DataRequestParticipation } from "@nmi-agro/fdm-core"
import { ChevronRight } from "lucide-react"
import { NavLink } from "react-router"
import { OrganizationName } from "~/components/blocks/organization/organization-name"
import { getReportTypeLabel } from "~/components/blocks/reports/util"
import { Badge } from "~/components/ui/badge"
import { formatShortDate, formatYears } from "./util"

export type FarmDataRequest = {
  b_id_request: string
  b_request_title: string
  b_report_type: string
  b_request_years: number[]
  b_request_deadline: Date | null
  organization: DataRequestOrganization
  participation: DataRequestParticipation | null
}

/** How the farm takes part in a request, as a short status. */
function ParticipationStatus({
  participation,
}: {
  participation: DataRequestParticipation | null
}) {
  if (!participation) return <Badge>Nieuw</Badge>
  if (!participation.active) {
    return <span className="text-muted-foreground text-sm">Deelname beëindigd</span>
  }
  if (participation.changed) return <Badge variant="secondary">Gewijzigd</Badge>
  return <Badge variant="outline">U neemt deel</Badge>
}

/** The organization of a request: its logo, name and verified sign. */
export function RequestOrganization({
  organization,
  logoClassName,
}: {
  organization: DataRequestOrganization
  logoClassName?: string
}) {
  return (
    <OrganizationName
      name={organization.name}
      isVerified={organization.isVerified}
      logo={organization.logo}
      showLogo
      logoClassName={logoClassName}
    />
  )
}

/**
 * The data requests of a farm on its reports page: the ones it takes part in and the open ones it
 * fits. Each opens the page of the request, where the farm decides to take part and submits.
 */
export function FarmDataRequests({
  b_id_farm,
  requests,
}: {
  b_id_farm: string
  requests: FarmDataRequest[]
}) {
  return (
    <section className="space-y-3" aria-labelledby="farm-data-requests">
      <div>
        <h2 id="farm-data-requests" className="text-lg font-semibold">
          Uitvragen
        </h2>
        <p className="text-muted-foreground text-sm">
          Organisaties die om een rapport van uw bedrijf vragen. U beslist zelf of u deelneemt.
        </p>
      </div>
      <ul className="divide-y rounded-md border">
        {requests.map((request) => (
          <li key={request.b_id_request}>
            <NavLink
              to={`/farm/${b_id_farm}/requests/${request.b_id_request}`}
              className="hover:bg-muted/50 flex items-center gap-4 px-4 py-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium">{request.b_request_title}</p>
                <p className="text-muted-foreground flex text-sm">
                  <RequestOrganization organization={request.organization} />
                </p>
                <p className="text-muted-foreground text-sm">
                  <span>
                    {`${getReportTypeLabel(request.b_report_type)} ${formatYears(request.b_request_years)}`}
                  </span>
                  {request.b_request_deadline && (
                    <span>{` · deadline ${formatShortDate(request.b_request_deadline)}`}</span>
                  )}
                </p>
              </div>
              <ParticipationStatus participation={request.participation} />
              <ChevronRight className="text-muted-foreground h-4 w-4" aria-hidden="true" />
            </NavLink>
          </li>
        ))}
      </ul>
    </section>
  )
}
