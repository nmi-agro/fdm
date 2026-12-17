import type { ReactNode } from "react"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { CircleAlert, Plus, RotateCw } from "lucide-react"
import { Link, NavLink } from "react-router"
import type {
  AdviceBlockData,
  BalancesBlockData,
  MineralizationBlockData,
  NormsBlockData,
  ReportsBlockData,
  SoilBlockData,
} from "~/lib/farm-dashboard-blocks.server"
import { FieldDashboardTile } from "~/components/blocks/field-dashboard/tile"
import {
  AdviceProgressBar,
  formatSignedDifference,
} from "~/components/blocks/nutrient-advice/progress-bar"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { type FarmNormUsage, getNormStatus, type NormStatus } from "~/lib/farm-attention"
import { getScoreDotClass, getScoreTextClass } from "~/lib/indicators"
import type { DashboardBlockState } from "./use-dashboard-block"
import { InlineLink, inlineLinkClass } from "./inline-link"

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
  return <p className="text-muted-foreground text-sm">{state.message}</p>
}

/** The calculated blocks of the farm dashboard for one year. */
export function FarmCalculations({
  b_id_farm,
  calendar,
  canWrite,
  norms,
  advice,
  balances,
  soil,
  mineralization,
  reports,
}: {
  b_id_farm: string
  calendar: string
  canWrite: boolean
  norms: DashboardBlockHandle<NormsBlockData>
  advice: DashboardBlockHandle<AdviceBlockData>
  balances: DashboardBlockHandle<BalancesBlockData>
  soil: DashboardBlockHandle<SoilBlockData>
  /** `null` when the mineralization feature is off. */
  mineralization: DashboardBlockHandle<MineralizationBlockData> | null
  reports: DashboardBlockHandle<ReportsBlockData>
}) {
  const yearPath = `/farm/${b_id_farm}/${calendar}`
  const soilShowsColumns = soil.state.status === "loading" || soil.state.status === "ready"
  return (
    <section aria-labelledby="calculations-title" className="space-y-4">
      <h2 id="calculations-title" className="text-lg font-semibold tracking-tight">
        {`Berekeningen ${calendar}`}
      </h2>
      <FieldDashboardTile
        title="Gebruiksruimte"
        detailHref={`${yearPath}/norms`}
        detailLabel="Bekijk gebruiksruimte"
      >
        <BlockState block={norms} skeleton={<ColumnsSkeleton columns={3} />}>
          {(data) => (
            <NormsContent data={data} calendar={calendar} canWrite={canWrite} yearPath={yearPath} />
          )}
        </BlockState>
      </FieldDashboardTile>

      {/* The plan that leaves the app, next to the norms it is about */}
      <ReportsRow b_id_farm={b_id_farm} calendar={calendar} canWrite={canWrite} reports={reports} />

      <div className="grid gap-6 lg:grid-cols-2">
        <FieldDashboardTile
          title="Bemestingsadvies"
          detailHref={`${yearPath}/nutrient_advice`}
          detailLabel="Bekijk bemestingsadvies"
        >
          <BlockState block={advice} skeleton={<RowsSkeleton rows={3} bars />}>
            {(data) => <AdviceContent data={data} />}
          </BlockState>
        </FieldDashboardTile>
        <FieldDashboardTile
          title="Balansen"
          detailHref={`${yearPath}/balance`}
          detailLabel="Bekijk balansen"
        >
          <BlockState block={balances} skeleton={<RowsSkeleton rows={3} />}>
            {(data) => <BalancesContent data={data} yearPath={yearPath} />}
          </BlockState>
        </FieldDashboardTile>
      </div>

      {/* Each column links to its own page, so the tile has no footer link */}
      <FieldDashboardTile title="Bodem" footer={false}>
        <div className={cn("grid gap-6", mineralization ? "md:grid-cols-3" : "md:grid-cols-2")}>
          {soilShowsColumns ? (
            <>
              <BlockState block={soil} skeleton={<FigureSkeleton />}>
                {(data) => <SoilScoreContent data={data} yearPath={yearPath} />}
              </BlockState>
              <BlockState block={soil} skeleton={<FigureSkeleton />}>
                {(data) => <MeasuresContent data={data} yearPath={yearPath} />}
              </BlockState>
            </>
          ) : (
            // One message for both columns of the soil scores
            <div className="space-y-2 md:col-span-2">
              <BlockState block={soil} skeleton={null}>
                {() => null}
              </BlockState>
              <InlineLink to={`${yearPath}/indicators`}>Bekijk bodemindicatoren</InlineLink>
            </div>
          )}
          {mineralization && (
            <div className="space-y-2">
              {/* A div, because the badge is one too */}
              <div className="text-muted-foreground flex items-center gap-2 text-xs font-medium">
                <span>Mineralisatie</span>
                <LabsBadge />
              </div>
              <BlockState block={mineralization} skeleton={<FigureSkeleton bare />}>
                {(data) => <MineralizationContent data={data} yearPath={yearPath} />}
              </BlockState>
            </div>
          )}
        </div>
      </FieldDashboardTile>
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

// Usage norms

const NORM_STATUS_BAR: Record<NormStatus, string> = {
  within: "bg-primary",
  "almost-full": "bg-amber-500",
  exceeded: "bg-red-600",
}

function NormsContent({
  data,
  calendar,
  canWrite,
  yearPath,
}: {
  data: NormsBlockData
  calendar: string
  canWrite: boolean
  yearPath: string
}) {
  // Nothing applied yet: the whole room is the figure, not three zeros
  const nothingApplied = data.items.every((norm) => norm.used === 0)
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
      <div className="grid gap-6 sm:grid-cols-3">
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
      <p className="text-muted-foreground text-xs font-medium">{normLabel(norm)}</p>
      <p>
        <span className="text-2xl font-semibold tabular-nums">{formatKg(norm.limit)}</span>
        <span className="text-muted-foreground text-sm">{` ${norm.unit} ruimte`}</span>
      </p>
    </div>
  )
}

function NormUsage({ norm }: { norm: FarmNormUsage }) {
  const status = getNormStatus(norm)
  const share = norm.limit > 0 ? Math.min(norm.used / norm.limit, 1) : norm.used > 0 ? 1 : 0
  const room = norm.limit - norm.used
  const statusText =
    status === "exceeded"
      ? `${formatKg(-room)} ${norm.unit} boven de norm`
      : status === "almost-full"
        ? `Bijna vol, nog ${formatKg(room)} ${norm.unit}`
        : `Nog ${formatKg(room)} ${norm.unit} ruimte`
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium">{normLabel(norm)}</p>
      <p>
        <span className="text-2xl font-semibold tabular-nums">{formatKg(norm.used)}</span>
        <span className="text-muted-foreground text-sm">{` / ${formatKg(norm.limit)} ${norm.unit}`}</span>
      </p>
      <div
        role="img"
        aria-label={`${formatKg(norm.used)} van ${formatKg(norm.limit)} ${norm.unit} gebruikt`}
        className="bg-muted h-2 overflow-hidden rounded-full"
      >
        <div
          className={cn("h-full", NORM_STATUS_BAR[status])}
          style={{ width: `${share * 100}%` }}
        />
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

function AdviceContent({ data }: { data: AdviceBlockData }) {
  return (
    <div className="space-y-4">
      {data.nutrients.map((nutrient) => {
        const nothingApplied = nutrient.applied === 0
        return (
          <div key={nutrient.symbol} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">{nutrient.label}</span>
              <span
                key={nothingApplied ? "advice" : "applied"}
                className="text-muted-foreground tabular-nums"
              >
                {nothingApplied
                  ? `Advies ${formatKg(nutrient.advised)} ${nutrient.unit}`
                  : `${formatKg(nutrient.applied)} / ${formatKg(nutrient.advised)} ${nutrient.unit}`}
              </span>
            </div>
            <AdviceProgressBar current={nutrient.applied} target={nutrient.advised} />
            {/* With nothing applied, the difference is the advice itself */}
            {!nothingApplied && (
              <p className="text-muted-foreground text-xs tabular-nums">
                {`${formatSignedDifference(nutrient.applied - nutrient.advised)} ${nutrient.unit.replace(/^kg /, "")} ten opzichte van het advies`}
              </p>
            )}
          </div>
        )
      })}
      <p className="text-muted-foreground text-xs">
        {`Gemiddeld over ${plural(data.fieldsWithAdvice, "perceel", "percelen")} met een advies.`}
        {data.fieldsWithoutAdvice > 0 && (
          <span>{` ${plural(data.fieldsWithoutAdvice, "perceel heeft", "percelen hebben")} nog geen advies.`}</span>
        )}
      </p>
    </div>
  )
}

// Balances

function BalancesContent({ data, yearPath }: { data: BalancesBlockData; yearPath: string }) {
  const nitrogen = data.nitrogen
  const rows = [
    {
      key: "nitrogen",
      label: "Stikstof",
      href: `${yearPath}/balance/nitrogen`,
      value: nitrogen ? `${formatKg(nitrogen.balance)} kg N/ha` : null,
      note: nitrogen
        ? nitrogen.hasHarvests
          ? `Streefwaarde ${formatKg(nitrogen.target)} kg N/ha`
          : "Nog geen oogst vastgelegd: balans onvolledig"
        : null,
      over: nitrogen ? nitrogen.hasHarvests && nitrogen.balance > nitrogen.target : false,
      partial: nitrogen?.hasErrors ?? false,
    },
    {
      key: "organic-matter",
      label: "Organische stof",
      href: `${yearPath}/balance/organic-matter`,
      value: data.organicMatter ? `${formatKg(data.organicMatter.balance)} kg OS/ha` : null,
      note: data.organicMatter ? "Aanvoer min afbraak; positief is opbouw" : null,
      over: false,
      partial: data.organicMatter?.hasErrors ?? false,
    },
    {
      key: "phosphate",
      label: "Fosfaat",
      href: `${yearPath}/balance/phosphate`,
      value: data.phosphate ? `${formatKg(data.phosphate.balance)} kg P₂O₅/ha` : null,
      note: data.phosphate ? "Aanvoer min afvoer" : null,
      over: false,
      partial: data.phosphate?.hasErrors ?? false,
    },
  ]
  return (
    <div className="space-y-3">
      <ul className="divide-y">
        {rows.map((row) => (
          <li key={row.key}>
            <Link
              to={row.href}
              className="hover:bg-muted/50 focus-visible:ring-ring/50 -mx-2 flex items-baseline justify-between gap-3 rounded-md px-2 py-2.5 outline-none focus-visible:ring-[3px]"
            >
              <span className="text-sm font-medium">{row.label}</span>
              <span className="text-right">
                <span
                  key={row.value === null ? "none" : "value"}
                  className={cn(
                    "block text-sm tabular-nums",
                    row.value === null && "text-muted-foreground",
                    row.over && "font-medium text-amber-800",
                  )}
                >
                  {row.value ?? "Niet berekend"}
                </span>
                {(row.note || row.partial) && (
                  <span className="text-muted-foreground block text-xs">
                    {[row.note, row.partial ? "niet alle percelen tellen mee" : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {nitrogen?.hasHarvests && (
        <p className="text-muted-foreground text-xs">
          De streefwaarde is een richtwaarde voor het stikstofoverschot. Ze hangt af van
          landgebruik, grondsoort en grondwatertrap.
        </p>
      )}
    </div>
  )
}

// Soil

function SoilScoreContent({ data, yearPath }: { data: SoilBlockData; yearPath: string }) {
  const tiers = [
    { key: "green", count: data.tiers.green, label: "goed", score: 100 },
    { key: "yellow", count: data.tiers.yellow, label: "matig", score: 50 },
    { key: "red", count: data.tiers.red, label: "onvoldoende", score: 0 },
  ].filter((tier) => tier.count > 0)
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-xs font-medium">Bodemkwaliteit (BLN)</p>
      <p>
        <span
          className={cn(
            "text-2xl font-semibold tabular-nums",
            data.bln !== null && getScoreTextClass(data.bln),
          )}
        >
          {data.bln ?? "–"}
        </span>
        <span className="text-muted-foreground text-sm"> van 100</span>
      </p>
      <ul className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {tiers.map((tier) => (
          <li key={tier.key} className="flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", getScoreDotClass(tier.score))} />
            <span>{`${plural(tier.count, "perceel", "percelen")} ${tier.label}`}</span>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground text-xs">
        {`Gemiddeld over ${plural(data.scoredFields, "perceel", "percelen")}`}
        {data.unscoredFields > 0 && <span>{`; ${data.unscoredFields} zonder score`}</span>}
        <span>.</span>
      </p>
      <InlineLink to={`${yearPath}/indicators`} className="mt-auto">
        Bekijk bodemindicatoren
      </InlineLink>
    </div>
  )
}

function MeasuresContent({ data, yearPath }: { data: SoilBlockData; yearPath: string }) {
  const open = data.fieldsWithOpenMeasures
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-xs font-medium">Maatregelen</p>
      {open === null ? (
        <p key="unavailable" className="text-muted-foreground text-sm">
          De aanbevolen maatregelen konden niet worden geladen.
        </p>
      ) : (
        <p key="count">
          <span
            className={cn(
              "text-2xl font-semibold tabular-nums",
              open === 0 && "text-muted-foreground",
            )}
          >
            {open}
          </span>
          <span className="text-muted-foreground text-sm">
            {` ${open === 1 ? "perceel" : "percelen"} met open maatregelen`}
          </span>
        </p>
      )}
      <p className="text-muted-foreground text-xs">
        <span key={data.lowest ? "lowest" : "none"}>
          {data.lowest
            ? `Laagste score: ${data.lowest.name} (${data.lowest.score} van 100)`
            : "Geen indicator scoort onvoldoende"}
        </span>
      </p>
      <InlineLink to={`${yearPath}/measures`} className="mt-auto">
        Bekijk maatregelen
      </InlineLink>
    </div>
  )
}

function MineralizationContent({
  data,
  yearPath,
}: {
  data: MineralizationBlockData
  yearPath: string
}) {
  return (
    <div className="flex flex-col gap-2">
      {data.calculated === 0 ? (
        <p key="none" className="text-muted-foreground text-sm">
          Nog geen perceel berekend.
        </p>
      ) : (
        <p key="some">
          <span
            className={cn(
              "text-2xl font-semibold tabular-nums",
              data.needingAttention === 0 && "text-muted-foreground",
            )}
          >
            {data.needingAttention}
          </span>
          <span className="text-muted-foreground text-sm">
            {` van ${plural(data.calculated, "perceel", "percelen")} ${data.needingAttention === 1 ? "vraagt" : "vragen"} aandacht`}
          </span>
        </p>
      )}
      {(data.waitingForHarvest > 0 || data.failed > 0) && (
        <p className="text-muted-foreground text-xs">
          {[
            data.waitingForHarvest > 0
              ? `${plural(data.waitingForHarvest, "perceel wacht", "percelen wachten")} op een oogst`
              : null,
            data.failed > 0 ? `${plural(data.failed, "perceel", "percelen")} niet gelukt` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <InlineLink to={`${yearPath}/mineralization`} className="mt-auto">
        Bekijk mineralisatie
      </InlineLink>
    </div>
  )
}

// Reports

function ReportsRow({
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
  const state = reports.state
  // A user who may change the farm and has no plan yet is asked to make one
  const offerNewPlan = canWrite && state.status === "ready" && !state.data.latestPlan
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-medium">{`Bemestingsplan ${calendar}`}</p>
        <BlockState block={reports} skeleton={<Skeleton className="h-4 w-48" />}>
          {(data) => {
            const plan = data.latestPlan
            if (!plan) return <p className="text-muted-foreground text-sm">Nog niet gemaakt.</p>
            return (
              <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
                <span>{`Gemaakt op ${format(new Date(plan.b_report_date), "d MMMM yyyy", { locale: nl })}`}</span>
                {plan.status === "fresh" && <Badge variant="secondary">Actueel</Badge>}
                {plan.status === "expired" && (
                  <Badge variant="outline" className="border-amber-300 text-amber-800">
                    Verouderd
                  </Badge>
                )}
              </div>
            )
          }}
        </BlockState>
      </div>
      <NavLink to={reportsPath} className={buttonVariants({ variant: "outline", size: "sm" })}>
        <span key={offerNewPlan ? "new" : "view"}>
          {offerNewPlan ? `Maak bemestingsplan ${calendar}` : "Bekijk rapporten"}
        </span>
      </NavLink>
    </div>
  )
}

// Skeletons in the shape of the content

function ColumnsSkeleton({ columns }: { columns: number }) {
  return (
    <div className="grid gap-6 sm:grid-cols-3">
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

function FigureSkeleton({ bare = false }: { bare?: boolean }) {
  return (
    <div className="space-y-2">
      {!bare && <Skeleton className="h-3 w-24" />}
      <Skeleton className="h-7 w-20" />
      <Skeleton className="h-3 w-40" />
      <Skeleton className="h-4 w-32" />
    </div>
  )
}
