import type { ReactNode } from "react"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { CheckCircle2, CircleAlert, Plus, RotateCw } from "lucide-react"
import { Link, NavLink } from "react-router"
import type {
  AdviceBlockData,
  BalancesBlockData,
  MineralizationBlockData,
  NormsBlockData,
  ReportsBlockData,
  SoilBlockData,
} from "~/lib/farm-dashboard-blocks.server"
import {
  FieldDashboardSectionHeading,
  FieldDashboardTile,
} from "~/components/blocks/field-dashboard/tile"
import { ScoreBadge } from "~/components/blocks/indicators/score-badge"
import { NormProgressBar } from "~/components/blocks/norms/progress-bar"
import { AdviceProgressBar } from "~/components/blocks/nutrient-advice/progress-bar"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
import { Separator } from "~/components/ui/separator"
import { Skeleton } from "~/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { type FarmNormUsage, getNormStatus } from "~/lib/farm-attention"
import { getScoreDotClass, getScoreTextClass, getScoreVerdict } from "~/lib/indicators"
import type { DashboardBlockState } from "./use-dashboard-block"
import { inlineLinkClass } from "./inline-link"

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
        <button
          type="button"
          className={cn(inlineLinkClass, "cursor-pointer")}
          onClick={block.reload}
        >
          <RotateCw className="size-3.5" aria-hidden="true" />
          <span>Opnieuw proberen</span>
        </button>
      </div>
    )
  }
  return <p className="text-muted-foreground text-sm leading-relaxed">{state.message}</p>
}

/** The data of a block when it is ready, otherwise `null`. */
function readyData<T>(block: DashboardBlockHandle<T>): T | null {
  return block.state.status === "ready" ? block.state.data : null
}

/**
 * The calculated blocks of the farm dashboard for one year, as tiles in the groups and shape of
 * the field dashboard: "Bemesting" (usage norms and nutrient advice), "Balansen" (nitrogen,
 * organic matter, phosphate) and "Bodemindicatoren & maatregelen" (BLN, measures and, behind its
 * flag, mineralization).
 */
export function FarmCalculations({
  b_id_farm,
  calendar,
  canWrite,
  hasApplications,
  norms,
  advice,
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
  advice: DashboardBlockHandle<AdviceBlockData>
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
          title="Bemestingsadvies"
          detailHref={`${yearPath}/nutrient_advice`}
          detailLabel="Bekijk bemestingsadvies"
        >
          <BlockState block={advice} skeleton={<RowsSkeleton rows={3} bars />}>
            {(data) => <AdviceContent data={data} />}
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
            {(data) => <MeasuresContent data={data} />}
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

// Nutrient advice

/** Applied against advised per nutrient, in the rows of the field dashboard's advice tile. */
function AdviceContent({ data }: { data: AdviceBlockData }) {
  return (
    <div className="space-y-4">
      {data.nutrients.map((nutrient) => (
        <div key={nutrient.symbol} className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground text-xs hyphens-auto uppercase">{nutrient.label}</p>
            <p className="text-sm font-semibold tabular-nums">
              {`${formatKg(nutrient.applied)} / ${formatKg(nutrient.advised)} ${nutrient.unit}`}
            </p>
          </div>
          <AdviceProgressBar current={nutrient.applied} target={nutrient.advised} />
        </div>
      ))}
      <p className="text-muted-foreground text-xs">
        <span>{`Gemiddeld over ${plural(data.fieldsWithAdvice, "perceel", "percelen")} met een advies.`}</span>
        {data.fieldsWithoutAdvice > 0 && (
          <span>{` ${plural(data.fieldsWithoutAdvice, "perceel heeft", "percelen hebben")} nog geen advies.`}</span>
        )}
      </p>
    </div>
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
              <NotCalculated />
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
              <NotCalculated />
            )
          }
        </BlockState>
      </FieldDashboardTile>

      <FieldDashboardTile
        title="Fosfaatbalans"
        detailHref={`${yearPath}/balance/phosphate`}
        detailLabel="Bekijk fosfaatbalans"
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
                <div className="grid grid-cols-2 gap-3">
                  <FigureBox label="Aanvoer">{`${formatKg(phosphate.supply)} kg P₂O₅/ha`}</FigureBox>
                  <FigureBox label="Afvoer">{`${formatKg(phosphate.removal)} kg P₂O₅/ha`}</FigureBox>
                </div>
                <PartialNote show={phosphate.hasErrors} />
              </div>
            ) : (
              <NotCalculated />
            )
          }
        </BlockState>
      </FieldDashboardTile>
    </div>
  )
}

function NotCalculated() {
  return <p className="text-muted-foreground text-sm">Deze balans kon niet worden berekend.</p>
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

function MeasuresContent({ data }: { data: SoilBlockData }) {
  const open = data.fieldsWithOpenMeasures
  return (
    <div className="space-y-4">
      {open === null ? (
        <p key="unavailable" className="text-muted-foreground text-sm">
          De aanbevolen maatregelen konden niet worden geladen.
        </p>
      ) : (
        <div key="count">
          <p
            className={cn(
              "text-3xl font-semibold tabular-nums",
              open === 0 && "text-muted-foreground",
            )}
          >
            {open}
          </p>
          <p className="text-muted-foreground text-sm">
            {`${open === 1 ? "perceel" : "percelen"} met een lage score en aanbevolen maatregelen`}
          </p>
        </div>
      )}
      <FigureBox label="Laagste score">
        {data.lowest ? (
          <span key="lowest" className="flex flex-wrap items-baseline gap-x-2">
            <span>{data.lowest.name}</span>
            <span className={getScoreTextClass(data.lowest.score)}>
              {`${data.lowest.score}/100`}
            </span>
          </span>
        ) : (
          <span key="none">Geen indicator scoort onvoldoende</span>
        )}
      </FigureBox>
      <p className="text-muted-foreground text-xs">
        Maatregelen zijn een keuze: ze kunnen helpen om een lage score te verbeteren.
      </p>
    </div>
  )
}

function MineralizationContent({ data }: { data: MineralizationBlockData }) {
  return (
    <div className="space-y-4">
      {data.calculated === 0 ? (
        <p key="none" className="text-muted-foreground text-sm">
          Nog geen perceel berekend.
        </p>
      ) : (
        <div key="some">
          <p
            className={cn(
              "text-3xl font-semibold tabular-nums",
              data.needingAttention === 0 && "text-muted-foreground",
            )}
          >
            {data.needingAttention}
          </p>
          <p className="text-muted-foreground text-sm">
            {`van ${plural(data.calculated, "perceel", "percelen")} ${data.needingAttention === 1 ? "vraagt" : "vragen"} aandacht`}
          </p>
        </div>
      )}
      {(data.waitingForHarvest > 0 || data.failed > 0) && (
        <div className="grid grid-cols-2 gap-3">
          {data.waitingForHarvest > 0 && (
            <FigureBox label="Wacht op oogst">
              {plural(data.waitingForHarvest, "perceel", "percelen")}
            </FigureBox>
          )}
          {data.failed > 0 && (
            <FigureBox label="Niet gelukt">{plural(data.failed, "perceel", "percelen")}</FigureBox>
          )}
        </div>
      )}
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
