import type { ReactNode } from "react"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { FileUp, Plus } from "lucide-react"
import { Link, NavLink } from "react-router"
import { buttonVariants } from "~/components/ui/button"
import { getAddFieldOptions } from "./add-fields-menu"
import { InlineLink } from "./inline-link"

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const formatArea = (ha: number) =>
  `${ha.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ha`

type ExclusionCounts = { landscape_element: number; nature: number; bufferstrip: number }

/** The kinds of fields the calculations leave out, in the order the field card lists them. */
const EXCLUDED_KINDS = [
  { key: "bufferstrip", one: "bufferstrook", many: "bufferstroken" },
  { key: "nature", one: "natuurperceel", many: "natuurpercelen" },
  { key: "landscape_element", one: "landschapselement", many: "landschapselementen" },
] as const

/**
 * "Gegevens": what has been recorded for the farm in the year: production fields, soil analyses,
 * fertilizer applications and harvests. Buffer strips, nature and landscape elements are left
 * out, as in the calculations; the field card lists them with their area. Each item links to its
 * overview. Users who may change the farm get the ways to add fields and to upload soil analyses
 * as buttons under the items.
 */
export function FarmDataStrip({
  b_id_farm,
  calendar,
  canWrite,
  isRvoConfigured,
  fields,
  excluded,
  excludedArea,
  soil,
  fertilizer,
  harvest,
}: {
  b_id_farm: string
  calendar: string
  canWrite: boolean
  isRvoConfigured: boolean
  /** The production fields. */
  fields: { count: number; area: number; withMainCultivation: number }
  /** Fields left out of the calculations, per kind, and their area in ha. */
  excluded: ExclusionCounts
  excludedArea: ExclusionCounts
  soil: { fieldsMeasured: number; fieldsWithoutAnalysis: number; fieldsWithOldAnalysis: number }
  fertilizer: {
    applicationCount: number
    fieldsWithApplication: number
    lastApplicationDate: Date | string | null
  }
  harvest: { harvestCount: number; unharvestedCount: number }
}) {
  const yearPath = `/farm/${b_id_farm}/${calendar}`
  const lastApplication = fertilizer.lastApplicationDate
    ? format(new Date(fertilizer.lastApplicationDate), "d MMM", { locale: nl })
    : null
  const estimated = soil.fieldsWithoutAnalysis + soil.fieldsWithOldAnalysis
  const withoutMain = fields.count - fields.withMainCultivation

  return (
    <section aria-labelledby="data-strip-title" className="space-y-3">
      <h2 id="data-strip-title" className="text-lg font-semibold tracking-tight">
        Gegevens
      </h2>
      {/* A 1px gap on the border colour draws the lines between the items in every layout */}
      {/* Columns follow the width beside the sidebar; the list of excluded fields needs room */}
      <dl className="bg-border grid gap-px overflow-hidden rounded-xl border @xl:grid-cols-2 @5xl:grid-cols-4">
        <DataItem
          label="Productiepercelen"
          value={fields.count}
          unit={formatArea(fields.area)}
          detail={
            <>
              {/* Only a gap is worth a line: fields with a main cultivation are the normal case */}
              {withoutMain > 0 && (
                <span className="block font-medium text-amber-800">
                  {`${count(withoutMain, "perceel", "percelen")} zonder hoofdteelt in ${calendar}`}
                </span>
              )}
              <ExcludedFields excluded={excluded} excludedArea={excludedArea} />
            </>
          }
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
      {canWrite && (
        <QuickActions b_id_farm={b_id_farm} calendar={calendar} isRvoConfigured={isRvoConfigured} />
      )}
    </section>
  )
}

/** The fields the calculations leave out, one line per kind that the farm has, with the area. */
function ExcludedFields({
  excluded,
  excludedArea,
}: {
  excluded: ExclusionCounts
  excludedArea: ExclusionCounts
}) {
  const kinds = EXCLUDED_KINDS.filter((kind) => excluded[kind.key] > 0)
  if (kinds.length === 0) return null
  return (
    <span className="mt-1 block space-y-0.5">
      <span className="block">Telt niet mee in de berekeningen:</span>
      {kinds.map((kind) => (
        <span key={kind.key} className="flex justify-between gap-3">
          <span>{count(excluded[kind.key], kind.one, kind.many)}</span>
          <span className="tabular-nums">{formatArea(excludedArea[kind.key])}</span>
        </span>
      ))}
    </span>
  )
}

const QUICK_ACTION_LABELS: Record<string, string> = {
  map: "Percelen kiezen op de kaart",
  rvo: "Percelen ophalen bij RVO",
  upload: "Shapefile uploaden",
}

/**
 * The ways to add fields and to upload soil analyses, as buttons in sight instead of in a menu:
 * they are the most common way to fill in the farm.
 */
function QuickActions({
  b_id_farm,
  calendar,
  isRvoConfigured,
}: {
  b_id_farm: string
  calendar: string
  isRvoConfigured: boolean
}) {
  const actions = [
    ...getAddFieldOptions(b_id_farm, calendar, isRvoConfigured).map((option) => ({
      key: option.key,
      // Next to each other the buttons name what they add, unlike in the "Percelen" menu
      label: QUICK_ACTION_LABELS[option.key] ?? option.label,
      href: option.href,
      icon: option.icon,
    })),
    {
      key: "soil",
      label: "Bodemanalyses uploaden",
      href: `/farm/${b_id_farm}/soil-analysis/bulk`,
      icon: FileUp,
    },
  ]
  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map((action) => (
        <span key={action.key} className="contents">
          {/* The soil upload is another kind of action: a little space sets it apart */}
          {action.key === "soil" && <span aria-hidden="true" className="w-2" />}
          <NavLink
            to={action.href}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "pointer-coarse:h-10 pointer-coarse:px-3",
            )}
          >
            <action.icon className="size-4" aria-hidden="true" />
            <span>{action.label}</span>
          </NavLink>
        </span>
      ))}
    </div>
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
  className,
}: {
  label: string
  value: number
  unit?: string
  detail: ReactNode
  href: string
  linkLabel: string
  add?: { href: string; label: string } | null
  className?: string
}) {
  return (
    <div className={cn("bg-background flex flex-col gap-1 p-4", className)}>
      {/* The add action sits beside the label, so the view links line up at the bottom */}
      <dt className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-3 text-xs">
        <span className="font-medium">{label}</span>
        {add && (
          <Link
            to={add.href}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex min-h-6 items-center gap-1 rounded-sm text-xs underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] pointer-coarse:min-h-10"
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
        <div className="text-muted-foreground text-xs">{detail}</div>
        <InlineLink to={href} prefetch="intent" className="mt-auto self-start pt-2">
          {linkLabel}
        </InlineLink>
      </dd>
    </div>
  )
}
