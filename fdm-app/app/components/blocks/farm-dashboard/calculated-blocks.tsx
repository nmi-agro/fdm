import type { ReactNode } from "react"
import { PHOSPHATE_VERDICT_ORDER } from "@nmi-agro/fdm-calculator/browser"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { CheckCircle2, ChevronDown, CircleAlert, Plus, RotateCw } from "lucide-react"
import { Link, NavLink } from "react-router"
import type {
  BalancesBlockData,
  FertilizersBlockData,
  FertilizerTotalUnit,
  MineralizationBlockData,
  NormsBlockData,
  ReportsBlockData,
  SoilBlockData,
} from "~/lib/farm-dashboard-blocks.server"
import {
  formatAreaHa,
  PHOSPHATE_VERDICT_STYLE,
  PHOSPHATE_VERDICT_TEXT,
} from "~/components/blocks/balance/phosphate-format"
import { PhosphateStatusIcon } from "~/components/blocks/balance/phosphate-soil"
import {
  FieldDashboardSectionHeading,
  FieldDashboardTile,
} from "~/components/blocks/field-dashboard/tile"
import { ScoreBadge } from "~/components/blocks/indicators/score-badge"
import { NormProgressBar } from "~/components/blocks/norms/progress-bar"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible"
import { Separator } from "~/components/ui/separator"
import { Skeleton } from "~/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { type FarmNormUsage, getNormStatus } from "~/lib/farm-attention"
import { getScoreDotClass, getScoreVerdict } from "~/lib/indicators"
import { SIGNAL_KIND_LABELS } from "~/lib/mineralization"
import type { DashboardBlockState } from "./use-dashboard-block"
import { inlineLinkClass } from "./inline-link"
import { MineralizationCurve } from "./mineralization-curve"

/**
 * A row of three tiles, sized to the width beside the sidebar (the page is a container): one
 * column on a phone, two on a tablet with the last tile across both, three on a laptop.
 */
const THREE_TILES =
  "grid gap-6 @2xl:grid-cols-2 @5xl:grid-cols-3 @2xl:[&>:last-child]:col-span-2 @5xl:[&>:last-child]:col-span-1"

const formatKg = (value: number) => Math.round(value).toLocaleString("nl-NL")
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** A block's state and the way to calculate it again. */
export type DashboardBlockHandle<T> = { state: DashboardBlockState<T>; reload: () => void }

/**
 * Renders a block in its state: a skeleton in the shape of its content while it loads, a short
 * message when there is nothing to show, the error with "Opnieuw proberen" when the calculation
 * failed, otherwise its content.
 */
function BlockState<T>({
  block,
  skeleton,
  children,
}: {
  block: DashboardBlockHandle<T>
  skeleton: ReactNode
  children: (data: T) => ReactNode
}) {
  const { state } = block
  if (state.status === "loading") {
    return (
      <div aria-busy="true" aria-label="Wordt berekend">
        {skeleton}
      </div>
    )
  }
  if (state.status === "ready") return children(state.data)
  if (state.status === "error") {
    return (
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1 text-sm text-amber-800">
        <p className="flex items-start gap-2">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{state.message}</span>
        </p>
        <RetryButton onClick={block.reload} />
      </div>
    )
  }
  return <p className="text-muted-foreground text-sm leading-relaxed">{state.message}</p>
}

function RetryButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className={cn(inlineLinkClass, "cursor-pointer")} onClick={onClick}>
      <RotateCw className="size-3.5" aria-hidden="true" />
      <span>Opnieuw proberen</span>
    </button>
  )
}

/** The data of a block when it is ready, otherwise `null`. */
function readyData<T>(block: DashboardBlockHandle<T>): T | null {
  return block.state.status === "ready" ? block.state.data : null
}

/**
 * The calculated blocks of the farm dashboard for one year, as tiles in the groups and shape of
 * the field dashboard: "Bemesting" (usage norms and the fertilizers used), "Balansen" (nitrogen,
 * organic matter, phosphate) and "Bodemindicatoren & maatregelen" (BLN, measures and, behind its
 * flag, mineralization).
 */
