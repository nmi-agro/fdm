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
 * A narrow table (a phone, or a tablet next to the sidebar) keeps only the report and the actions,
 * so nothing falls outside the view; the report column then shows the values of the other columns.
 */
function narrowHidden(columnId: string): string | undefined {
  return columnId === "b_report_type" || columnId === "actions"
    ? undefined
    : "hidden @4xl:table-cell"
}

export function DataTable<TData extends ReportRowData>({
  data,
  columns,
  b_id_farm,
  canModify,
}: {
  data: TData[]
  columns: ColumnDef<typeof reportTableFeatures, TData>[]
  b_id_farm: string
  canModify: boolean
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
      onDelete: handleDelete,
      deleting: isDeleting,
      canModify: canModify,
    },
  })

  return (
    <div className="@container space-y-4">
      {canModify && (
        // One row only from lg up: below that the text and the form compete for the width
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-muted-foreground text-sm">
            Overzicht van gegenereerde rapporten per teeltjaar.
          </p>
          <NewReportForm />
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
