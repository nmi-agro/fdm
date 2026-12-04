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
  /** Whether the user may share reports of the farm with organizations (farm owners only). */
  canShare: boolean
  /** Report types limited to some organizations: they are submitted to a data request, not shared. */
  limitedTypes: string[]
  deleting(b_id_report: string): boolean
  onDelete(b_id_report: string): void
}

export const reportTableFeatures = tableFeatures({
  rowSortingFeature: rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { datetime: sortFn_datetime, basic: sortFn_basic },
  tableMeta: {} as ReportTableMeta,
})
