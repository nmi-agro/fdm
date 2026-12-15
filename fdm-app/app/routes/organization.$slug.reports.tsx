import {
  fdmSchema,
  listDataRequests,
  listFarmGroups,
  listReceivedReports,
} from "@nmi-agro/fdm-core"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { Braces, Download, Eye } from "lucide-react"
import { NavLink, Outlet, useLoaderData } from "react-router"
import type { HelpHandle } from "~/lib/manual/help-targets"
import { FarmTitle } from "~/components/blocks/farm/farm-title"
import { getReceivedReportStatus, getReportTypeLabel } from "~/components/blocks/reports/util"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { useKeyedState } from "~/hooks/use-keyed-state"
import { getSession } from "~/lib/auth.server"
import { clientConfig } from "~/lib/config"
import { handleLoaderError } from "~/lib/error"
import { fdm } from "~/lib/fdm.server"
import { getOrganizationForGroups } from "~/lib/organization-groups.server"
import type { Route } from "./+types/organization.$slug.reports"

export const handle: HelpHandle = { help: "rapporten" }

export const meta: Route.MetaFunction = () => {
  return [
    { title: `Rapporten - Organisatie | ${clientConfig.name}` },
    {
      name: "description",
      content: "Bekijk de rapporten die bedrijven met deze organisatie hebben gedeeld.",
    },
  ]
}

export async function loader({ request, params }: Route.LoaderArgs) {
  try {
    const session = await getSession(request)
    const organization = await getOrganizationForGroups(request, params.slug)

    const [received, groups, requests] = await Promise.all([
      listReceivedReports(fdm, session.principal_id, organization.id),
      listFarmGroups(fdm, session.principal_id, organization.id),
      listDataRequests(fdm, session.principal_id, organization.id),
    ])

    return {
      organization: { name: organization.name, slug: organization.slug },
      reasonOptions: fdmSchema.reportUnsharingReasonOptions,
      reports: received,
      groups: groups.map((group) => ({
        b_id_group: group.b_id_group,
        b_name_group: group.b_name_group,
        b_id_farms: group.b_id_farms,
      })),
      requests: requests.map((request) => ({
        b_id_request: request.b_id_request,
        b_request_title: request.b_request_title,
      })),
    }
  } catch (error) {
    throw handleLoaderError(error)
  }
}

const ALL = "all"
/** The filter value for reports a farm shared on its own, not for a data request. */
const NO_REQUEST = "none"

