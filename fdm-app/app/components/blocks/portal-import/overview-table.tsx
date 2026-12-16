import { CirclePlus } from "lucide-react"
import { NavLink } from "react-router"
import { getFertilizerCategoryFromRvoCode } from "~/components/blocks/fertilizer/utils"
import { getCultivationColor } from "~/components/custom/cultivation-colors"
import { FertilizerIcon } from "~/components/custom/fertilizer-icon"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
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
    b_lu_name: string
    b_lu_croprotation: string | null
    /** Whether this is the main cultivation of the year. */
    isMain: boolean
    /** The first year in which the cultivation can be the main cultivation. */
    mainYear: number | null
  }[]
  fertilizers: { p_id: string; p_name_nl: string | null; p_type_rvo: string | null }[]
  measures: number
}

/**
 * The fields of an imported farm in one year: the cultivations, with the main cultivation marked
 * (and labelled "Uit de BRP", with an explanation above the table, when the import added it), the
 * fertilizers applied and the number of measures. A field without a main cultivation links to its
 * cultivation page, which comes back here.
 *
 * @param year - The year shown.
 * @param autoAssigned - The fields that got a BRP-based main cultivation during the import, per year.
 * @param addCultivationPath - The path to add a cultivation to a field in this year.
 */
export function ImportOverviewTable({
  year,
  fields,
  autoAssigned,
  addCultivationPath,
}: {
  year: string
  fields: ImportOverviewField[]
  autoAssigned: Record<string, string[]>
  addCultivationPath: (b_id: string) => string
}) {
  // Added for this year, or for the year it became the main cultivation and runs on since
  const isAutoAssigned = (b_id: string, mainYear: number | null) =>
    (autoAssigned[year]?.includes(b_id) ?? false) ||
    (mainYear !== null && (autoAssigned[String(mainYear)]?.includes(b_id) ?? false))

  const showsBrpLabel = fields.some((field) =>
    field.cultivations.some(
      (cultivation) => cultivation.isMain && isAutoAssigned(field.b_id, cultivation.mainYear),
    ),
  )

  return (
    <div className="space-y-3">
      {showsBrpLabel && (
        <p className="text-muted-foreground text-sm">
          <Badge variant="outline" className="text-muted-foreground mr-1.5 align-middle">
            Uit de BRP
          </Badge>
          <span>
            Dit gewas stond volgens de BRP op het perceel. Klopt het niet, pas het dan aan bij het
            perceel.
          </span>
        </p>
      )}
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
                          {cultivation.isMain &&
                            isAutoAssigned(field.b_id, cultivation.mainYear) && (
                              <Badge variant="outline" className="text-muted-foreground">
                                Uit de BRP
                              </Badge>
                            )}
                        </div>
                      ))}
                      {!hasMain && (
                        <NavLink
                          to={addCultivationPath(field.b_id)}
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                        >
                          <CirclePlus aria-hidden="true" />
                          <span>Hoofdteelt toevoegen</span>
                        </NavLink>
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
    </div>
  )
}
