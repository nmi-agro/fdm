import { CirclePlus } from "lucide-react"
import type { FreePeriod } from "~/lib/cultivation-years"
import { getFertilizerCategoryFromRvoCode } from "~/components/blocks/fertilizer/utils"
import { getCultivationColor } from "~/components/custom/cultivation-colors"
import { FertilizerIcon } from "~/components/custom/fertilizer-icon"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"

/** A field of the imported farm in one year, as the overview shows it. */
export interface ImportOverviewField {
  b_id: string
  b_name: string
  b_area: number
  cultivations: {
    b_lu: string
    b_lu_catalogue: string
    b_lu_name: string
    b_lu_croprotation: string | null
    /** Whether this is the main cultivation of the year. */
    isMain: boolean
  }[]
  fertilizers: { p_id: string; p_name_nl: string | null; p_type_rvo: string | null }[]
  measures: number
  /** The room for a main cultivation, between the crops around it; `null` when there is one. */
  freePeriod: FreePeriod | null
}

/**
 * The fields of an imported farm in one year: the cultivations, with the main cultivation marked, the
 * fertilizers applied and the number of measures. A field without a main cultivation has a button to
 * add it.
 *
 * @param year - The year shown.
 * @param onAddCultivation - Called with the field to add a main cultivation to.
 */
export function ImportOverviewTable({
  year,
  fields,
  onAddCultivation,
}: {
  year: string
  fields: ImportOverviewField[]
  onAddCultivation: (field: ImportOverviewField) => void
}) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableCaption className="sr-only">Percelen in {year}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Perceel</TableHead>
            <TableHead>Gewassen</TableHead>
            <TableHead>Bemesting met</TableHead>
            <TableHead className="text-right">Maatregelen</TableHead>
            <TableHead className="text-right">Oppervlakte</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {fields.map((field) => {
            const hasMain = field.cultivations.some((cultivation) => cultivation.isMain)
            return (
              <TableRow key={field.b_id} className="align-top">
                <TableCell className="font-medium whitespace-normal">{field.b_name}</TableCell>
                <TableCell>
                  <div className="flex flex-col items-start gap-1.5">
                    {field.cultivations.map((cultivation) => (
                      <div key={cultivation.b_lu} className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          style={{
                            backgroundColor: getCultivationColor(
                              cultivation.b_lu_croprotation ?? undefined,
                            ),
                          }}
                          className="text-white"
                        >
                          {cultivation.b_lu_name}
                        </Badge>
                        {/* With more than one crop, say which one counts as the main cultivation */}
                        {cultivation.isMain && field.cultivations.length > 1 && (
                          <span className="text-muted-foreground text-xs">Hoofdteelt</span>
                        )}
                      </div>
                    ))}
                    {!hasMain && (
                      <Button variant="outline" size="sm" onClick={() => onAddCultivation(field)}>
                        <CirclePlus aria-hidden="true" />
                        <span>Hoofdteelt toevoegen</span>
                      </Button>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  {field.fertilizers.length > 0 ? (
                    <div className="flex flex-col items-start gap-1.5">
                      {field.fertilizers.map((fertilizer) => (
                        <Badge
                          key={fertilizer.p_id}
                          variant="outline"
                          className="text-muted-foreground gap-1"
                        >
                          <FertilizerIcon
                            p_type={getFertilizerCategoryFromRvoCode(fertilizer.p_type_rvo)}
                          />
                          <span>{fertilizer.p_name_nl}</span>
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">Geen</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {field.measures > 0 ? (
                    field.measures.toLocaleString("nl-NL")
                  ) : (
                    <span className="text-muted-foreground">Geen</span>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground text-right tabular-nums">
                  {field.b_area < 0.1
                    ? "< 0,1 ha"
                    : `${field.b_area.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ha`}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