export default function OrganizationReports() {
  const { organization, reports, groups, requests, reasonOptions } = useLoaderData<typeof loader>()
  // Switching organizations keeps this page mounted, so the filters reset per organization
  const [type, setType] = useKeyedState(organization.slug, () => ALL)
  const [year, setYear] = useKeyedState(organization.slug, () => ALL)
  const [group, setGroup] = useKeyedState(organization.slug, () => ALL)
  const [requestFilter, setRequestFilter] = useKeyedState(organization.slug, () => ALL)

  const requestItems = [
    { value: ALL, label: "Met en zonder uitvraag" },
    { value: NO_REQUEST, label: "Zonder uitvraag gedeeld" },
    ...requests.map((r) => ({ value: r.b_id_request, label: r.b_request_title })),
  ]

  const typeItems = [
    { value: ALL, label: "Alle rapporten" },
    ...[...new Set(reports.map((report) => report.b_report_type))].map((value) => ({
      value,
      label: getReportTypeLabel(value),
    })),
  ]
  const yearItems = [
    { value: ALL, label: "Alle teeltjaren" },
    ...[...new Set(reports.map((report) => report.b_report_year))]
      .sort((a, b) => b - a)
      .map((value) => ({ value: String(value), label: `Teeltjaar ${value}` })),
  ]
  const groupItems = [
    { value: ALL, label: "Alle groepen" },
    ...groups.map((g) => ({ value: g.b_id_group, label: g.b_name_group })),
  ]
  const groupFarms = new Set(groups.find((g) => g.b_id_group === group)?.b_id_farms ?? [])

  const visible = reports.filter(
    (report) =>
      (type === ALL || report.b_report_type === type) &&
      (year === ALL || String(report.b_report_year) === year) &&
      (group === ALL || groupFarms.has(report.b_id_farm)) &&
      (requestFilter === ALL || (report.b_id_request ?? NO_REQUEST) === requestFilter),
  )

  return (
    <div>
      <FarmTitle
        title={`Rapporten van ${organization.name}`}
        description="Rapporten die bedrijven met deze organisatie hebben gedeeld. Een rapport is vastgelegd op de dag dat het bedrijf het maakte: latere wijzigingen op het bedrijf zijn er niet in te zien."
      />
      <div className="px-4 pb-6 md:px-8 md:pb-8">
        {reports.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Nog geen rapporten ontvangen</EmptyTitle>
              <EmptyDescription>
                Een bedrijf deelt een rapport met deze organisatie vanuit zijn eigen pagina
                Rapporten. Wilt u rapporten van meer bedrijven verzamelen? Plaats dan een uitvraag:
                bedrijven die deelnemen, dienen hun rapport in. Het verschijnt dan hier.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                variant="outline"
                nativeButton={false}
                render={<NavLink to={`/organization/${organization.slug}/requests`} />}
              >
                <span>Naar Uitvragen</span>
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="space-y-4 pb-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <FilterSelect
                label="Soort rapport"
                value={type}
                items={typeItems}
                onChange={setType}
              />
              <FilterSelect label="Teeltjaar" value={year} items={yearItems} onChange={setYear} />
              {groups.length > 0 && (
                <FilterSelect label="Groep" value={group} items={groupItems} onChange={setGroup} />
              )}
              {requests.length > 0 && (
                <FilterSelect
                  label="Uitvraag"
                  value={requestFilter}
                  items={requestItems}
                  onChange={setRequestFilter}
                />
              )}
            </div>
            <div className="relative overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Bedrijf</TableHead>
                    <TableHead>Rapport</TableHead>
                    <TableHead>Teeltjaar</TableHead>
                    <TableHead>Vastgelegd op</TableHead>
                    <TableHead>Gedeeld op</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-end">Acties</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center">
                        Geen rapporten met deze filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    visible.map((report) => (
                      <TableRow key={report.b_id_sharing}>
                        {/* The organization reads the report, not the farm: no link to the farm */}
                        <TableCell className="font-medium">
                          {report.b_name_farm ?? "Onbekend bedrijf"}
                        </TableCell>
                        <TableCell>{getReportTypeLabel(report.b_report_type)}</TableCell>
                        <TableCell>{report.b_report_year}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {format(report.b_report_date, "PP", { locale: nl })}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {format(report.b_sharing_date, "PP", { locale: nl })}
                        </TableCell>
                        <TableCell>
                          {report.b_id_report ? (
                            <Badge variant="outline">Gedeeld</Badge>
                          ) : (
                            <span className="text-muted-foreground text-sm">
                              {getReceivedReportStatus(report, reasonOptions)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {report.b_id_report && (
                            <ReportActions
                              b_id_report={report.b_id_report}
                              hasJson={report.b_report_schema_version !== null}
                            />
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>
      {/* for the PDF viewer dialog */}
      <Outlet />
    </div>
  )
}

function FilterSelect({
  label,
  value,
  items,
  onChange,
}: {
  label: string
  value: string
  items: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <Select
      value={value}
      items={items}
      onValueChange={(next) => {
        if (typeof next === "string") onChange(next)
      }}
    >
      <SelectTrigger aria-label={label} className="w-full sm:w-52">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

const iconLinkClass = buttonVariants({
  variant: "ghost",
  size: "icon",
  className: "text-muted-foreground hover:text-foreground h-8 w-8",
})

function ReportActions({ b_id_report, hasJson }: { b_id_report: string; hasJson: boolean }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <Tooltip>
        <TooltipTrigger
          render={
            <NavLink to={`./${b_id_report}`} aria-label="Bekijken" className={iconLinkClass}>
              <Eye className="h-4 w-4" aria-hidden="true" />
            </NavLink>
          }
        />
        <TooltipContent>PDF bekijken</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <a
              href={`/api/report/download/${b_id_report}.pdf`}
              download
              aria-label="PDF downloaden"
              className={iconLinkClass}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
            </a>
          }
        />
        <TooltipContent>PDF downloaden</TooltipContent>
      </Tooltip>
      {/* Reports generated before reports had a JSON rendition only have a PDF */}
      {hasJson && (
        <Tooltip>
          <TooltipTrigger
            render={
              <a
                href={`/api/report/download/${b_id_report}.json`}
                download
                aria-label="JSON downloaden"
                className={iconLinkClass}
              >
                <Braces className="h-4 w-4" aria-hidden="true" />
              </a>
            }
          />
          <TooltipContent>Gegevens als JSON downloaden</TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}
