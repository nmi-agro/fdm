import { cn } from "cn"
import { format } from "date-fns"
import { nl } from "date-fns/locale"
import {
  Calculator,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  ClipboardList,
  Droplets,
  Layers,
  Microscope,
  MoveRight,
  Sparkles,
  Sprout,
  TriangleAlert,
  User,
} from "lucide-react"
import { lazy, type ReactNode, Suspense } from "react"
import { Await, Link } from "react-router"
import {
  PHOSPHATE_VERDICT_STYLE,
  PHOSPHATE_VERDICT_TEXT,
} from "~/components/blocks/balance/phosphate-format"
import { CultivationAvailabilityWarning } from "~/components/blocks/cultivation/availability-warning"
import { CultivationSuggestionStatusBanner } from "~/components/blocks/cultivation/suggestion"
import { InfoTip } from "~/components/blocks/fertilizer-applications/bulk/info-tip"
import { ScoreBadge } from "~/components/blocks/indicators/score-badge"
import { NormProgressBar } from "~/components/blocks/norms/progress-bar"
import { AdviceProgressBar } from "~/components/blocks/nutrient-advice/progress-bar"
import { BCS_COLOR_CLASSES, BCS_SCORE_DOT } from "~/components/blocks/soil-visual/bcs-color-utils"
import { BcsScoreCard } from "~/components/blocks/soil-visual/bcs-score-card"
import { getCultivationColor } from "~/components/custom/cultivation-colors"
import { PdfViewerDialogContent, ViewPdfButton } from "~/components/custom/pdf-viewer"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
import { Separator } from "~/components/ui/separator"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip"
import { getTimeframe, isSupportedYear } from "~/lib/calendar"
import { getFieldAvailability } from "~/lib/field-availability"
import { getScoreDotClass, getScoreTextClass } from "~/lib/indicators"
import { Dialog, DialogTrigger } from "../../ui/dialog"
import {
  FieldDashboardTile,
  FieldDashboardTileEmpty,
  FieldDashboardTileError,
  FieldDashboardTileSkeleton,
} from "./tile"
import {
  type AsyncTileResult,
  type FieldDashboardCultivationHistoryEntry,
  type FieldDashboardTileProps,
} from "./types"

// Lazy-loaded: keeps the (large) maplibre-gl bundle out of the initial JS
// payload for every dashboard tile that isn't the map, and avoids SSR issues
// with maplibre-gl, matching the pattern used by the other atlas/map routes.
const FieldDashboardMap = lazy(() => import("./dashboard-map"))

function formatDateLabel(value: Date | string | null | undefined, fallback = "Onbekend") {
  if (!value) return fallback
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return fallback
  return format(date, "d MMM yyyy", { locale: nl })
}

function formatNumberLabel(value: number | null | undefined, unit?: string) {
  if (value == null || !Number.isFinite(value)) return "Onbekend"
  const rounded = Math.round(value * 10) / 10
  return unit ? `${rounded.toLocaleString("nl-NL")} ${unit}` : rounded.toLocaleString("nl-NL")
}

function soilSourceIcon(source: string | null) {
  if (source === "calculated") return Calculator
  if (source === "nl-other-nmi") return Sparkles
  if (source && source !== "other") return Microscope
  return User
}

function renderAsyncState<T>(
  title: string,
  detailHref: string,
  result: AsyncTileResult<T>,
  renderer: (data: T) => ReactNode,
) {
  if (result.status === "ready") {
    return renderer(result.data)
  }

  if (result.status === "empty" || result.status === "unavailable") {
    return (
      <FieldDashboardTile
        title={title}
        detailHref={detailHref}
        statusBadge={
          result.status === "unavailable" ? (
            <span className="text-muted-foreground text-xs font-medium">Niet beschikbaar</span>
          ) : undefined
        }
      >
        <p className="text-muted-foreground text-sm leading-relaxed">{result.message}</p>
      </FieldDashboardTile>
    )
  }

  return <FieldDashboardTileError title={title} detailHref={detailHref} message={result.message} />
}

export function FieldDashboardMapTile({ dashboard, tile }: FieldDashboardTileProps) {
  const fieldFeatures = dashboard.farmFieldsGeoJson.features

  if (fieldFeatures.length === 0) {
    return (
      <FieldDashboardTile
        title={tile.title}
        detailHref={tile.detailHref}
        detailLabel="Bekijk in atlas"
      >
        <div className="space-y-4">
          <div className="bg-muted/40 flex min-h-72 items-center justify-center rounded-lg border border-dashed p-6 text-center">
            <div className="space-y-2">
              <p className="font-medium">Kaart niet beschikbaar</p>
              <p className="text-muted-foreground text-sm">
                Voor dit perceel is nog geen geometrie beschikbaar. De perceelgegevens hieronder
                blijven wel beschikbaar.
              </p>
            </div>
          </div>
        </div>
      </FieldDashboardTile>
    )
  }

  return (
    <FieldDashboardTile
      title={tile.title}
      detailHref={tile.detailHref}
      detailLabel="Bekijk in atlas"
      contentClassName="space-y-4"
    >
      <Suspense fallback={<div className="bg-muted/40 h-72 animate-pulse rounded-lg border" />}>
        <Await
          resolve={dashboard.asyncInsights.fieldCultivationColors}
          errorElement={<FieldDashboardMap dashboard={dashboard} fieldCroprotationById={{}} />}
        >
          {(fieldCroprotationById) => (
            <FieldDashboardMap
              dashboard={dashboard}
              fieldCroprotationById={fieldCroprotationById}
            />
          )}
        </Await>
      </Suspense>
    </FieldDashboardTile>
  )
}

