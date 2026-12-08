import {
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  sortFn_datetime,
  tableFeatures,
} from "@tanstack/react-table"

export interface ReportTableMeta {
  b_id_farm: string
  b_name_farm: string
  canModify: boolean
  deleting(b_id_report: string): boolean
  onDelete(b_id_report: string): void
}

export const reportTableFeatures = tableFeatures({
  rowSortingFeature: rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { datetime: sortFn_datetime, basic: sortFn_basic },
  tableMeta: {} as ReportTableMeta,
})
