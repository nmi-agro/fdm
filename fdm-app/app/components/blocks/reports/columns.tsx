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
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover"
import { Spinner } from "~/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { type ReportTableMeta, reportTableFeatures } from "./table-features"
import { getReportTitle, getReportTypeLabel, type SharedWith } from "./util"

export type ReportStatus = "fresh" | "expired" | "unknown"
export type ReportRowData = Report & {
  status: Promise<ReportStatus>
  /** The organizations the report is submitted to now, through their data requests. */
  sharedWith: SharedWith[]
  /**
   * The data request a report of only the matching fields was made for; its title is `null` when
   * the farm can no longer see the request, and `canSubmit` says whether the farm can still submit
   * a new version to it. `null` for a report of the whole farm.
   */
  forRequest: { b_id_request: string; b_request_title: string | null; canSubmit: boolean } | null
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
    cell({ row, table }) {
      const report = row.original
      const { forRequest } = report
      const meta = table.options.meta as TableMeta
      const label = getReportTypeLabel(report.b_report_type)
      return (
        <div className="@4xl:max-w-64">
          {meta?.deleting(report.b_id_report) ? (
            <span className="block font-medium">{label}</span>
          ) : (
            <NavLink
              to={`./${report.b_id_report}`}
              aria-label={`${getReportTitle(report)} bekijken`}
              className="decoration-muted-foreground/50 hover:decoration-foreground focus-visible:ring-ring/50 inline-block rounded-sm py-0.5 font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px]"
            >
              {label}
            </NavLink>
          )}
          {forRequest && (
            <span className="text-muted-foreground block text-xs wrap-break-word">
              {forRequest.b_request_title
                ? `Alleen passende percelen, voor de uitvraag "${forRequest.b_request_title}"`
                : "Alleen passende percelen, voor een uitvraag"}
            </span>
          )}
          {/* A narrow table has only this column and the actions: the other columns are shown here */}
          <div className="space-y-1.5 @4xl:hidden">
            <span className="text-muted-foreground block text-xs">
              Teeltjaar {report.b_report_year}, gegenereerd op{" "}
              {format(report.b_report_date, "PP", { locale: nl })}
            </span>
            {report.sharedWith.length > 0 && (
              <div className="text-xs">
                <span className="text-muted-foreground">Ingediend bij</span>
                <SubmittedToCell b_id_farm={meta?.b_id_farm ?? ""} sharedWith={report.sharedWith} />
              </div>
            )}
            <StatusCell report={report} meta={meta} />
          </div>
        </div>
      )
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
      return <StatusCell report={row.original} meta={table.options.meta as TableMeta} />
    },
  },
  {
    id: "shared_with",
    accessorFn() {},
    header: "Ingediend bij",
    cell({ row, table }) {
      const meta = table.options.meta as TableMeta
      return (
        <SubmittedToCell b_id_farm={meta?.b_id_farm ?? ""} sharedWith={row.original.sharedWith} />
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
            // A submitted report is withdrawn first; the disabled button keeps its focus and hover,
            // so everyone can read the reason
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    disabled
                    focusableWhenDisabled
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-muted-foreground h-8 w-8 cursor-not-allowed opacity-50 hover:bg-transparent"
                    aria-label={`${title} verwijderen`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                }
              />
              <TooltipContent>
                Ingediend rapport: trek het eerst in bij de uitvraag om het te verwijderen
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

/** The status of a report, with "Actualiseren" when it is no longer up to date. */
function StatusCell({ report, meta }: { report: ReportRowData; meta: TableMeta }) {
  return (
    <Suspense
      fallback={
        <Badge variant="outline" className="text-muted-foreground text-xs">
          Controleren...
        </Badge>
      }
    >
      <StatusDisplay
        reportType={report.b_report_type}
        year={report.b_report_year}
        requestPath={
          report.forRequest?.canSubmit
            ? `/farm/${meta?.b_id_farm ?? ""}/requests/${report.forRequest.b_id_request}`
            : null
        }
        isForRequest={report.forRequest !== null}
        status={report.status}
        canModify={meta?.canModify ?? true}
        disabled={meta?.deleting(report.b_id_report) ?? false}
      />
    </Suspense>
  )
}

function StatusDisplay({
  reportType,
  year,
  requestPath,
  isForRequest,
  status,
  canModify,
  disabled,
}: {
  reportType: string
  year: number
  /** The page of the data request a report of only the matching fields was made for. */
  requestPath: string | null
  /** The report was made for a data request, so a new version is made there, not here. */
  isForRequest: boolean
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
      {/* A popover, not a tooltip: it also opens on a tap and with the keyboard */}
      <Popover>
        <PopoverTrigger
          openOnHover
          aria-label={statusCode === "expired" ? "Verouderd: waarom?" : "Onbekend: waarom?"}
          render={
            <button
              type="button"
              className="focus-visible:ring-ring/50 cursor-help rounded-md outline-none focus-visible:ring-[3px]"
            />
          }
        >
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
        </PopoverTrigger>
        <PopoverContent side="top" className="w-64 p-3 text-xs">
          {statusCode === "expired"
            ? "De gegevens van het bedrijf zijn gewijzigd sinds dit rapport is gemaakt"
            : "Het is niet na te gaan of de gegevens sinds dit rapport zijn gewijzigd"}
        </PopoverContent>
      </Popover>
      {canModify && isForRequest && requestPath && (
        // Generating here would make a report of the whole farm; the request page makes one of
        // its matching fields
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                size="sm"
                variant="outline"
                disabled={disabled}
                nativeButton={false}
                render={<NavLink to={requestPath} />}
              >
                <span>Actualiseren</span>
              </Button>
            }
          />
          <TooltipContent>Een nieuwe versie maakt u bij de uitvraag</TooltipContent>
        </Tooltip>
      )}
      {canModify && !isForRequest && (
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
 * The organizations a report is submitted to ("Ingediend bij"), each a link to its data request,
 * where the owner withdraws or submits again. A sharing without a request (made before data
 * requests existed) shows only the name: deleting a request ends its current sharings.
 */
function SubmittedToCell({
  b_id_farm,
  sharedWith,
}: {
  b_id_farm: string
  sharedWith: SharedWith[]
}) {
  if (sharedWith.length === 0) return <span className="text-muted-foreground">—</span>
  // One organization per line, so long names or several organizations do not widen the table
  return (
    <ul className="space-y-1">
      {sharedWith.map((organization) => {
        const name = (
          <OrganizationName
            name={organization.organization_name}
            isVerified={organization.organization_is_verified}
            className="max-w-48"
          />
        )
        return (
          <li key={organization.b_id_organization} title={organization.organization_name}>
            {organization.b_id_request ? (
              <NavLink
                to={`/farm/${b_id_farm}/requests/${organization.b_id_request}`}
                className="decoration-muted-foreground/50 hover:decoration-foreground focus-visible:ring-ring/50 inline-flex max-w-full rounded-sm underline underline-offset-4 outline-none focus-visible:ring-[3px]"
              >
                {name}
                <span className="sr-only">, uitvraag openen</span>
              </NavLink>
            ) : (
              name
            )}
          </li>
        )
      })}
    </ul>
  )
}
