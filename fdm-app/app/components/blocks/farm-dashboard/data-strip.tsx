import type { ReactNode } from "react"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { Plus } from "lucide-react"
import { Link } from "react-router"
import { InlineLink } from "./inline-link"

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * "Gegevens": what has been recorded for the farm in the year: production fields, soil analyses,
 * fertilizer applications and harvests. Buffer strips, nature and landscape elements are left
 * out, as in the calculations. Each item links to its overview and, for users who may change the
 * farm, to the place to add more.
 */
export function FarmDataStrip({
  b_id_farm,
  calendar,
  canWrite,
  fields,
  soil,
  fertilizer,
  harvest,
  addFields,
}: {
  b_id_farm: string
  calendar: string
  canWrite: boolean
  /** The production fields. */
  fields: { count: number; withMainCultivation: number }
  soil: { fieldsMeasured: number; fieldsWithoutAnalysis: number; fieldsWithOldAnalysis: number }
  fertilizer: {
    applicationCount: number
    fieldsWithApplication: number
    lastApplicationDate: Date | string | null
  }
  harvest: { harvestCount: number; unharvestedCount: number }
  /** The "Percelen toevoegen" menu. */
  addFields: ReactNode
}) {
  const yearPath = `/farm/${b_id_farm}/${calendar}`
  const lastApplication = fertilizer.lastApplicationDate
    ? format(new Date(fertilizer.lastApplicationDate), "d MMM", { locale: nl })
    : null
  const estimated = soil.fieldsWithoutAnalysis + soil.fieldsWithOldAnalysis

  return (
    <section aria-labelledby="data-strip-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="data-strip-title" className="text-lg font-semibold tracking-tight">
          Gegevens
        </h2>
        {canWrite && addFields}
      </div>
      {/* A 1px gap on the border colour draws the lines between the items in every layout */}
      <dl className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border lg:grid-cols-4">
        <DataItem
          label="Productiepercelen"
          value={fields.count}
          detail={`${fields.withMainCultivation} met hoofdteelt in ${calendar}`}
          href={`${yearPath}/field`}
          linkLabel="Bekijk percelen"
        />
        <DataItem
          label="Bodemanalyses"
          value={soil.fieldsMeasured}
          unit={`van ${fields.count} gemeten`}
          detail={
            estimated > 0
              ? `${count(estimated, "perceel", "percelen")} geschat of verouderd`
              : "Alle percelen gemeten"
          }
          href={`${yearPath}/field`}
          linkLabel="Bekijk percelen"
          add={
            canWrite ? { href: `/farm/${b_id_farm}/soil-analysis/bulk`, label: "Uploaden" } : null
          }
        />
        <DataItem
          label="Bemesting"
          value={fertilizer.applicationCount}
          unit={fertilizer.applicationCount === 1 ? "bemesting" : "bemestingen"}
          detail={
            lastApplication
              ? `Op ${count(fertilizer.fieldsWithApplication, "perceel", "percelen")}, laatste ${lastApplication}`
              : `Nog geen bemesting in ${calendar}`
          }
          href={`${yearPath}/rotation`}
          linkLabel="Bekijk bouwplan"
          add={canWrite ? { href: `${yearPath}/field/fertilizer`, label: "Toevoegen" } : null}
        />
        <DataItem
          label="Oogst"
          value={harvest.harvestCount}
          unit={harvest.harvestCount === 1 ? "oogst" : "oogsten"}
          detail={harvestDetail(harvest, calendar)}
          href={`${yearPath}/rotation`}
          linkLabel="Bekijk bouwplan"
        />
      </dl>
    </section>
  )
}

/**
 * The line under the harvests. Only crops harvested once count as "zonder oogst": grassland can
 * be grazed only, so without a harvest it is not missing one.
 */
function harvestDetail(
  harvest: { harvestCount: number; unharvestedCount: number },
  calendar: string,
): string {
  if (harvest.unharvestedCount > 0) {
    return `${count(harvest.unharvestedCount, "gewas", "gewassen")} met één oogst nog niet geoogst`
  }
  if (harvest.harvestCount === 0) return `Nog geen oogst vastgelegd in ${calendar}`
  return "Geen gewas wacht nog op een oogst"
}

function DataItem({
  label,
  value,
  unit,
  detail,
  href,
  linkLabel,
  add = null,
}: {
  label: string
  value: number
  unit?: string
  detail: string
  href: string
  linkLabel: string
  add?: { href: string; label: string } | null
}) {
  return (
    <div className="bg-background flex flex-col gap-1 p-4">
      {/* The add action sits beside the label, so the view links line up at the bottom */}
      <dt className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-3 text-xs">
        <span className="font-medium">{label}</span>
        {add && (
          <Link
            to={add.href}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex min-h-6 items-center gap-1 rounded-sm text-xs underline-offset-4 outline-none hover:underline focus-visible:ring-[3px]"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>{add.label}</span>
          </Link>
        )}
      </dt>
      <dd className="flex flex-1 flex-col gap-1">
        <p>
          {/* Nothing recorded yet is muted, so the figures that carry data stand out */}
          <span
            className={cn(
              "text-2xl font-semibold tabular-nums",
              value === 0 && "text-muted-foreground",
            )}
          >
            {value.toLocaleString("nl-NL")}
          </span>
          {unit && <span className="text-muted-foreground ml-1.5 text-sm">{unit}</span>}
        </p>
        <p className="text-muted-foreground text-xs">{detail}</p>
        <InlineLink to={href} prefetch="intent" className="mt-auto self-start pt-2">
          {linkLabel}
        </InlineLink>
      </dd>
    </div>
  )
}
