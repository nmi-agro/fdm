import type { ReactNode } from "react"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { Plus } from "lucide-react"
import { Link } from "react-router"

/**
 * "Gegevens": what has been recorded for the farm in the year: fields, soil analyses, fertilizer
 * applications and harvests. Each item links to its overview and, for users who may change the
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

  return (
    <section aria-labelledby="data-strip-title" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="data-strip-title" className="text-lg font-semibold tracking-tight">
          Gegevens
        </h2>
        {canWrite && addFields}
      </div>
      {/* A 1px gap on the border colour draws the lines between the items in every layout */}
      <dl className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border lg:grid-cols-4">
        <DataItem
          label="Percelen"
          value={fields.count}
          detail={`${fields.withMainCultivation} met hoofdteelt in ${calendar}`}
          href={`${yearPath}/field`}
          linkLabel="Naar percelen"
        />
        <DataItem
          label="Bodemanalyses"
          value={soil.fieldsMeasured}
          unit={`van ${fields.count} percelen`}
          detail={
            soil.fieldsWithoutAnalysis + soil.fieldsWithOldAnalysis > 0
              ? `${soil.fieldsWithoutAnalysis + soil.fieldsWithOldAnalysis} geschat of verouderd`
              : "Alle percelen gemeten"
          }
          href={`${yearPath}/field`}
          linkLabel="Naar percelen"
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
              ? `Op ${fertilizer.fieldsWithApplication} percelen, laatste ${lastApplication}`
              : `Nog geen bemesting in ${calendar}`
          }
          href={`${yearPath}/rotation`}
          linkLabel="Naar bouwplan"
          add={canWrite ? { href: `${yearPath}/field/fertilizer`, label: "Toevoegen" } : null}
        />
        <DataItem
          label="Oogst"
          value={harvest.harvestCount}
          unit={harvest.harvestCount === 1 ? "oogst" : "oogsten"}
          detail={
            harvest.unharvestedCount > 0
              ? `${harvest.unharvestedCount} ${harvest.unharvestedCount === 1 ? "gewas" : "gewassen"} nog zonder oogst`
              : "Alle gewassen geoogst"
          }
          href={`${yearPath}/rotation`}
          linkLabel="Naar bouwplan"
        />
      </dl>
    </section>
  )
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
      <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
      <dd className="flex flex-1 flex-col gap-1">
        <p>
          <span className="text-2xl font-semibold tabular-nums">
            {value.toLocaleString("nl-NL")}
          </span>
          {unit && <span className="text-muted-foreground ml-1.5 text-sm">{unit}</span>}
        </p>
        <p className="text-muted-foreground text-xs">{detail}</p>
        <p className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-2 text-sm">
          <Link
            to={href}
            prefetch="intent"
            className="font-medium underline-offset-4 hover:underline"
          >
            {linkLabel}
          </Link>
          {add && (
            <Link
              to={add.href}
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{add.label}</span>
            </Link>
          )}
        </p>
      </dd>
    </div>
  )
}