export function FieldDashboardIdentityTile({ dashboard, tile }: FieldDashboardTileProps) {
  const ownershipLabel =
    dashboard.acquiringMethodOptions.find(
      (option) => option.value === dashboard.field.b_acquiring_method,
    )?.label ?? "Onbekend"
  const inUseLabel = dashboard.field.b_start
    ? `${formatDateLabel(dashboard.field.b_start)} – ${
        dashboard.field.b_end ? formatDateLabel(dashboard.field.b_end) : "heden"
      }`
    : "Onbekend"

  return (
    <FieldDashboardTile
      title={tile.title}
      detailHref={tile.detailHref}
      detailLabel={dashboard.fieldWritePermission ? "Bewerk gegevens" : "Bekijk gegevens"}
    >
      <div className="space-y-6">
        <div>
          <p className="text-xl font-semibold break-words">{dashboard.field.b_name}</p>
          <p className="text-muted-foreground text-sm">
            Overzicht van de belangrijkste perceelsgegevens.
          </p>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground text-xs hyphens-auto uppercase">Oppervlakte</dt>
            <dd className="mt-1 text-sm font-medium">
              {dashboard.field.b_area != null && Number.isFinite(dashboard.field.b_area)
                ? `${dashboard.field.b_area.toFixed(1).replace(".", ",")} ha`
                : "Onbekend"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs hyphens-auto uppercase">
              Eigendom / pacht
            </dt>
            <dd className="mt-1 text-sm font-medium">{ownershipLabel}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs hyphens-auto uppercase">In gebruik</dt>
            <dd className="mt-1 text-sm font-medium">{inUseLabel}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs hyphens-auto uppercase">Bufferstrook</dt>
            <dd className="mt-1 text-sm font-medium">
              {dashboard.field.b_bufferstrip ? "Ja" : "Nee"}
            </dd>
          </div>
        </dl>
      </div>
    </FieldDashboardTile>
  )
}

export function FieldDashboardCurrentCultivationTile({ dashboard, tile }: FieldDashboardTileProps) {
  const activeCultivation = dashboard.cultivation.active

  // The suggestion lookup calls the NMI API and must never block the rest of this tile (which
  // renders synchronously) — resolved separately via <Await>, same pattern as the other
  // NMI-backed tiles (cultivation history, bln, etc.).
  const suggestionBanner = (
    <Suspense fallback={null}>
      <Await resolve={dashboard.asyncInsights.cultivationSuggestion} errorElement={null}>
        {(result) => (
          <CultivationSuggestionStatusBanner
            b_id_farm={dashboard.b_id_farm}
            calendar={dashboard.calendar}
            b_id={dashboard.b_id}
            result={result}
            canWrite={dashboard.fieldWritePermission}
          />
        )}
      </Await>
    </Suspense>
  )

  if (!activeCultivation) {
    return (
      <div className="space-y-3">
        <FieldDashboardTileEmpty
          title={tile.title}
          detailHref={tile.detailHref}
          icon={Sprout}
          emptyTitle="Nog geen gewas voor dit jaar"
          emptyDescription="Registreer een teelt om oogsten, bemesting en bodeminformatie in context te zien."
          action={
            dashboard.fieldWritePermission
              ? {
                  href: tile.detailHref,
                  label: "Gewas toevoegen",
                }
              : undefined
          }
        />
        {suggestionBanner}
      </div>
    )
  }

  const latestHarvest = activeCultivation.harvests[0]
  const harvestTermPlural = activeCultivation.harvestTermPlural
  const harvestDateTerm = activeCultivation.harvestDateTerm
  const isSingleHarvest = activeCultivation.b_lu_harvestable === "once"

  return (
    <FieldDashboardTile title={tile.title} detailHref={tile.detailHref}>
      <div className="space-y-4">
        {suggestionBanner}
        <div>
          <p className="text-xl font-semibold break-words">{activeCultivation.name}</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Gestart op {formatDateLabel(activeCultivation.startDate)}.
          </p>
        </div>
        <Suspense fallback={null}>
          <Await resolve={dashboard.asyncInsights.showAvailabilityYearWarning} errorElement={<></>}>
            {(availabilityResult) => <CultivationAvailabilityWarning result={availabilityResult} />}
          </Await>
        </Suspense>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border p-3">
            <p className="text-muted-foreground text-xs hyphens-auto uppercase">Teeltperiode</p>
            <p className="mt-1 text-sm font-medium">
              {formatDateLabel(activeCultivation.startDate)} –{" "}
              {formatDateLabel(activeCultivation.endDate, "Lopend")}
            </p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-muted-foreground text-xs capitalize uppercase">
              {isSingleHarvest ? harvestTermPlural.replace(/en$/, "") : harvestTermPlural}
            </p>
            <p className="mt-1 text-sm font-medium">
              {activeCultivation.harvests.length === 0
                ? `Nog geen ${harvestTermPlural} geregistreerd`
                : isSingleHarvest
                  ? "Vastgelegd"
                  : `${activeCultivation.harvests.length} geregistreerd`}
            </p>
          </div>
        </div>
        {latestHarvest ? (
          <div className="rounded-lg border p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-muted-foreground text-xs hyphens-auto uppercase">
                  {harvestDateTerm}
                </p>
                <p className="mt-1 text-sm font-medium">{formatDateLabel(latestHarvest.date)}</p>
              </div>
              <Link
                to={latestHarvest.detailHref}
                className={buttonVariants({ variant: "ghost", size: "sm" })}
                data-slot="button"
              >
                Bekijken
                <MoveRight className="size-4" />
              </Link>
            </div>
            {latestHarvest.metrics.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {latestHarvest.metrics.map((metric) => (
                  <div key={metric.label}>
                    <p className="text-muted-foreground text-xs">{metric.label}</p>
                    <p className="text-sm font-semibold">{metric.value}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground mt-4 text-sm">
                Nog geen opbrengst of gehaltes vastgelegd voor deze{" "}
                {activeCultivation.harvestTermPlural.replace(/en$/, "")}.
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed p-4">
            <p className="text-sm font-medium">Nog geen {harvestTermPlural} geregistreerd</p>
            <p className="text-muted-foreground mt-1 text-sm">
              Voeg een {harvestTermPlural.replace(/en$/, "")} toe om opbrengst en gehaltes hier te
              tonen.
            </p>
          </div>
        )}
      </div>
    </FieldDashboardTile>
  )
}

export function FieldDashboardCultivationHistoryTile({ dashboard, tile }: FieldDashboardTileProps) {
  return (
    <Suspense
      fallback={<FieldDashboardTileSkeleton title={tile.title} detailHref={tile.detailHref} />}
    >
      <Await
        resolve={dashboard.asyncInsights.cultivationHistory}
        errorElement={<FieldDashboardTileError title={tile.title} detailHref={tile.detailHref} />}
      >
        {(result) =>
          renderAsyncState(tile.title, tile.detailHref, result, (history) =>
            history.length === 0 ? (
              <FieldDashboardTileEmpty
                title={tile.title}
                detailHref={tile.detailHref}
                emptyTitle="Nog geen teelthistorie"
                emptyDescription="Zodra er gewassen zijn geregistreerd, verschijnt hier een compact overzicht van de jaren op dit perceel."
              />
            ) : (
              <FieldDashboardTile title={tile.title} detailHref={tile.detailHref}>
                <FieldDashboardCultivationHistoryList
                  history={history}
                  selectedYear={dashboard.calendar}
                  b_id_farm={dashboard.b_id_farm}
                  b_id={dashboard.b_id}
                  field={dashboard.field}
                />
              </FieldDashboardTile>
            ),
          )
        }
      </Await>
    </Suspense>
  )
}

function FieldDashboardCultivationHistoryList({
  history,
  selectedYear,
  b_id_farm,
  b_id,
  field,
}: {
  history: FieldDashboardCultivationHistoryEntry[]
  selectedYear: string
  b_id_farm: string
  b_id: string
  field: { b_start: Date | string | null; b_end: Date | string | null }
}) {
  const selectedYearNumber = Number(selectedYear)

  return (
    <div className="max-h-80 overflow-y-auto pr-2">
      <div className="relative pl-1">
        {history.map((entry, index) => {
          const isSelectedYear = entry.year === selectedYearNumber
          // A year with a cultivation registered in the app opens this field in that year, but only
          // when the field is in use that year: a cultivation can start before the field does.
          // BRP years have no field in the app, so they are shown without a link.
          const yearHref =
            entry.source === "fdm" &&
            !isSelectedYear &&
            isSupportedYear(entry.year) &&
            getFieldAvailability(field, getTimeframe({ calendar: String(entry.year) })) === null
              ? `/farm/${b_id_farm}/${entry.year}/field/${b_id}`
              : undefined
          const rowClassName = "flex min-w-0 flex-1 items-start space-x-4"

          const row = (
            <>
              {/* Dot */}
              <div className="bg-background relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-full transition-all"
                  style={{
                    backgroundColor: getCultivationColor(entry.b_lu_croprotation),
                    opacity: 0.2,
                  }}
                />
                {isSelectedYear ? (
                  <span
                    className="motion-safe:animate-ping-slow absolute h-3 w-3 rounded-full motion-reduce:hidden"
                    style={{ backgroundColor: getCultivationColor(entry.b_lu_croprotation) }}
                    aria-hidden="true"
                  />
                ) : null}
                <div
                  className="absolute h-3 w-3 rounded-full shadow-sm"
                  style={{ backgroundColor: getCultivationColor(entry.b_lu_croprotation) }}
                />
              </div>

              {/* Content */}
              <div className="min-w-0 flex-1 py-1">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={cn(
                      "truncate font-semibold",
                      yearHref && "underline-offset-2 group-hover/row:underline",
                    )}
                  >
                    {entry.b_lu_name ?? "Onbekend gewas"}
                  </p>
                  <Badge variant="secondary" className="shrink-0">
                    {entry.source === "nmi" ? "BRP" : "Ingevuld"}
                  </Badge>
                </div>
                <span className="text-muted-foreground/70 mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold tabular-nums">
                  {entry.year}
                  {entry.b_lu_rest_oravib && (
                    <>
                      <span className="text-muted-foreground/50 text-[10px]">•</span>
                      <span className="text-[10px] font-bold tracking-widest text-green-600 uppercase dark:text-green-400">
                        Rustgewas
                      </span>
                    </>
                  )}
                  {isSelectedYear ? (
                    <span className="text-primary/70 font-semibold normal-case">
                      · geselecteerd
                    </span>
                  ) : null}
                </span>
                {yearHref ? (
                  <span className="sr-only">Bekijk dit perceel in {entry.year}</span>
                ) : null}
              </div>
            </>
          )

          return (
            <div
              key={`${entry.year}-${entry.b_lu_catalogue}`}
              className="group relative flex items-start pb-6 last:pb-0"
            >
              {/* Timeline line */}
              {index !== history.length - 1 && (
                <div
                  className={cn(
                    "bg-border absolute top-10 left-4.75 h-full w-0.5 transition-colors",
                    yearHref && "group-hover:bg-primary/30",
                  )}
                />
              )}

              {yearHref ? (
                <Link
                  to={yearHref}
                  className={cn(
                    rowClassName,
                    "group/row focus-visible:ring-ring -m-1 rounded-md p-1 outline-none focus-visible:ring-2 focus-visible:ring-inset",
                  )}
                >
                  {row}
                </Link>
              ) : (
                <div className={rowClassName}>{row}</div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function FieldDashboardFertilizerApplicationsTile({
  dashboard,
  tile,
}: FieldDashboardTileProps) {
  if (dashboard.fertilizer.applicationCount === 0) {
    return (
      <FieldDashboardTileEmpty
        title={tile.title}
        detailHref={tile.detailHref}
        emptyTitle="Nog geen bemesting geregistreerd"
        emptyDescription="Voeg meststoffen toe om de giften en gebruiksruimte hier te volgen."
        action={
          dashboard.fieldWritePermission
            ? { href: tile.detailHref, label: "Bemesting toevoegen" }
            : undefined
        }
      />
    )
  }

  return (
    <FieldDashboardTile title={tile.title} detailHref={tile.detailHref}>
      <div className="space-y-4">
        <div>
          <p className="text-3xl font-semibold">{dashboard.fertilizer.applicationCount}</p>
          <p className="text-muted-foreground text-sm">
            bemestingen · laatste op {formatDateLabel(dashboard.fertilizer.lastApplicationDate)}
          </p>
        </div>
        <Separator />
        <div className="space-y-3">
          {dashboard.fertilizer.applications.slice(0, 4).map((application) => (
            <div
              key={application.p_app_id}
              className="flex items-start justify-between gap-3 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{application.p_name}</p>
                <p className="text-muted-foreground">{formatDateLabel(application.date)}</p>
              </div>
              <p className="shrink-0 font-semibold">
                {formatNumberLabel(application.amount, application.unit)}
              </p>
            </div>
          ))}
          {dashboard.fertilizer.applications.length > 4 ? (
            <p className="text-muted-foreground text-xs">
              + {dashboard.fertilizer.applications.length - 4} meer
            </p>
          ) : null}
        </div>
      </div>
    </FieldDashboardTile>
  )
}

export function FieldDashboardNutrientAdviceTile({ dashboard, tile }: FieldDashboardTileProps) {
  return (
    <Suspense
      fallback={<FieldDashboardTileSkeleton title={tile.title} detailHref={tile.detailHref} />}
    >
      <Await
        resolve={dashboard.asyncInsights.fertilizer}
        errorElement={<FieldDashboardTileError title={tile.title} detailHref={tile.detailHref} />}
      >
        {(result) =>
          renderAsyncState(tile.title, tile.detailHref, result.advice, (data) => (
            <FieldDashboardTile title={tile.title} detailHref={tile.detailHref}>
              <div className="space-y-4">
                {data.items.map((item) => (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-muted-foreground text-xs hyphens-auto uppercase">
                        {item.label}
                      </p>
                      <p className="text-sm font-semibold">
                        {Math.round(item.current)} / {Math.round(item.target)} {item.unit}
                      </p>
                    </div>
                    <AdviceProgressBar current={item.current} target={item.target} />
                  </div>
                ))}
              </div>
            </FieldDashboardTile>
          ))
        }
      </Await>
    </Suspense>
  )
}

export function FieldDashboardNormsTile({ dashboard, tile }: FieldDashboardTileProps) {
  return (
    <Suspense
      fallback={<FieldDashboardTileSkeleton title={tile.title} detailHref={tile.detailHref} />}
    >
      <Await
        resolve={dashboard.asyncInsights.fertilizer}
        errorElement={<FieldDashboardTileError title={tile.title} detailHref={tile.detailHref} />}
      >
        {(result) =>
          renderAsyncState(tile.title, tile.detailHref, result.norms, (data) => (
            <FieldDashboardTile title={tile.title} detailHref={tile.detailHref}>
              <div className="space-y-4">
                {data.items.map((item) => (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-muted-foreground text-xs hyphens-auto uppercase">
                        {item.label}
                      </p>
                      <p className="text-sm font-semibold">
                        {Math.round(item.used)} / {Math.round(item.limit)} {item.unit}
                      </p>
                    </div>
                    <NormProgressBar used={item.used} limit={item.limit} />
                  </div>
                ))}
              </div>
            </FieldDashboardTile>
          ))
        }
      </Await>
    </Suspense>
  )
}

export function FieldDashboardNitrogenBalanceTile({ dashboard, tile }: FieldDashboardTileProps) {
  return (
    <Suspense
      fallback={<FieldDashboardTileSkeleton title={tile.title} detailHref={tile.detailHref} />}
    >
      <Await
        resolve={dashboard.asyncInsights.nitrogenBalance}
        errorElement={<FieldDashboardTileError title={tile.title} detailHref={tile.detailHref} />}
      >
        {(result) =>
          renderAsyncState(tile.title, tile.detailHref, result, (data) => (
            <FieldDashboardTile
              title={tile.title}
              detailHref={tile.detailHref}
              statusBadge={
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium",
                    data.balance <= data.target
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400"
                      : "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
                  )}
                >
                  {data.balance <= data.target ? (
                    <>
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      <span>Onder streefwaarde</span>
                    </>
                  ) : (
                    <>
                      <CircleAlert className="size-3.5" aria-hidden="true" />
                      <span>Boven streefwaarde</span>
                    </>
                  )}
                </span>
              }
            >
              <div className="space-y-4">
                <div>
                  <p className="text-3xl font-semibold">
                    {Math.round(data.balance)} / {Math.round(data.target)}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    Overschot / streefwaarde · {data.unit}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border p-3">
                    <p className="text-muted-foreground text-xs hyphens-auto uppercase">Aanvoer</p>
                    <p className="mt-1 text-sm font-semibold">
                      {formatNumberLabel(data.supply, data.unit)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-muted-foreground text-xs hyphens-auto uppercase">Afvoer</p>
                    <p className="mt-1 text-sm font-semibold">
                      {formatNumberLabel(data.removal, data.unit)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-muted-foreground text-xs hyphens-auto uppercase">
                      Ammoniakemissie
                    </p>
                    <p className="mt-1 text-sm font-semibold">
                      {formatNumberLabel(data.emissionAmmonia, data.unit)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-muted-foreground text-xs hyphens-auto uppercase">
                      Nitraatuitspoeling
                    </p>
                    <p className="mt-1 text-sm font-semibold">
                      {formatNumberLabel(data.emissionNitrate, data.unit)}
                    </p>
                  </div>
                </div>
              </div>
            </FieldDashboardTile>
          ))
        }
      </Await>
    </Suspense>
  )
}

export function FieldDashboardOrganicMatterBalanceTile({
  dashboard,
  tile,
}: FieldDashboardTileProps) {
  return (
    <Suspense
      fallback={<FieldDashboardTileSkeleton title={tile.title} detailHref={tile.detailHref} />}
    >
      <Await
        resolve={dashboard.asyncInsights.organicMatterBalance}
        errorElement={<FieldDashboardTileError title={tile.title} detailHref={tile.detailHref} />}
      >
        {(result) =>
          renderAsyncState(tile.title, tile.detailHref, result, (data) => (
            <FieldDashboardTile
              title={tile.title}
              detailHref={tile.detailHref}
              statusBadge={
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium",
                    data.balance > 0
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400"
                      : "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
                  )}
                >
                  {data.balance > 0 ? (
                    <>
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      <span>Positief</span>
                    </>
                  ) : (
                    <>
                      <CircleAlert className="size-3.5" aria-hidden="true" />
                      <span>Negatief</span>
                    </>
                  )}
                </span>
              }
            >
              <div className="space-y-4">
                <div>
                  <p className="text-3xl font-semibold">{Math.round(data.balance)}</p>
                  <p className="text-muted-foreground text-sm">Balans · {data.unit}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border p-3">
                    <p className="text-muted-foreground text-xs hyphens-auto uppercase">Aanvoer</p>
                    <p className="mt-1 text-sm font-semibold">
                      {formatNumberLabel(data.supply, data.unit)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-muted-foreground text-xs hyphens-auto uppercase">Afbraak</p>
                    <p className="mt-1 text-sm font-semibold">
                      {formatNumberLabel(data.degradation, data.unit)}
                    </p>
                  </div>
                </div>
              </div>
            </FieldDashboardTile>
          ))
        }
      </Await>
    </Suspense>
  )
}

/**
 * Phosphate balance tile: the saldo, the verdict and aim of the soil phosphorus status, the PSD now and its threshold, the
 * years until the threshold is crossed (as a class) and whether the PSD is measured or estimated.
 */
export function FieldDashboardPhosphateBalanceTile({ dashboard, tile }: FieldDashboardTileProps) {
  return (
    <Suspense
      fallback={<FieldDashboardTileSkeleton title={tile.title} detailHref={tile.detailHref} />}
    >
      <Await
        resolve={dashboard.asyncInsights.phosphateBalance}
        errorElement={<FieldDashboardTileError title={tile.title} detailHref={tile.detailHref} />}
      >
        {(result) =>
          renderAsyncState(tile.title, tile.detailHref, result, (data) => {
            const { Icon: BadgeIcon, pill } = PHOSPHATE_VERDICT_STYLE[data.status]
            const badgeText = PHOSPHATE_VERDICT_TEXT[data.status]
            return (
              <FieldDashboardTile
                title={tile.title}
                detailHref={tile.detailHref}
                statusBadge={
                  // The meaning of the verdict opens on hover, keyboard focus and tap
                  <InfoTip content={`${badgeText.description}.`} className="max-w-xs">
                    <button
                      type="button"
                      className={cn(
                        "focus-visible:ring-ring/50 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium outline-none focus-visible:ring-[3px]",
                        pill,
                      )}
                    >
                      <BadgeIcon className="size-3.5" aria-hidden="true" />
                      <span>{badgeText.label}</span>
                    </button>
                  </InfoTip>
                }
              >
                <div className="space-y-4">
                  <div>
                    <p className="text-3xl font-semibold">{Math.round(data.balance)}</p>
                    <p className="text-muted-foreground text-sm">Balans in {data.unit}</p>
                    <p className="text-muted-foreground text-sm">{data.aim}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border p-3">
                      <p className="text-muted-foreground text-xs hyphens-auto uppercase">
                        Verzadiging (PSD)
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {data.psd === null ? "–" : `${Math.round(data.psd)} %`}
                        {data.threshold === null ? "" : ` / grens ${Math.round(data.threshold)} %`}
                      </p>
                      {data.psdSource ? (
                        <p className="text-muted-foreground text-xs">{data.psdSource}</p>
                      ) : null}
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-muted-foreground text-xs hyphens-auto uppercase">
                        {data.years?.label ?? "Grens"}
                      </p>
                      <p className="mt-1 text-sm font-semibold">{data.years?.value ?? "–"}</p>
                    </div>
                  </div>
                </div>
              </FieldDashboardTile>
            )
          })
        }
      </Await>
    </Suspense>
  )
}

export function FieldDashboardSoilParametersTile({ dashboard, tile }: FieldDashboardTileProps) {
  if (dashboard.soil.parameterCards.length === 0) {
    return (
      <FieldDashboardTileEmpty
        title={tile.title}
        detailHref={tile.detailHref}
        icon={Microscope}
        emptyTitle="Nog geen bodemanalyse"
        emptyDescription="Voeg een analyse toe om bodemtype, organische stof en pH in één oogopslag te zien."
        action={
          dashboard.fieldWritePermission
            ? { href: tile.detailHref, label: "Bodemanalyse toevoegen" }
            : undefined
        }
      />
    )
  }

  return (
    <FieldDashboardTile title={tile.title} detailHref={tile.detailHref}>
      <div className="grid gap-4 sm:grid-cols-2">
        {dashboard.soil.parameterCards.map((card) => {
          const Icon = soilSourceIcon(card.source)
          const valueLabel =
            card.value == null
              ? "Onbekend"
              : card.type === "enum"
                ? (card.label ?? String(card.value))
                : `${typeof card.value === "number" ? Math.round(card.value * 10) / 10 : card.value}${card.unit ? ` ${card.unit}` : ""}`

          return (
            <div key={card.parameter} className="rounded-lg border p-4">
              <div className="space-y-1">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <p className="decoration-muted-foreground/50 cursor-help text-sm font-medium underline decoration-dotted underline-offset-4">
                          {card.title}
                        </p>
                      }
                    />
                    <TooltipContent className="max-w-xs">{card.description}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                <p className="text-base font-semibold">{valueLabel}</p>
              </div>
              <div className="text-muted-foreground mt-3 flex items-center gap-2 text-xs">
                <Icon className="size-3.5" />
                <span className="truncate">
                  {card.source === "calculated"
                    ? "Berekend"
                    : card.source === "nl-other-nmi"
                      ? "Geschat met NMI BodemSchat"
                      : card.source && card.source !== "other"
                        ? `Gemeten door ${card.sourceLabel}`
                        : "Onbekende bron"}
                </span>
              </div>
              {card.zoneCount > 1 && (
                <div className="text-muted-foreground mt-1 flex items-center gap-2 text-xs">
                  <Layers className="size-3.5" />
                  <span>Gemiddelde van {card.zoneCount} zones</span>
                </div>
              )}
              {card.hasCoverageWarning && card.coverage !== null && (
                <Link
                  to={`${tile.detailHref}/analysis/${card.a_id}`}
                  className="mt-1 flex items-center gap-2 text-xs text-amber-700 hover:underline"
                  title="Bekijk de bemonstering op de kaart"
                >
                  <TriangleAlert className="size-3.5" />
                  <span>Dekt {Math.round(card.coverage * 100)}% van perceel</span>
                </Link>
              )}
            </div>
          )
        })}
      </div>
    </FieldDashboardTile>
  )
}

export function FieldDashboardSoilAnalysesTile({ dashboard, tile }: FieldDashboardTileProps) {
  if (dashboard.soil.analysisCount === 0) {
    return (
      <FieldDashboardTileEmpty
        title={tile.title}
        detailHref={tile.detailHref}
        icon={Microscope}
        emptyTitle="Nog geen bodemanalyses"
        emptyDescription="Registreer een analyse om meetmomenten en bronnen van de bodemdata te volgen."
      />
    )
  }

  const latestAnalysisPdf = dashboard.soil.latestAnalysisPdf

  return (
    <FieldDashboardTile title={tile.title} detailHref={tile.detailHref}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-3xl font-semibold">{dashboard.soil.analysisCount}</p>
            <p className="text-muted-foreground text-sm leading-snug">
              analyses · laatste bemonstering op{" "}
              {formatDateLabel(dashboard.soil.latestAnalysisDate)}
            </p>
          </div>
          {latestAnalysisPdf && (
            <Dialog>
              <DialogTrigger
                render={<ViewPdfButton variant="outline" size="sm" className="shrink-0" />}
              />
              <PdfViewerDialogContent
                downloadUrl={`/api/soil-analysis/download/${latestAnalysisPdf.a_id}.pdf`}
                filename={latestAnalysisPdf.filename}
                title={latestAnalysisPdf.title}
              />
            </Dialog>
          )}
        </div>
        <Separator />
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="inline-flex items-center gap-2">
              <Microscope className="size-4" />
              Gemeten
            </span>
            <span className="font-semibold">{dashboard.soil.measuredCount}</span>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="inline-flex items-center gap-2">
              <Sparkles className="size-4" />
              Geschat
            </span>
            <span className="font-semibold">{dashboard.soil.estimatedCount}</span>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="inline-flex items-center gap-2">
              <User className="size-4" />
              Onbekende bron
            </span>
            <span className="font-semibold">{dashboard.soil.unknownCount}</span>
          </div>
        </div>
      </div>
    </FieldDashboardTile>
  )
}

export function FieldDashboardBcsTile({ dashboard, tile }: FieldDashboardTileProps) {
  if (!dashboard.soil.bcs) {
    return (
      <FieldDashboardTileEmpty
        title={tile.title}
        detailHref={tile.detailHref}
        icon={ClipboardCheck}
        emptyTitle="Nog geen BodemConditieScore"
        emptyDescription="Voeg een visuele bodembeoordeling toe om de conditie van dit perceel te volgen."
        action={
          dashboard.fieldWritePermission
            ? { href: tile.detailHref, label: "Meting toevoegen" }
            : undefined
        }
      />
    )
  }

  const bcs = dashboard.soil.bcs

  return (
    <FieldDashboardTile
      title={tile.title}
      detailHref={tile.detailHref}
      statusBadge={
        <span
          className={cn(
            "inline-flex items-center gap-2 rounded-md border px-2 py-1 text-xs font-medium",
            BCS_COLOR_CLASSES[bcs.scoreColor],
          )}
        >
          <span className={cn("size-2 rounded-full", BCS_SCORE_DOT[bcs.scoreColor])} />
          {bcs.scoreLabel}
        </span>
      }
      contentClassName="p-0"
    >
      <div className="[&>div]:rounded-none [&>div]:border-0 [&>div]:shadow-none">
        <BcsScoreCard
          scores={bcs.scores}
          a_ph_bcs={bcs.a_ph_bcs}
          a_som_bcs={bcs.a_som_bcs}
          d_bcs={bcs.d_bcs}
          i_bcs={bcs.i_bcs}
          scoreColor={bcs.scoreColor}
          scoreLabel={bcs.scoreLabel}
          measuredAt={bcs.measuredAt ? formatDateLabel(bcs.measuredAt) : undefined}
          showTopRightBadge={false}
          collapsibleIndicators
        />
      </div>
    </FieldDashboardTile>
  )
}

function subpolderLabel(subpolder: boolean | null, since: string | null) {
  if (subpolder === null) return "Onbekend"
  const answer = subpolder ? "Ja" : "Nee"
  return since ? `${answer}, vanaf ${formatDateLabel(since)}` : answer
}

export function FieldDashboardDrainageTile({ dashboard, tile }: FieldDashboardTileProps) {
  const { current, subpolder, subpolderSince } = dashboard.drainage

  if (!current) {
    return (
      <FieldDashboardTileEmpty
        title={tile.title}
        detailHref={tile.detailHref}
        icon={Droplets}
        emptyTitle="Drainage onbekend"
        emptyDescription={
          // Onderbemaling is recorded on its own, also when the drainage is unknown
          subpolder === null
            ? "Het is nog niet bekend of dit perceel gedraineerd is."
            : `Het is nog niet bekend of dit perceel gedraineerd is. Onderbemaling: ${subpolderLabel(subpolder, subpolderSince).toLowerCase()}.`
        }
        action={
          dashboard.fieldWritePermission
            ? { href: tile.detailHref, label: "Drainage toevoegen" }
            : undefined
        }
      />
    )
  }

  const rows: { label: string; value: string }[] = [
    ...(current.drained
      ? [
          { label: "Diepte", value: formatNumberLabel(current.depth, "cm-mv") },
          { label: "Drainafstand", value: formatNumberLabel(current.spacing, "m") },
        ]
      : []),
    ...(current.level !== null
      ? [
          {
            label: "Peil",
            value: current.levelSince
              ? `${formatNumberLabel(current.level, "cm-mv")}, sinds ${formatDateLabel(current.levelSince)}`
              : formatNumberLabel(current.level, "cm-mv"),
          },
        ]
      : []),
    ...(current.drained
      ? [
          {
            label: "Laatst doorgespoten",
            // No record is not the same as never flushed, so say what the page says
            value: formatDateLabel(current.lastFlushing, "Nog niet vastgelegd"),
          },
        ]
      : []),
    { label: "Onderbemaling", value: subpolderLabel(subpolder, subpolderSince) },
  ]

  return (
    <FieldDashboardTile title={tile.title} detailHref={tile.detailHref}>
      <div className="space-y-5">
        <div>
          <p className="text-2xl font-semibold">{current.typeLabel}</p>
          <p className="text-muted-foreground text-sm leading-snug">
            {current.end
              ? `Tot en met ${formatDateLabel(current.end)}`
              : current.start
                ? `Sinds ${formatDateLabel(current.start)}`
                : "Datum onbekend"}
          </p>
        </div>
        <Separator />
        <dl className="space-y-3">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3 text-sm">
              <dt>{row.label}</dt>
              <dd className="font-semibold">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </FieldDashboardTile>
  )
}

export function FieldDashboardBlnTile({ dashboard, tile }: FieldDashboardTileProps) {
  return (
    <Suspense
      fallback={<FieldDashboardTileSkeleton title={tile.title} detailHref={tile.detailHref} />}
    >
      <Await
        resolve={dashboard.asyncInsights.bln}
        errorElement={<FieldDashboardTileError title={tile.title} detailHref={tile.detailHref} />}
      >
        {(result) =>
          renderAsyncState(tile.title, tile.detailHref, result, (data) => (
            <FieldDashboardTile
              title={tile.title}
              detailHref={tile.detailHref}
              statusBadge={<ScoreBadge score={data.score} />}
            >
              <div className="space-y-4">
                <div>
                  <p className="text-3xl font-semibold">{data.score}/100</p>
                  <p className="text-muted-foreground text-sm">{data.verdict}</p>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-3">
                  {data.aggregations.map((aggregation) => (
                    <div key={aggregation.id} className="rounded-lg border p-3">
                      <p className="text-muted-foreground text-xs hyphens-auto uppercase">
                        {aggregation.label}
                      </p>
                      <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
                        {aggregation.score == null ? (
                          <span>Onbekend</span>
                        ) : (
                          <>
                            <span
                              className={cn(
                                "size-2 rounded-full",
                                getScoreDotClass(aggregation.score),
                              )}
                            />
                            <span>{aggregation.score}/100</span>
                          </>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
                {data.attentionItems && data.attentionItems.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-muted-foreground text-xs font-medium uppercase">
                      Aandachtspunten ({data.attentionCount})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {data.attentionItems.map((item) => (
                        <Badge
                          key={item.id}
                          variant="outline"
                          className="flex max-w-full min-w-0 items-center gap-1.5 text-xs font-normal"
                        >
                          <span
                            className={cn(
                              "size-2 shrink-0 rounded-full",
                              getScoreDotClass(item.score),
                            )}
                          />
                          <span className="min-w-0 shrink truncate">{item.name}</span>
                          <span
                            className={cn(
                              "shrink-0 font-semibold tabular-nums",
                              getScoreTextClass(item.score),
                            )}
                          >
                            {item.score}
                          </span>
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </FieldDashboardTile>
          ))
        }
      </Await>
    </Suspense>
  )
}

export function FieldDashboardMeasuresTile({ dashboard, tile }: FieldDashboardTileProps) {
  if (dashboard.measures.activeCount === 0) {
    return (
      <FieldDashboardTileEmpty
        title={tile.title}
        detailHref={tile.detailHref}
        icon={ClipboardList}
        emptyTitle="Nog geen maatregelen"
        emptyDescription="Registreer bodemmaatregelen om de voortgang van dit perceel te volgen."
        action={
          dashboard.fieldWritePermission
            ? { href: tile.detailHref, label: "Maatregel toevoegen" }
            : undefined
        }
      />
    )
  }

  return (
    <FieldDashboardTile title={tile.title} detailHref={tile.detailHref}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border p-3">
            <p className="text-muted-foreground text-xs hyphens-auto uppercase">Actief</p>
            <p className="mt-1 text-xl font-semibold">{dashboard.measures.activeCount}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-muted-foreground text-xs hyphens-auto uppercase">Doorlopend</p>
            <p className="mt-1 text-xl font-semibold">{dashboard.measures.ongoingCount}</p>
          </div>
        </div>
        <Separator />
        <div className="space-y-2">
          {dashboard.measures.items.slice(0, 3).map((measure) => (
            <div key={measure.b_id_measure} className="min-w-0 text-sm">
              <p className="truncate font-medium">{measure.m_name}</p>
              <p className="text-muted-foreground">
                {measure.m_start ? formatDateLabel(measure.m_start) : "Onbekende start"} ·{" "}
                {measure.m_end ? `tot ${formatDateLabel(measure.m_end)}` : "doorlopend"}
              </p>
            </div>
          ))}
        </div>
      </div>
    </FieldDashboardTile>
  )
}
