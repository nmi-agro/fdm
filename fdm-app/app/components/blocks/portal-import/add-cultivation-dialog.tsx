import { useMemo } from "react"
import type { CultivationOption } from "~/components/blocks/cultivation/types"
import type { ImportOverviewField } from "~/components/blocks/portal-import/overview-table"
import { CultivationAddDialogForm } from "~/components/blocks/cultivation/form-add"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { fitInFreePeriod } from "~/lib/cultivation-years"

/**
 * Adds the main cultivation of a field in one year without leaving the import. Choosing a crop fills
 * in its default dates for that year, between the crops before and after it.
 *
 * @param field - The field without a main cultivation.
 * @param year - The year of the main cultivation.
 * @param options - The crops of that year, with their default dates.
 * @param action - The path that saves the cultivation.
 */
export function AddMainCultivationDialog({
  field,
  year,
  options,
  lastCultivationAvailabilityYear,
  action,
  open,
  onOpenChange,
}: {
  field: ImportOverviewField
  year: string
  options: CultivationOption[]
  lastCultivationAvailabilityYear: number
  action: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { freePeriod } = field
  const fittedOptions = useMemo(
    () =>
      options.map((option) => ({
        ...option,
        defaultDates:
          option.defaultDates && freePeriod
            ? fitInFreePeriod(option.defaultDates, freePeriod)
            : option.defaultDates,
      })),
    [options, freePeriod],
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hoofdteelt toevoegen</DialogTitle>
          <DialogDescription>
            {`${field.b_name}, ${year}. De hoofdteelt is het gewas dat tussen 15 mei en 15 juli het langst op het perceel stond.`}
          </DialogDescription>
        </DialogHeader>
        <CultivationAddDialogForm
          options={fittedOptions}
          lastCultivationAvailabilityYear={lastCultivationAvailabilityYear}
          action={action}
          onSuccess={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