export function FarmCalculations({
  b_id_farm,
  calendar,
  canWrite,
  hasApplications,
  norms,
  fertilizers,
  balances,
  soil,
  mineralization,
}: {
  b_id_farm: string
  calendar: string
  canWrite: boolean
  /** Whether a fertilizer application is recorded in the year. */
  hasApplications: boolean
  norms: DashboardBlockHandle<NormsBlockData>
  fertilizers: DashboardBlockHandle<FertilizersBlockData>
  balances: DashboardBlockHandle<BalancesBlockData>
  soil: DashboardBlockHandle<SoilBlockData>
  /** `null` when the mineralization feature is off. */
  mineralization: DashboardBlockHandle<MineralizationBlockData> | null
}) {
  const yearPath = `/farm/${b_id_farm}/${calendar}`
  return (
    <section aria-labelledby="calculations-title" className="space-y-4">
      <h2 id="calculations-title" className="text-lg font-semibold tracking-tight">
        {`Berekeningen ${calendar}`}
      </h2>

      <FieldDashboardSectionHeading title="Bemesting" />
      <div className="grid gap-6 @5xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <FieldDashboardTile
          title="Gebruiksruimte"
          detailHref={`${yearPath}/norms`}
          detailLabel="Bekijk gebruiksruimte"
        >
          <BlockState block={norms} skeleton={<ColumnsSkeleton columns={3} />}>
            {(data) => (
              <NormsContent
                data={data}
                calendar={calendar}
                canWrite={canWrite}
                yearPath={yearPath}
                hasApplications={hasApplications}
              />
            )}
          </BlockState>
        </FieldDashboardTile>
        <FieldDashboardTile
          title="Gebruikte meststoffen"
          detailHref={`/farm/${b_id_farm}/fertilizers`}
          detailLabel="Bekijk meststoffen"
        >
          <BlockState block={fertilizers} skeleton={<RowsSkeleton rows={3} />}>
            {(data) => <FertilizersContent data={data} />}
          </BlockState>
        </FieldDashboardTile>
      </div>

      <FieldDashboardSectionHeading title="Balansen" />
      <BalanceTiles balances={balances} yearPath={yearPath} />

      <FieldDashboardSectionHeading title="Bodemindicatoren & maatregelen" />
      <div className={mineralization ? THREE_TILES : "grid gap-6 @2xl:grid-cols-2"}>
        <BlnTile soil={soil} yearPath={yearPath} />
        <FieldDashboardTile
          title="Maatregelen"
          detailHref={`${yearPath}/measures`}
          detailLabel="Bekijk maatregelen"
        >
          <BlockState block={soil} skeleton={<FigureSkeleton />}>
            {(data) => <MeasuresContent data={data} yearPath={yearPath} canWrite={canWrite} />}
          </BlockState>
        </FieldDashboardTile>
        {mineralization && (
          <FieldDashboardTile
            title="Mineralisatie"
            statusBadge={<LabsBadge />}
            detailHref={`${yearPath}/mineralization`}
            detailLabel="Bekijk mineralisatie"
          >
            <BlockState block={mineralization} skeleton={<FigureSkeleton />}>
              {(data) => <MineralizationContent data={data} />}
            </BlockState>
          </FieldDashboardTile>
        )}
      </div>
    </section>
  )
}

/** "Labs" with what it means, as the sidebar group of these features. */
function LabsBadge() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            className="focus-visible:ring-ring/50 rounded-md outline-none focus-visible:ring-[3px]"
          />
        }
      >
        <Badge variant="outline" className="px-1.5 py-0 font-medium">
          Labs
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <p>Een nieuwe functie in ontwikkeling. Ze werkt al, maar kan nog veranderen.</p>
      </TooltipContent>
    </Tooltip>
  )
}

/** A figure in a small bordered box, as the sub-figures of the field dashboard tiles. */
function FigureBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-muted-foreground text-xs hyphens-auto uppercase">{label}</p>
      <div className="mt-1 text-sm font-semibold tabular-nums">{children}</div>
    </div>
  )
}

/** The verdict pill of a tile: green when it is in order, amber when it asks for a look. */
function StatusPill({ good, children }: { good: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium",
        good ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800",
      )}
    >
      {good ? (
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
      ) : (
        <CircleAlert className="size-3.5" aria-hidden="true" />
      )}
      {children}
    </span>
  )
}

// Usage norms

