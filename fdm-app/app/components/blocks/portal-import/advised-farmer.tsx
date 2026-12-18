import { AdvisedFarmer } from "@nmi-agro/fdm-portal-import"
import {
  createColumnHelper,
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import { cn } from "cn"
import { useFetcher } from "react-router"
import { Button } from "~/components/ui/button"
import { Card, CardContent, CardDescription, CardTitle } from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import { Label } from "~/components/ui/label"
import { Spinner } from "~/components/ui/spinner"

interface AdvisedFarmerCardProps extends AdvisedFarmer {
  selected: boolean
  onSelectionChange: (selected: boolean) => void
}

const STATUS: Record<string, string> = {
  invited: "al uitgenodigd",
  not_invited: "te uitnodigen",
  imported: "al geïmporteerd",
}

export function AdvisedFarmerCard({
  b_name_farm,
  name,
  status,
  lookup_reference,
  selected,
  onSelectionChange,
}: AdvisedFarmerCardProps) {
  const inviteFetcher = useFetcher()
  const inviteSubmitting = inviteFetcher.state !== "idle"
  const inviteErrorMessage =
    inviteFetcher.data?.result === "error" ? (inviteFetcher.data.error as string) : null

  const selectionHint = selected ? "Klik om te deselecteren" : "Klik om te selecteren"

  return (
    <Card className="flex flex-row p-4">
      <CardContent className="flex flex-row items-center gap-4">
        <Label>
          <span className="sr-only">{selectionHint}</span>
          <Checkbox checked={selected} onCheckedChange={onSelectionChange} />
        </Label>
        <div className="grow space-y-2">
          <CardTitle>{name ?? "Onbekende Boer"}</CardTitle>
          <CardDescription>
            Bedrijf: {b_name_farm ?? "Onbekend"}, {STATUS[status] ?? STATUS["not_invited"]}
          </CardDescription>
        </div>
        <inviteFetcher.Form method="POST">
          <input type="hidden" name="lookup_reference" value={lookup_reference ?? ""} />
          <Button
            type="submit"
            name="intent"
            value={"invite_single"}
            disabled={typeof lookup_reference !== "string" || inviteSubmitting}
            className={cn(typeof lookup_reference !== "string" && "hidden")}
          >
            {inviteSubmitting ? (
              <>
                <Spinner />
                <span key="submitting">Uitnodigen...</span>
              </>
            ) : (
              <span key="idle">Uitnodigen</span>
            )}
          </Button>
        </inviteFetcher.Form>
      </CardContent>
      {<div className={cn(inviteErrorMessage ? "mt-2 block" : "hidden")}>{inviteErrorMessage}</div>}
    </Card>
  )
}

export const advisedFarmerTableFeatures = tableFeatures({
  rowSelectionFeature: rowSelectionFeature,
})

const columnHelper = createColumnHelper<typeof advisedFarmerTableFeatures, AdvisedFarmer>()

export const AdvisedFarmerTableColumns = columnHelper.columns([
  columnHelper.display({
    id: "select",
  }),
  columnHelper.accessor("name", {}),
  columnHelper.accessor("b_name_farm", {}),
  columnHelper.accessor("status", {}),
])

interface AdvisedFarmerTableProps {
  farmers: AdvisedFarmer[]
}

export function AdvisedFarmerList({ farmers }: AdvisedFarmerTableProps) {
  const table = useTable({
    features: advisedFarmerTableFeatures,
    columns: AdvisedFarmerTableColumns,
    data: farmers,
  })

  const visibleRows = table.getRowModel().rows
  return (
    <div>
      <div className="grid max-w-5xl grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
        {visibleRows.map((row) => (
          <AdvisedFarmerCard
            key={row.id}
            selected={row.getIsSelected()}
            onSelectionChange={row.getToggleSelectedHandler()}
            {...row.original}
          />
        ))}
      </div>
    </div>
  )
}
