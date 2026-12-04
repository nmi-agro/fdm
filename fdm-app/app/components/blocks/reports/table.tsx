import { ColumnDef, FlexRender, useTable } from "@tanstack/react-table"
import { useCallback, useState } from "react"
import { useFetcher } from "react-router"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import type { ReportRowData } from "./columns"
import { NewReportForm } from "./new-form"
import { reportTableFeatures } from "./table-features"

/**
 * Columns left out on narrow screens, so the table fits a phone or a narrow window: the date
 * (also in the document name) and the document link (the report can still be downloaded).
 */
function narrowHidden(columnId: string): string | undefined {
  if (columnId === "b_report_date") return "hidden md:table-cell"
  if (columnId === "document") return "hidden lg:table-cell"
  return undefined
}

export function DataTable<TData extends ReportRowData>({
  data,
  columns,
  b_id_farm,
  b_name_farm,
  canModify,
  canShare,
  limitedTypes,
  reportTypeOptions,
}: {
  data: TData[]
  columns: ColumnDef<typeof reportTableFeatures, TData>[]
  b_id_farm: string
  b_name_farm: string | null
  canModify: boolean
  canShare: boolean
  limitedTypes: string[]
  /** The report types the farm may generate. */
  reportTypeOptions: { value: string; label: string }[]
}) {
  const deleteFetcher = useFetcher()
  const [deletedReports, setDeletedReports] = useState(new Set<string>())

  const handleDelete = useCallback(
    async (b_id_report: string) => {
      setDeletedReports((current) => new Set(current).add(b_id_report))
      try {
        await deleteFetcher.submit(
          new URLSearchParams([
            ["intent", "delete_report"],
            ["b_id_report", b_id_report],
          ]),
          { method: "POST" },
        )
      } finally {
        setDeletedReports((current) => {
          const result = new Set(current)
          result.delete(b_id_report)
          return result
        })
      }
    },
    [deleteFetcher],
  )

  const isDeleting = useCallback(
    (b_id_report: string) => deletedReports.has(b_id_report),
    [deletedReports],
  )

  const table = useTable({
    data: data,
    columns: columns,
    features: reportTableFeatures,
    meta: {
      b_id_farm: b_id_farm,
      b_name_farm: b_name_farm ?? "onbekend bedrijf",
      onDelete: handleDelete,
      deleting: isDeleting,
      canModify: canModify,
      canShare: canShare,
      limitedTypes: limitedTypes,
    },
  })

  return (
    <div className="space-y-4">
      {canModify && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-sm">
            Overzicht van gegenereerde rapporten per teeltjaar.
          </p>
          <div className="flex items-center gap-2">
            <NewReportForm reportTypeOptions={reportTypeOptions} />
          </div>
        </div>
      )}
      <div className="relative overflow-x-auto rounded-md border">
        <Table>
          <TableHeader className="bg-background sticky top-0 z-5">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead key={header.id} className={narrowHidden(header.column.id)}>
                      <FlexRender header={header} />
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id} className={narrowHidden(cell.column.id)}>
                      <FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  Geen resultaten.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