function NormsContent({
  data,
  calendar,
  canWrite,
  yearPath,
  hasApplications,
}: {
  data: NormsBlockData
  calendar: string
  canWrite: boolean
  yearPath: string
  hasApplications: boolean
}) {
  // Nothing applied yet: the whole room is the figure, not three zeros. Whether an application
  // exists, not the totals, decides: a product without N or P also counts as an application.
  const nothingApplied = !hasApplications
  return (
    <div className="space-y-4">
      {nothingApplied && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="text-muted-foreground text-sm">
            {`Nog geen bemesting vastgelegd in ${calendar}: de hele gebruiksruimte is nog beschikbaar.`}
          </p>
          {canWrite && (
            <Link
              to={`${yearPath}/field/fertilizer`}
              className={cn(inlineLinkClass, "text-muted-foreground hover:text-foreground")}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Bemesting toevoegen</span>
            </Link>
          )}
        </div>
      )}
      <div className="grid gap-6 @xl:grid-cols-3">
        {data.items.map((norm) =>
          nothingApplied ? (
            <NormRoom key={norm.key} norm={norm} />
          ) : (
            <NormUsage key={norm.key} norm={norm} />
          ),
        )}
      </div>
      {data.fieldsNotCounted > 0 && (
        <p className="text-muted-foreground text-xs">
          {`${plural(data.fieldsNotCounted, "perceel telt", "percelen tellen")} niet mee: de gebruiksruimte kon er niet voor worden berekend.`}
        </p>
      )}
    </div>
  )
}

const normLabel = (norm: FarmNormUsage) => norm.label.charAt(0).toUpperCase() + norm.label.slice(1)

/** A norm with nothing used yet: its room. */
function NormRoom({ norm }: { norm: FarmNormUsage }) {
  return (
    <div className="space-y-1">
      <p className="text-muted-foreground text-xs hyphens-auto uppercase">{normLabel(norm)}</p>
      <p>
        <span className="text-2xl font-semibold tabular-nums">{formatKg(norm.limit)}</span>
        <span className="text-muted-foreground text-sm">{` ${norm.unit} ruimte`}</span>
      </p>
    </div>
  )
}

function NormUsage({ norm }: { norm: FarmNormUsage }) {
  const status = getNormStatus(norm)
  const room = norm.limit - norm.used
  const statusText =
    status === "exceeded"
      ? `${formatKg(-room)} ${norm.unit} boven de norm`
      : status === "almost-full"
        ? `Bijna vol, nog ${formatKg(room)} ${norm.unit}`
        : `Nog ${formatKg(room)} ${norm.unit} ruimte`
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs hyphens-auto uppercase">{normLabel(norm)}</p>
      <p>
        <span className="text-2xl font-semibold tabular-nums">{formatKg(norm.used)}</span>
        <span className="text-muted-foreground text-sm">{` / ${formatKg(norm.limit)} ${norm.unit}`}</span>
      </p>
      {/* The bar of the norms pages: green within the norm, red above it */}
      <div
        role="img"
        aria-label={`${formatKg(norm.used)} van ${formatKg(norm.limit)} ${norm.unit} gebruikt`}
      >
        <NormProgressBar used={norm.used} limit={norm.limit} />
      </div>
      <p
        key={status}
        className={cn(
          "text-xs",
          status === "exceeded"
            ? "font-medium text-red-700"
            : status === "almost-full"
              ? "text-amber-800"
              : "text-muted-foreground",
        )}
      >
        {statusText}
      </p>
    </div>
  )
}

// Fertilizers

type FertilizerEntry = FertilizersBlockData["fertilizers"][number]

/** The fertilizers shown before the rest fold away under "Overige meststoffen". */
const FERTILIZERS_SHOWN = 5

const formatAmount = (value: number) =>
  value.toLocaleString("nl-NL", { maximumFractionDigits: value < 10 ? 1 : 0 })

/** A total amount in its unit, in tonnes from 1000 kg. */
function formatTotal(total: number, unit: FertilizerTotalUnit) {
  if (unit === "kg" && total >= 1000) return `${formatAmount(total / 1000)} ton`
  return `${formatAmount(total)} ${unit}`
}

/**
 * The fertilizers applied in the year, each with its total and the N and P₂O₅ it supplied; a
 * fertilizer folds out to its fields, their main crop and the amount per ha.
 */
