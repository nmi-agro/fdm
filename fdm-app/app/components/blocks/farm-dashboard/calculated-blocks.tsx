import type { ReactNode } from "react"
import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import { CircleAlert } from "lucide-react"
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
import {
  AdviceProgressBar,
  formatSignedDifference,
} from "~/components/blocks/nutrient-advice/progress-bar"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { type FarmNormUsage, getNormStatus, type NormStatus } from "~/lib/farm-attention"
import { getScoreDotClass, getScoreTextClass } from "~/lib/indicators"
import type { DashboardBlockState } from "./use-dashboard-block"

const formatKg = (value: number) => Math.round(value).toLocaleString("nl-NL")
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * Renders a block in its state: a skeleton in the shape of its content while it loads, a short
 * message when there is nothing to show or the calculation failed, otherwise its content.
 */
function BlockState<T>({
  state,
  skeleton,
  children,
}: {
  state: DashboardBlockState<T>
  skeleton: ReactNode
  children: (data: T) => ReactNode
}) {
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
      <p className="flex items-start gap-2 text-sm text-amber-800">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{state.message}</span>
      </p>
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
  norms: DashboardBlockState<NormsBlockData>
  advice: DashboardBlockState<AdviceBlockData>
  balances: DashboardBlockState<BalancesBlockData>
  soil: DashboardBlockState<SoilBlockData>
  /** `null` when the mineralization feature is off. */
  mineralization: DashboardBlockState<MineralizationBlockData> | null
  reports: DashboardBlockState<ReportsBlockData>
}) {
  const yearPath = `/farm/${b_id_farm}/${calendar}`
  return (
    <section aria-label={`Berekeningen ${calendar}`} className="space-y-6">
      <FieldDashboardSectionHeading title={`Berekeningen ${calendar}`} />
      <FieldDashboardTile
        title="Gebruiksruimte"
        detailHref={`${yearPath}/norms`}
        detailLabel="Bekijk gebruiksruimte"
      >
        <BlockState state={norms} skeleton={<ColumnsSkeleton columns={3} />}>
          {(data) => <NormsContent data={data} />}
        </BlockState>
      </FieldDashboardTile>

      <div className="grid gap-6 lg:grid-cols-2">
        <FieldDashboardTile
          title="Bemestingsadvies"
          detailHref={`${yearPath}/nutrient_advice`}
          detailLabel="Bekijk bemestingsadvies"
        >
          <BlockState state={advice} skeleton={<RowsSkeleton rows={3} bars />}>
            {(data) => <AdviceContent data={data} />}
          </BlockState>
        </FieldDashboardTile>
        <FieldDashboardTile
          title="Balansen"
          detailHref={`${yearPath}/balance`}
          detailLabel="Bekijk balansen"
        >
          <BlockState state={balances} skeleton={<RowsSkeleton rows={3} />}>
            {(data) => <BalancesContent data={data} yearPath={yearPath} />}
          </BlockState>
        </FieldDashboardTile>
      </div>

      <FieldDashboardTile
        title="Bodem"
        detailHref={`${yearPath}/indicators`}
        detailLabel="Bekijk bodemindicatoren"
      >
        <div className={cn("grid gap-6", mineralization ? "md:grid-cols-3" : "md:grid-cols-2")}>
          {soil.status === "loading" || soil.status === "ready" ? (
            <>
              <BlockState state={soil} skeleton={<FigureSkeleton />}>
                {(data) => <SoilScoreContent data={data} />}
              </BlockState>
              <BlockState state={soil} skeleton={<FigureSkeleton />}>
                {(data) => <MeasuresContent data={data} yearPath={yearPath} />}
              </BlockState>
            </>
          ) : (
            // One message for both columns of the soil scores
            <div className="md:col-span-2">
              <BlockState state={soil} skeleton={null}>
                {() => null}
              </BlockState>
            </div>
          )}
          {mineralization && (
            <div className="space-y-2">
              <p className="text-muted-foreground flex items-center gap-2 text-xs font-medium">
                <span>Mineralisatie</span>
                <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                  Labs
                </Badge>
              </p>
              <BlockState state={mineralization} skeleton={<FigureSkeleton bare />}>
                {(data) => <MineralizationContent data={data} yearPath={yearPath} />}
              </BlockState>
            </div>
          )}
        </div>
      </FieldDashboardTile>

      <ReportsRow b_id_farm={b_id_farm} calendar={calendar} canWrite={canWrite} reports={reports} />
    </section>
  )
}

// Usage norms

const NORM_STATUS_BAR: Record<NormStatus, string> = {
  within: "bg-primary",
  "almost-full": "bg-amber-500",
  exceeded: "bg-red-600",
}

function NormsContent({ data }: { data: NormsBlockData }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-6 sm:grid-cols-3">
        {data.items.map((norm) => (
          <NormUsage key={norm.key} norm={norm} />
        ))}
      </div>
      {data.fieldsNotCounted > 0 && (
        <p className="text-muted-foreground text-xs">
          {`${plural(data.fieldsNotCounted, "perceel telt", "percelen tellen")} niet mee: de gebruiksruimte kon er niet voor worden berekend.`}
        </p>
      )}
    </div>
  )
}

