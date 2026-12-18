import { columnVisibilityFeature, rowSelectionFeature, tableFeatures } from "@tanstack/react-table"

/** Features of the table of farmers whom the user advised in NMI Portal. */
export const advisedFarmersTableFeatures = tableFeatures({
  columnVisibilityFeature: columnVisibilityFeature,
  rowSelectionFeature: rowSelectionFeature,
})