function FertilizersContent({ data }: { data: FertilizersBlockData }) {
  const shown = data.fertilizers.slice(0, FERTILIZERS_SHOWN)
  const rest = data.fertilizers.slice(FERTILIZERS_SHOWN)
  return (
    <div className="space-y-2">
      <ul className="divide-y">
        {shown.map((fertilizer) => (
          <FertilizerRow key={fertilizer.p_id} fertilizer={fertilizer} />
        ))}
      </ul>
      {rest.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 group flex min-h-8 w-full cursor-pointer items-center gap-1.5 rounded-md text-sm outline-none focus-visible:ring-[3px]">
            <span>Overige meststoffen</span>{" "}
            <span className="tabular-nums">{`(${rest.length})`}</span>
            <ChevronDown
              className="ml-auto size-4 transition-transform group-data-panel-open:rotate-180"
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="divide-y">
              {rest.map((fertilizer) => (
                <FertilizerRow key={fertilizer.p_id} fertilizer={fertilizer} />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  )
}

/** One fertilizer: its total and nutrients, folding out to the fields it was applied on. */
function FertilizerRow({ fertilizer }: { fertilizer: FertilizerEntry }) {
  // A nutrient the fertilizer does not contain is left out, not shown as 0 kg
  const nutrients = [
    Math.round(fertilizer.nitrogen ?? 0) > 0 ? `${formatKg(fertilizer.nitrogen ?? 0)} kg N` : null,
    Math.round(fertilizer.phosphate ?? 0) > 0
      ? `${formatKg(fertilizer.phosphate ?? 0)} kg P₂O₅`
      : null,
  ].filter((part): part is string => part !== null)
  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger className="hover:bg-muted/50 focus-visible:ring-ring/50 group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-start gap-2 rounded-md px-2 py-2 text-left outline-none focus-visible:ring-[3px]">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium wrap-break-word">{fertilizer.name}</span>
            {nutrients.length > 0 && (
              <span className="text-muted-foreground block text-xs tabular-nums">
                {nutrients.join(" · ")}
              </span>
            )}
          </span>
          {fertilizer.total !== null && (
            <span className="shrink-0 text-sm font-semibold tabular-nums">
              {formatTotal(fertilizer.total, fertilizer.unit)}
            </span>
          )}
          <ChevronDown
            className="text-muted-foreground mt-0.5 size-4 shrink-0 transition-transform group-data-panel-open:rotate-180"
            aria-hidden="true"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="space-y-1 pb-2 pl-2 text-sm">
            {fertilizer.fields.map((field) => (
              <li key={field.b_id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 wrap-break-word">
                  <span>{field.name}</span>
                  {field.crop && (
                    <span className="text-muted-foreground">{` · ${field.crop}`}</span>
                  )}
                </span>
                {field.perHa !== null && (
                  <span className="text-muted-foreground shrink-0 tabular-nums">
                    {`${formatAmount(field.perHa)} ${fertilizer.unit}/ha`}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}

// Balances

/** One tile per balance, as on the field dashboard; all three come from one calculation. */
function BalanceTiles({
  balances,
  yearPath,
}: {
  balances: DashboardBlockHandle<BalancesBlockData>
  yearPath: string
}) {
  const data = readyData(balances)
  const nitrogen = data?.nitrogen
  const organicMatter = data?.organicMatter
  // The verdict only means something once the harvests count in the removal
  const nitrogenJudged = nitrogen?.hasHarvests ? nitrogen : null
  // A balance whose calculation failed can be tried again; one without fields cannot
  const retry = (name: BalancesBlockData["failed"][number]) =>
    data?.failed.includes(name) ? balances.reload : undefined
  return (
    <div className={THREE_TILES}>
      <FieldDashboardTile
        title="Stikstofbalans"
        detailHref={`${yearPath}/balance/nitrogen`}
        detailLabel="Bekijk stikstofbalans"
        statusBadge={
          nitrogenJudged ? (
            <StatusPill good={nitrogenJudged.balance <= nitrogenJudged.target}>
              <span key={nitrogenJudged.balance <= nitrogenJudged.target ? "under" : "over"}>
                {nitrogenJudged.balance <= nitrogenJudged.target
                  ? "Onder streefwaarde"
                  : "Boven streefwaarde"}
              </span>
            </StatusPill>
          ) : undefined
        }
      >
        <BlockState block={balances} skeleton={<BalanceSkeleton boxes={4} />}>
          {({ nitrogen }) =>
            nitrogen ? (
              <div className="space-y-4">
                <div>
                  <p className="text-3xl font-semibold tabular-nums">
                    {`${formatKg(nitrogen.balance)} / ${formatKg(nitrogen.target)}`}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    Overschot / streefwaarde · kg N/ha
                  </p>
                  {!nitrogen.hasHarvests && (
                    <p className="text-muted-foreground text-xs">
                      Nog geen oogst vastgelegd: de afvoer telt nog niet mee.
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FigureBox label="Aanvoer">{`${formatKg(nitrogen.supply)} kg N/ha`}</FigureBox>
                  <FigureBox label="Afvoer">{`${formatKg(nitrogen.removal)} kg N/ha`}</FigureBox>
                  <FigureBox label="Ammoniakemissie">
                    {`${formatKg(nitrogen.emissionAmmonia)} kg N/ha`}
                  </FigureBox>
                  <FigureBox label="Nitraatuitspoeling">
                    {`${formatKg(nitrogen.emissionNitrate)} kg N/ha`}
                  </FigureBox>
                </div>
                <PartialNote show={nitrogen.hasErrors} />
              </div>
            ) : (
              <NotCalculated onRetry={retry("nitrogen")} />
            )
          }
        </BlockState>
      </FieldDashboardTile>

      <FieldDashboardTile
        title="Organische stofbalans"
        detailHref={`${yearPath}/balance/organic-matter`}
        detailLabel="Bekijk organische stofbalans"
        statusBadge={
          organicMatter ? (
            <StatusPill good={organicMatter.balance > 0}>
              <span key={organicMatter.balance > 0 ? "positive" : "negative"}>
                {organicMatter.balance > 0 ? "Positief" : "Negatief"}
              </span>
            </StatusPill>
          ) : undefined
        }
      >
        <BlockState block={balances} skeleton={<BalanceSkeleton boxes={2} />}>
          {({ organicMatter }) =>
            organicMatter ? (
              <div className="space-y-4">
                <div>
                  <p className="text-3xl font-semibold tabular-nums">
                    {formatKg(organicMatter.balance)}
                  </p>
                  <p className="text-muted-foreground text-sm">Balans · kg OS/ha</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <FigureBox label="Aanvoer">
                    {`${formatKg(organicMatter.supply)} kg OS/ha`}
                  </FigureBox>
                  <FigureBox label="Afbraak">
                    {`${formatKg(organicMatter.degradation)} kg OS/ha`}
                  </FigureBox>
                </div>
                <PartialNote show={organicMatter.hasErrors} />
              </div>
            ) : (
              <NotCalculated onRetry={retry("organicMatter")} />
            )
          }
        </BlockState>
      </FieldDashboardTile>

      <FieldDashboardTile
        title="Fosfaatbalans"
        detailHref={`${yearPath}/balance/phosphate`}
        detailLabel="Bekijk fosfaatbalans"
        statusBadge={
          data?.phosphate ? (
            <PhosphateVerdictPill statusArea={data.phosphate.statusArea} />
          ) : undefined
        }
      >
        <BlockState block={balances} skeleton={<BalanceSkeleton boxes={2} />}>
          {({ phosphate }) =>
            phosphate ? (
              <div className="space-y-4">
                <div>
                  <p className="text-3xl font-semibold tabular-nums">
                    {formatKg(phosphate.balance)}
                  </p>
                  <p className="text-muted-foreground text-sm">Balans · kg P₂O₅/ha</p>
                </div>
                <PhosphateVerdictBar statusArea={phosphate.statusArea} />
                <div className="grid grid-cols-2 gap-3">
                  <FigureBox label="Aanvoer">{`${formatKg(phosphate.supply)} kg P₂O₅/ha`}</FigureBox>
                  <FigureBox label="Afvoer">{`${formatKg(phosphate.removal)} kg P₂O₅/ha`}</FigureBox>
                </div>
                <PartialNote show={phosphate.hasErrors} />
              </div>
            ) : (
              <NotCalculated onRetry={retry("phosphate")} />
            )
          }
        </BlockState>
      </FieldDashboardTile>
    </div>
  )
}

type PhosphateStatusArea = NonNullable<BalancesBlockData["phosphate"]>["statusArea"]

/**
 * The verdict of the phosphate balance in one pill, as the phosphate page judges the fields:
 * "Bijsturen" when any field goes the wrong way, then "Aandacht", otherwise "Goede richting".
 * Nothing when no field could be judged.
 */
function PhosphateVerdictPill({ statusArea }: { statusArea: PhosphateStatusArea }) {
  const verdict = (["adjust", "attention", "good"] as const).find(
    (candidate) => statusArea[candidate].count > 0,
  )
  if (!verdict) return null
  const { Icon, pill } = PHOSPHATE_VERDICT_STYLE[verdict]
  const count = statusArea[verdict].count
  const text =
    verdict === "good"
      ? "Goede richting"
      : `${PHOSPHATE_VERDICT_TEXT[verdict].label} op ${plural(count, "perceel", "percelen")}`
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium",
        pill,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span key={text}>{text}</span>
    </span>
  )
}

/** The area of the farm per verdict of the phosphate page, as a bar with a short legend. */
function PhosphateVerdictBar({ statusArea }: { statusArea: PhosphateStatusArea }) {
  const verdicts = PHOSPHATE_VERDICT_ORDER.filter((verdict) => statusArea[verdict].count > 0)
  const total = verdicts.reduce((sum, verdict) => sum + statusArea[verdict].area, 0)
  if (verdicts.length === 0 || total <= 0) return null
  return (
    <div className="space-y-2">
      <div className="flex h-2 w-full gap-px overflow-hidden rounded-full" aria-hidden="true">
        {verdicts.map((verdict) => (
          <div
            key={verdict}
            className={PHOSPHATE_VERDICT_STYLE[verdict].bar}
            style={{ width: `${(statusArea[verdict].area / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Fosfaattoestand">
        {verdicts.map((verdict) => (
          <li key={verdict} className="flex items-center gap-1.5">
            <PhosphateStatusIcon verdict={verdict} className="size-3.5" decorative />
            <span className="font-medium">{PHOSPHATE_VERDICT_TEXT[verdict].label}</span>
            <span className="text-muted-foreground tabular-nums">
              {formatAreaHa(statusArea[verdict].area)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A balance that is missing from an otherwise ready block; with `onRetry` when it failed. */
function NotCalculated({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-1 text-sm">
      <p className="text-muted-foreground">Deze balans kon niet worden berekend.</p>
      {onRetry && <RetryButton onClick={onRetry} />}
    </div>
  )
}

function PartialNote({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <p className="text-muted-foreground text-xs">
      Niet alle percelen tellen mee: voor sommige kon de balans niet worden berekend.
    </p>
  )
}

// Soil

/** The BLN of the farm, in the shape of the field dashboard's BLN tile. */
function BlnTile({
  soil,
  yearPath,
}: {
  soil: DashboardBlockHandle<SoilBlockData>
  yearPath: string
}) {
  const bln = readyData(soil)?.bln ?? null
  return (
    <FieldDashboardTile
      title="BLN"
      detailHref={`${yearPath}/indicators`}
      detailLabel="Bekijk bodemindicatoren"
      statusBadge={bln !== null ? <ScoreBadge score={bln} /> : undefined}
    >
      <BlockState block={soil} skeleton={<BalanceSkeleton boxes={4} />}>
        {(data) => <BlnContent data={data} />}
      </BlockState>
    </FieldDashboardTile>
  )
}

function BlnContent({ data }: { data: SoilBlockData }) {
  const shownIndicators = data.insufficientIndicators.slice(0, 4)
  const hiddenIndicators = data.insufficientIndicators.length - shownIndicators.length
  return (
    <div className="space-y-4">
      <div>
        <p className="text-3xl font-semibold tabular-nums">
          {data.bln === null ? "–" : `${data.bln}/100`}
        </p>
        <p className="text-muted-foreground text-sm">
          <span key={data.bln === null ? "none" : "verdict"}>
            {data.bln === null ? "Nog geen score" : getScoreVerdict(data.bln)}
          </span>
          <span>{` · gemiddeld over ${plural(data.scoredFields, "perceel", "percelen")}`}</span>
        </p>
        {data.unscoredFields > 0 && (
          <p className="text-muted-foreground text-xs">
            {`${plural(data.unscoredFields, "productieperceel heeft", "productiepercelen hebben")} nog geen score.`}
          </p>
        )}
      </div>
      <Separator />
      <div className="grid grid-cols-2 gap-3">
        {data.themes.map((theme) => (
          <FigureBox key={theme.id} label={theme.label}>
            {theme.score === null ? (
              <span key="unknown">Onbekend</span>
            ) : (
              <span key="score" className="flex items-center gap-2">
                <span className={cn("size-2 rounded-full", getScoreDotClass(theme.score))} />
                <span>{`${theme.score}/100`}</span>
              </span>
            )}
          </FigureBox>
        ))}
      </div>
      {shownIndicators.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            {`Onvoldoende (${data.insufficientIndicators.length})`}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {shownIndicators.map((indicator) => (
              // The name wraps instead of being cut off: a hover title would not help on touch
              <Badge
                key={indicator.id}
                variant="outline"
                className="flex h-auto max-w-full min-w-0 items-center gap-1.5 text-left text-xs font-normal whitespace-normal"
              >
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    getScoreDotClass(indicator.lowestScore),
                  )}
                />
                <span className="min-w-0">{indicator.name}</span>
                <span className="text-muted-foreground shrink-0 tabular-nums">
                  {plural(indicator.fields, "perceel", "percelen")}
                </span>
              </Badge>
            ))}
            {hiddenIndicators > 0 && (
              <span className="text-muted-foreground self-center text-xs">
                {`+${hiddenIndicators} meer`}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * A short list of named counts, such as the recommended measures or the kinds of signal: the name
 * left, the number of fields right.
 */
function CountList({
  label,
  rows,
}: {
  label: string
  /** With `href`, the name links to it. */
  rows: { name: string; fields: number; href?: string }[]
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-muted-foreground text-xs font-medium uppercase">{label}</p>
      <ul className="space-y-1 text-sm">
        {rows.map((row) => (
          <li key={row.name} className="flex items-baseline justify-between gap-3">
            {row.href ? (
              // Underlined in a light line, so it reads as a link without shouting
              <Link
                to={row.href}
                className="decoration-muted-foreground/40 hover:decoration-foreground focus-visible:ring-ring/50 min-w-0 rounded-sm font-medium wrap-break-word underline underline-offset-4 outline-none focus-visible:ring-[3px]"
              >
                {row.name}
              </Link>
            ) : (
              <span className="min-w-0 wrap-break-word">{row.name}</span>
            )}
            <span className="text-muted-foreground shrink-0 tabular-nums">
              {plural(row.fields, "perceel", "percelen")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * The measures of the farm: the active ones, the most chosen ones, and the most recommended ones.
 * A recommended measure opens on the measures page for the fields it is recommended on, to add it
 * there; users who may only read the farm go to the page itself.
 */
function MeasuresContent({
  data,
  yearPath,
  canWrite,
}: {
  data: SoilBlockData
  yearPath: string
  canWrite: boolean
}) {
  const { measures } = data
  if (!measures) {
    return (
      <p className="text-muted-foreground text-sm">
        De aanbevolen maatregelen konden niet worden geladen.
      </p>
    )
  }
  return (
    <div className="space-y-6">
      <div>
        <p
          className={cn(
            "text-3xl font-semibold tabular-nums",
            measures.active === 0 && "text-muted-foreground",
          )}
        >
          {measures.active}
        </p>
        <p className="text-muted-foreground text-sm">
          <span key={measures.active === 0 ? "none" : "some"}>
            {measures.active === 0
              ? "actieve maatregelen"
              : `${measures.active === 1 ? "actieve maatregel" : "actieve maatregelen"} op ${plural(measures.activeFields, "perceel", "percelen")}`}
          </span>
        </p>
      </div>
      {measures.chosen.length > 0 && <CountList label="Meest gekozen" rows={measures.chosen} />}
      {measures.recommended.length > 0 ? (
        <CountList
          key="recommended"
          label="Meest aanbevolen"
          rows={measures.recommended.map((measure) => ({
            name: measure.name,
            fields: measure.fields,
            href: canWrite
              ? `${yearPath}/measures?${new URLSearchParams({ openMeasure: measure.m_id, fields: measure.fieldIds.join(",") }).toString()}`
              : `${yearPath}/measures`,
          }))}
        />
      ) : (
        <p key="none" className="text-muted-foreground text-sm">
          Er zijn geen maatregelen aanbevolen.
        </p>
      )}
    </div>
  )
}

/**
 * The mineralization of the farm per crop group: the available nitrogen over the year and a table
 * with available N, uptake and leaching, then the signals and the fields that are not calculated
 * yet. Per crop, because crops whose nitrogen runs differently would cancel out in one average.
 */
function MineralizationContent({ data }: { data: MineralizationBlockData }) {
  // Fields that are not in the figures, so they are not read as the whole farm
  const notCalculated = [
    data.waitingForHarvest > 0
      ? `${plural(data.waitingForHarvest, "perceel wacht", "percelen wachten")} op een oogst`
      : null,
    data.failed > 0 ? `${plural(data.failed, "perceel", "percelen")} niet gelukt` : null,
  ].filter((part): part is string => part !== null)

  if (data.calculated === 0) {
    return (
      <div className="space-y-1 text-sm">
        <p className="text-muted-foreground">Nog geen perceel berekend.</p>
        {notCalculated.length > 0 && (
          <p className="text-muted-foreground">{`${notCalculated.join(" · ")}.`}</p>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-muted-foreground text-sm">Beschikbare stikstof · kg N/ha</p>
        <StatusPill good={data.needingAttention === 0}>
          <span key={data.needingAttention === 0 ? "none" : "some"}>
            {data.needingAttention === 0
              ? "Geen aandachtspunten"
              : `Aandacht op ${plural(data.needingAttention, "perceel", "percelen")}`}
          </span>
        </StatusPill>
      </div>
      <MineralizationCurve dates={data.dates} crops={data.crops} today={data.today} />
      {data.signals.length > 0 && (
        <CountList
          label="Aandachtspunten"
          rows={data.signals.map((signal) => ({
            name: SIGNAL_KIND_LABELS[signal.kind],
            fields: signal.fields,
          }))}
        />
      )}
      <p className="text-muted-foreground text-xs">
        <span>{`Per gewas gemiddeld over ${plural(data.calculated, "berekend perceel", "berekende percelen")}.`}</span>
        {notCalculated.length > 0 && <span>{` ${notCalculated.join(" · ")}.`}</span>}
      </p>
    </div>
  )
}

// Reports

/**
 * "Rapporten": the fertilizer plan of the year and the data requests of the farm that are open,
 * with a way to the reports page. At the end of the dashboard: it is about what leaves the app.
 */
export function FarmReports({
  b_id_farm,
  calendar,
  canWrite,
  reports,
}: {
  b_id_farm: string
  calendar: string
  canWrite: boolean
  reports: DashboardBlockHandle<ReportsBlockData>
}) {
  const reportsPath = `/farm/${b_id_farm}/reports`
  const data = readyData(reports)
  // A user who may change the farm and has no plan yet is asked to make one
  const offerNewPlan = canWrite && data !== null && !data.latestPlan
  return (
    <section aria-labelledby="reports-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="reports-title" className="text-lg font-semibold tracking-tight">
          Rapporten
        </h2>
        <NavLink to={reportsPath} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Bekijk rapporten
        </NavLink>
      </div>
      <ul className="divide-y overflow-hidden rounded-xl border">
        <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-medium">{`Bemestingsplan ${calendar}`}</p>
            <BlockState block={reports} skeleton={<Skeleton className="h-4 w-48" />}>
              {({ latestPlan: plan }) =>
                plan ? (
                  <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
                    <span>{`Gemaakt op ${format(new Date(plan.b_report_date), "d MMMM yyyy", { locale: nl })}`}</span>
                    {plan.status === "fresh" && <Badge variant="secondary">Actueel</Badge>}
                    {plan.status === "expired" && (
                      <Badge variant="outline" className="border-amber-300 text-amber-800">
                        Verouderd
                      </Badge>
                    )}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">Nog niet gemaakt.</p>
                )
              }
            </BlockState>
          </div>
          {offerNewPlan && (
            <NavLink to={reportsPath} className={buttonVariants({ size: "sm" })}>
              {`Maak bemestingsplan ${calendar}`}
            </NavLink>
          )}
        </li>
        {data && data.requests.length === 0 && (
          <li className="text-muted-foreground px-4 py-3 text-sm">
            Er lopen geen uitvragen van organisaties voor dit bedrijf.
          </li>
        )}
        {data?.requests.map((request) => (
          <li key={request.b_id_request}>
            <Link
              to={`/farm/${b_id_farm}/requests/${request.b_id_request}`}
              className="hover:bg-muted/50 focus-visible:ring-ring/50 flex flex-wrap items-center justify-between gap-3 px-4 py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
            >
              <span className="min-w-0 space-y-0.5">
                <span className="block text-sm font-medium">{`Uitvraag: ${request.title}`}</span>
                <span className="text-muted-foreground block text-sm">{request.organization}</span>
              </span>
              <Badge
                key={request.state}
                variant={request.state === "open" ? "outline" : "secondary"}
                className={request.state === "open" ? "border-amber-300 text-amber-800" : undefined}
              >
                {request.state === "open" ? "Nieuw voor uw bedrijf" : "U doet mee"}
              </Badge>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Skeletons in the shape of the content

function ColumnsSkeleton({ columns }: { columns: number }) {
  return (
    <div className="grid gap-6 @xl:grid-cols-3">
      {Array.from({ length: columns }, (_, index) => (
        <div key={index} className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-2 w-full" />
          <Skeleton className="h-3 w-28" />
        </div>
      ))}
    </div>
  )
}

function RowsSkeleton({ rows, bars = false }: { rows: number; bars?: boolean }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="space-y-1.5">
          <div className="flex justify-between gap-3">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-28" />
          </div>
          {bars && <Skeleton className="h-2 w-full" />}
        </div>
      ))}
    </div>
  )
}

function BalanceSkeleton({ boxes }: { boxes: number }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-4 w-40" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: boxes }, (_, index) => (
          <Skeleton key={index} className="h-16 rounded-lg" />
        ))}
      </div>
    </div>
  )
}

function FigureSkeleton() {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Skeleton className="h-9 w-16" />
        <Skeleton className="h-4 w-48" />
      </div>
      <Skeleton className="h-16 rounded-lg" />
    </div>
  )
}