function NormUsage({ norm }: { norm: FarmNormUsage }) {
  const status = getNormStatus(norm)
  const share = norm.limit > 0 ? Math.min(norm.used / norm.limit, 1) : norm.used > 0 ? 1 : 0
  const room = norm.limit - norm.used
  const label = norm.label.charAt(0).toUpperCase() + norm.label.slice(1)
  const statusText =
    status === "exceeded"
      ? `${formatKg(-room)} ${norm.unit} boven de norm`
      : status === "almost-full"
        ? `Bijna vol, nog ${formatKg(room)} ${norm.unit}`
        : `Nog ${formatKg(room)} ${norm.unit} ruimte`
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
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
      {data.nutrients.map((nutrient) => (
        <div key={nutrient.symbol} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{nutrient.label}</span>
            <span className="text-muted-foreground tabular-nums">
              {`${formatKg(nutrient.applied)} / ${formatKg(nutrient.advised)} ${nutrient.unit}`}
            </span>
          </div>
          <AdviceProgressBar current={nutrient.applied} target={nutrient.advised} />
          <p className="text-muted-foreground text-xs tabular-nums">
            {`${formatSignedDifference(nutrient.applied - nutrient.advised)}/ha ten opzichte van het advies`}
          </p>
        </div>
      ))}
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
      note: nitrogen ? `Streefwaarde ${formatKg(nitrogen.target)} kg N/ha` : null,
      over: nitrogen ? nitrogen.hasHarvests && nitrogen.balance > nitrogen.target : false,
      partial: nitrogen?.hasErrors ?? false,
    },
    {
      key: "organic-matter",
      label: "Organische stof",
      href: `${yearPath}/balance/organic-matter`,
      value: data.organicMatter ? `${formatKg(data.organicMatter.balance)} kg OS/ha` : null,
      note: null,
      over: false,
      partial: data.organicMatter?.hasErrors ?? false,
    },
    {
      key: "phosphate",
      label: "Fosfaat",
      href: `${yearPath}/balance/phosphate`,
      value: data.phosphate ? `${formatKg(data.phosphate.balance)} kg P₂O₅/ha` : null,
      note: null,
      over: false,
      partial: data.phosphate?.hasErrors ?? false,
    },
  ]
  return (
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
  )
}

// Soil

function SoilScoreContent({ data }: { data: SoilBlockData }) {
  const tiers = [
    { key: "green", count: data.tiers.green, label: "goed", score: 100 },
    { key: "yellow", count: data.tiers.yellow, label: "matig", score: 50 },
    { key: "red", count: data.tiers.red, label: "onvoldoende", score: 0 },
  ].filter((tier) => tier.count > 0)
  return (
    <div className="space-y-2">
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
        <span className="text-muted-foreground text-sm"> / 100</span>
      </p>
      <ul className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {tiers.map((tier) => (
          <li key={tier.key} className="flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", getScoreDotClass(tier.score))} />
            <span>{`${plural(tier.count, "perceel", "percelen")} ${tier.label}`}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function MeasuresContent({ data, yearPath }: { data: SoilBlockData; yearPath: string }) {
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium">Maatregelen</p>
      {data.lowest ? (
        <p className="text-sm">
          <span className="font-medium">{data.lowest.name}</span>
          <span className="text-muted-foreground">{` scoort het laagst (${data.lowest.score}).`}</span>
        </p>
      ) : (
        <p className="text-muted-foreground text-sm">Geen indicator scoort onvoldoende.</p>
      )}
      {data.fieldsWithOpenMeasures !== null && data.fieldsWithOpenMeasures > 0 && (
        <p className="text-sm">
          {`Voor ${plural(data.fieldsWithOpenMeasures, "perceel staan", "percelen staan")} aanbevolen maatregelen open.`}
        </p>
      )}
      <NavLink
        to={`${yearPath}/measures`}
        className="text-primary inline-block text-sm font-medium underline-offset-4 hover:underline"
      >
        Bekijk maatregelen
      </NavLink>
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
    <div className="space-y-2">
      <p>
        <span className="text-2xl font-semibold tabular-nums">{data.needingAttention}</span>
        <span className="text-muted-foreground text-sm">
          {` van ${data.calculated} ${data.calculated === 1 ? "perceel vraagt" : "percelen vragen"} aandacht`}
        </span>
      </p>
      {(data.waitingForHarvest > 0 || data.failed > 0) && (
        <p className="text-muted-foreground text-xs">
          {[
            data.waitingForHarvest > 0 ? `${data.waitingForHarvest} wachten op een oogst` : null,
            data.failed > 0 ? `${data.failed} niet gelukt` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <NavLink
        to={`${yearPath}/mineralization`}
        className="text-primary inline-block text-sm font-medium underline-offset-4 hover:underline"
      >
        Bekijk mineralisatie
      </NavLink>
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
  reports: DashboardBlockState<ReportsBlockData>
}) {
  const reportsPath = `/farm/${b_id_farm}/reports`
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-medium">{`Bemestingsplan ${calendar}`}</p>
        <BlockState state={reports} skeleton={<Skeleton className="h-4 w-48" />}>
          {(data) => {
            const plan = data.latestPlan
            if (!plan) return <p className="text-muted-foreground text-sm">Nog niet gemaakt.</p>
            return (
              <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
                <span>{`Gemaakt op ${format(new Date(plan.b_report_date), "d MMMM yyyy", { locale: nl })}`}</span>
                {plan.status === "fresh" && <Badge variant="secondary">Actueel</Badge>}
                {plan.status === "expired" && (
                  <Badge variant="outline" className="border-amber-300 text-amber-800">
                    Verouderd
                  </Badge>
                )}
              </p>
            )
          }}
        </BlockState>
      </div>
      <NavLink to={reportsPath} className={buttonVariants({ variant: "outline", size: "sm" })}>
        <span key={canWrite ? "write" : "read"}>
          {canWrite ? "Naar rapporten" : "Bekijk rapporten"}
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
    </div>
  )
}
