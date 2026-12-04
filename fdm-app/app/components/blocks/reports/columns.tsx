import type { Report } from "@nmi-agro/fdm-core"
import type { ColumnDef } from "@tanstack/react-table"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { Braces, Download, FileText, Trash2 } from "lucide-react"
import { Suspense, use } from "react"
import { NavLink, useFetcher } from "react-router"
import { DataTableColumnHeader } from "~/components/blocks/data-table/column-header"
import { OrganizationName } from "~/components/blocks/organization/organization-name"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { Spinner } from "~/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { ShareReportDialog } from "./share-dialog"
import { type ReportTableMeta, reportTableFeatures } from "./table-features"
import { getReportDownloadName, getReportTitle, getReportTypeLabel, type SharedWith } from "./util"

export type ReportStatus = "fresh" | "expired" | "unknown"
export type ReportRowData = Report & {
  status: Promise<ReportStatus>
  /** The organizations the report is shared with now. */
  sharedWith: SharedWith[]
  /** The organizations that hold an earlier report of the same type and year. */
  replaces: SharedWith[]
}

type TableMeta = ReportTableMeta | undefined

const iconButtonClass = "text-muted-foreground hover:text-foreground h-8 w-8"

/** "Downloaden": one menu with the PDF and, when the report has one, the JSON. */
function DownloadMenu({
  b_id_report,
  hasJson,
  title,
  disabled,
}: {
  b_id_report: string
  hasJson: boolean
  title: string
  disabled: boolean
}) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className={iconButtonClass}
                  disabled={disabled}
                  aria-label={`${title} downloaden`}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                </Button>
              }
            />
          }
        />
        <TooltipContent>Downloaden</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          nativeButton={false}
          render={<a href={`/api/report/download/${b_id_report}.pdf`} download />}
        >
          <FileText aria-hidden="true" />
          <span>PDF</span>
        </DropdownMenuItem>
        {hasJson && (
          <DropdownMenuItem
            nativeButton={false}
            render={<a href={`/api/report/download/${b_id_report}.json`} download />}
          >
            <Braces aria-hidden="true" />
            <span>Gegevens als JSON</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export const columns = [
  {
    accessorKey: "b_report_type",
    header({ column }) {
      return <DataTableColumnHeader column={column} title="Rapport" />
    },
    cell({ row }) {
      return <span className="font-medium">{getReportTypeLabel(row.original.b_report_type)}</span>
    },
  },
  {
    accessorKey: "b_report_year",
    header({ column }) {
      return <DataTableColumnHeader column={column} title="Teeltjaar" />
    },
    cell({ row }) {
      return <span>{row.original.b_report_year}</span>
    },
  },
  {
    accessorKey: "b_report_date",
    header({ column }) {
      return <DataTableColumnHeader column={column} title="Gegenereerd op" />
    },
    cell({ row }) {
      return (
        <span className="text-muted-foreground">
          {format(row.original.b_report_date, "PP", { locale: nl })}
        </span>
      )
    },
  },
  {
    id: "status",
    accessorFn() {},
    header: "Status",
    cell({ row, table }) {
      return (
        <Suspense
          fallback={
            <Badge variant="outline" className="text-muted-foreground text-xs">
              Controleren...
            </Badge>
          }
        >
          <StatusDisplay
            reportType={row.original.b_report_type}
            year={row.original.b_report_year}
            status={row.original.status}
            canModify={table.options.meta?.canModify ?? true}
            disabled={
              (table.options.meta as TableMeta)?.deleting(row.original.b_id_report) ?? false
            }
          />
        </Suspense>
      )
    },
  },
  {
    id: "shared_with",
    accessorFn() {},
    header: "Gedeeld met",
    cell({ row, table }) {
      const meta = table.options.meta as TableMeta
      const viaDataRequestOnly = meta?.limitedTypes.includes(row.original.b_report_type) ?? false
      return (
        <SharedWithCell
          report={row.original}
          canShare={meta?.canShare ?? false}
          viaDataRequestOnly={viaDataRequestOnly}
          disabled={meta?.deleting(row.original.b_id_report) ?? false}
        />
      )
    },
  },
  {
    id: "document",
    accessorFn() {},
    header: "Document",
    cell({ row, table }) {
      const meta = table.options.meta as TableMeta
      const downloadName = getReportDownloadName(
        meta?.b_id_farm ?? "",
        meta?.b_name_farm ?? null,
        row.original,
        "pdf",
      )
      const isDeleting = meta?.deleting(row.original.b_id_report)
      const contents = (
        <>
          <FileText className="text-muted-foreground mr-1.5 h-4 w-4 shrink-0" />
          <span>{downloadName}</span>
        </>
      )
      const className = buttonVariants({
        variant: "link",
        className: "h-auto p-0 text-left font-medium",
      })
      return isDeleting ? (
        <span className={className} data-slot="button">
          {contents}
        </span>
      ) : (
        <NavLink to={`./${row.original.b_id_report}`} className={className} data-slot="button">
          {contents}
        </NavLink>
      )
    },
  },
  {
    id: "actions",
    accessorFn() {},
    header: () => <div className="text-end">Acties</div>,
    cell({ row, table }) {
      const meta = table.options.meta as TableMeta
      const isDeleting = meta?.deleting(row.original.b_id_report) ?? false
      const isShared = row.original.sharedWith.length > 0
      const title = getReportTitle(row.original)

      return (
        <div className="flex items-center justify-end gap-1">
          <DownloadMenu
            b_id_report={row.original.b_id_report}
            // Reports generated before reports had a JSON rendition only have a PDF
            hasJson={Boolean(row.original.b_report_schema_version)}
            title={title}
            disabled={isDeleting}
          />

          {meta?.canModify && isShared && (
            // A shared report is withdrawn first; the wrapper keeps the tooltip on a disabled button
            <Tooltip>
              <TooltipTrigger
                render={
                  <div>
                    <Button
                      type="button"
                      disabled
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground h-8 w-8"
                      aria-label={`${title} verwijderen`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                }
              />
              <TooltipContent>
                Gedeeld rapport: trek het eerst in om het te verwijderen
              </TooltipContent>
            </Tooltip>
          )}

          {meta?.canModify && !isShared && (
            <>
              {isDeleting && <Spinner className="text-muted-foreground mr-1 h-4 w-4" />}
              <AlertDialog>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <AlertDialogTrigger
                        render={
                          <Button
                            type="button"
                            disabled={isDeleting}
                            variant="ghost"
                            size="icon"
                            className="text-muted-foreground hover:text-destructive h-8 w-8"
                            aria-label={`${title} verwijderen`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        }
                      />
                    }
                  />
                  <TooltipContent>Verwijderen</TooltipContent>
                </Tooltip>

                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      {`${getReportTypeLabel(row.original.b_report_type)} teeltjaar ${row.original.b_report_year} verwijderen?`}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      {`Het rapport van ${format(row.original.b_report_date, "PP", { locale: nl })} verdwijnt, met de PDF. U kunt later een nieuw rapport genereren voor teeltjaar ${row.original.b_report_year}.`}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={isDeleting}>Annuleren</AlertDialogCancel>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={isDeleting}
                      onClick={() => {
                        meta?.onDelete(row.original.b_id_report)
                      }}
                    >
                      {isDeleting ? (
                        <div className="flex items-center space-x-2">
                          <Spinner />
                          <span>Verwijderen</span>
                        </div>
                      ) : (
                        <span>Verwijderen</span>
                      )}
                    </Button>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </>
          )}
        </div>
      )
    },
  },
] as const satisfies ColumnDef<typeof reportTableFeatures, ReportRowData>[]

function StatusDisplay({
  reportType,
  year,
  status,
  canModify,
  disabled,
}: {
  reportType: string
  year: number
  status: Promise<ReportStatus>
  canModify: boolean
  disabled: boolean
}) {
  const reestablishFetcher = useFetcher()
  const isSubmitting = reestablishFetcher.state !== "idle"

  const statusCode = use(status)

  if (statusCode === "fresh") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-400"
      >
        Actueel
      </Badge>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <Badge
        variant="outline"
        className={
          statusCode === "expired"
            ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-400"
            : ""
        }
      >
        {statusCode === "expired" ? "Verouderd" : "Onbekend"}
      </Badge>
      {canModify && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                disabled={disabled || isSubmitting}
                size="sm"
                variant="outline"
                onClick={() => {
                  void reestablishFetcher.submit(
                    new URLSearchParams([
                      ["intent", "establish_report"],
                      ["b_report_type", reportType],
                      ["year", String(year)],
                    ]),
                    { method: "POST" },
                  )
                }}
              >
                <span>Actualiseren</span>
                {isSubmitting && <Spinner className="ml-1.5 h-3.5 w-3.5" />}
              </Button>
            }
          />
          <TooltipContent>{`Dit rapport opnieuw genereren voor teeltjaar ${year}`}</TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}

/**
 * The organizations a report is shared with. For the farm owner the cell opens the share dialog,
 * and offers "Opnieuw delen" when an earlier report of the same type and year is shared: this
 * report then takes its place at those organizations, after the owner confirms.
 */
function SharedWithCell({
  report,
  canShare,
  viaDataRequestOnly,
  disabled,
}: {
  report: ReportRowData
  canShare: boolean
  /** The report type is submitted to a data request, not shared on its own. */
  viaDataRequestOnly: boolean
  disabled: boolean
}) {
  if (!canShare) {
    return report.sharedWith.length === 0 ? (
      <span className="text-muted-foreground">—</span>
    ) : (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {report.sharedWith.map((organization) => (
          <OrganizationName
            key={organization.b_id_organization}
            name={organization.organization_name}
            isVerified={organization.organization_is_verified}
          />
        ))}
      </span>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ShareReportDialog
        report={report}
        disabled={disabled}
        viaDataRequestOnly={viaDataRequestOnly}
      />
      {!viaDataRequestOnly && report.replaces.length > 0 && (
        <ReplaceSharedReport
          b_id_report={report.b_id_report}
          replaces={report.replaces}
          disabled={disabled}
        />
      )}
    </div>
  )
}

/** "Opnieuw delen", confirmed with the organizations that get this report instead of the earlier one. */
function ReplaceSharedReport({
  b_id_report,
  replaces,
  disabled,
}: {
  b_id_report: string
  replaces: SharedWith[]
  disabled: boolean
}) {
  const fetcher = useFetcher()
  const isSubmitting = fetcher.state !== "idle"
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button type="button" size="sm" variant="outline" disabled={disabled || isSubmitting}>
            <span>Opnieuw delen</span>
            {isSubmitting && <Spinner className="ml-1.5 h-3.5 w-3.5" />}
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Dit rapport opnieuw delen?</AlertDialogTitle>
          <AlertDialogDescription>
            Deze organisaties krijgen dit rapport in plaats van het eerdere rapport van hetzelfde
            teeltjaar. Ze zien dan de gegevens zoals ze nu zijn.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="divide-y rounded-md border text-sm">
          {replaces.map((organization) => (
            <li key={organization.b_id_organization} className="px-3 py-2">
              <OrganizationName
                name={organization.organization_name}
                isVerified={organization.organization_is_verified}
              />
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuleren</AlertDialogCancel>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="replace_shared_report" />
            <input type="hidden" name="b_id_report" value={b_id_report} />
            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Spinner />}
              <span>Opnieuw delen</span>
            </Button>
          </fetcher.Form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
