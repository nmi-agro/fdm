import type { Field } from "@nmi-agro/fdm-core"
import type { FeatureCollection, Geometry } from "geojson"
import type { StyleSpecification } from "maplibre-gl"
import type { ComponentType } from "react"
import type { CultivationHistory } from "~/components/blocks/atlas-fields/cultivation-history"
import type { CultivationAvailabilityResult } from "~/components/blocks/cultivation/availability-warning"
import type { BcsScores } from "~/components/blocks/soil-visual/bcs-color-utils"
import type { BcsPreviewResult } from "~/lib/bcs"
import type { CultivationSuggestionResult } from "~/lib/cultivation-suggestion.server"

export type AsyncTileResult<T> =
  | { status: "ready"; data: T }
  | { status: "empty"; message: string }
  | { status: "unavailable"; message: string }
  | { status: "error"; message: string }

export interface FieldDashboardMapFeatureProperties {
  b_id: string
  b_name: string | null
  b_area: number | null
}

export interface FieldDashboardMetric {
  label: string
  value: string
}

export interface FieldDashboardHarvestSummary {
  id: string
  date: string | null
  detailHref: string
  metrics: FieldDashboardMetric[]
}

export interface FieldDashboardCultivationSummary {
  id: string
  name: string
  startDate: string | null
  endDate: string | null
  detailHref: string
  b_lu_croprotation?: string | null
  b_lu_harvestable: "once" | "multiple" | "none"
  harvestTermPlural: string
  harvestDateTerm: string
  harvests: FieldDashboardHarvestSummary[]
}

export interface FieldDashboardCultivationHistoryEntry extends CultivationHistory {
  source: "fdm" | "nmi"
}

export interface FieldDashboardSoilParameterCard {
  parameter: string
  title: string
  description: string
  value: number | string | null
  label?: string
  unit: string
  type: "numeric" | "enum"
  date: string | null
  source: string | null
  sourceLabel: string
  link: string
  /** The newest soil analysis that contributes to the value. */
  a_id: string
  /** Number of sampling zones the value combines; 1 when it comes from a single analysis. */
  zoneCount: number
  /** Share of the field area that the value represents (0–1), or `null` when unknown. */
  coverage: number | null
  /** `true` when the sampling zones cover too little of the field. */
  hasCoverageWarning: boolean
}

export interface FieldDashboardLatestAnalysisPdf {
  a_id: string
  filename: string
  title: string
}

export interface FieldDashboardBcsSummary extends BcsPreviewResult {
  scores: BcsScores
  measuredAt: string | null
}

export interface FieldDashboardMeasureSummary {
  b_id_measure: string
  m_name: string
  m_summary: string | null
  m_start: string | null
  m_end: string | null
}

export interface FieldDashboardNutrientAdviceSummary {
  items: Array<{
    label: string
    current: number
    target: number
    unit: string
  }>
}

export interface FieldDashboardNormSummary {
  items: Array<{
    label: string
    used: number
    limit: number
    unit: string
  }>
}

export interface FieldDashboardFertilizerAsyncSummary {
  advice: AsyncTileResult<FieldDashboardNutrientAdviceSummary>
  norms: AsyncTileResult<FieldDashboardNormSummary>
}

export interface FieldDashboardNitrogenBalanceSummary {
  balance: number
  target: number
  supply: number
  removal: number
  emissionAmmonia: number
  emissionNitrate: number
  unit: string
}

export interface FieldDashboardOrganicMatterBalanceSummary {
  balance: number
  supply: number
  degradation: number
  unit: string
}

export interface FieldDashboardPhosphateBalanceSummary {
  balance: number
  supply: number
  removal: number
  /** Verdict of the soil phosphorus status (same rule as the icons on the balance pages) */
  status: "good" | "attention" | "adjust" | "unknown"
  /** Aim of the field, e.g. "Afbouwen · milieu (PSD)", or "–" */
  aim: string
  /** Phosphorus saturation degree now (%), or `null` */
  psd: number | null
  /** Field-specific PSD threshold (%), or `null` */
  threshold: number | null
  /** Years until the threshold is crossed at this balance, as label and class, or `null` */
  years: { label: string; value: string } | null
  /** Whether the PSD comes from a soil analysis or an estimate */
  psdSource: "bodemanalyse" | "schatting" | null
  unit: string
}

export interface FieldDashboardBlnAggregationSummary {
  id: string
  label: string
  score: number | null
}

export interface FieldDashboardBlnAttentionItem {
  id: string
  name: string
  score: number
}

export interface FieldDashboardBlnSummary {
  score: number
  verdict: string
  attentionCount: number
  attentionItems?: FieldDashboardBlnAttentionItem[]
  aggregations: FieldDashboardBlnAggregationSummary[]
}

export interface FieldDashboardDrainageSummary {
  /** The latest drainage in the timeframe, or `null` when none is recorded. */
  current: {
    typeLabel: string
    drained: boolean
    start: string | null
    end: string | null
    depth: number | null
    spacing: number | null
    /** The newest level setting up to the end of the timeframe (cm-mv), or `null`. */
    level: number | null
    /** The date of that setting. */
    levelSince: string | null
    lastFlushing: string | null
  } | null
  /** Onderbemaling at the end of the timeframe (the newest status up to then): `null` when unknown. */
  subpolder: boolean | null
  /** When that status began, if it began during the timeframe; `null` otherwise. */
  subpolderSince: string | null
}

export interface FieldDashboardFertilizerApplicationSummary {
  p_app_id: string
  p_name: string
  date: string | null
  amount: number | null
  unit: string
}

export interface FieldDashboardData {
  b_id: string
  b_id_farm: string
  calendar: string
  field: Field
  fieldWritePermission: boolean
  acquiringMethodOptions: Array<{ value: string; label: string }>
  mapStyle: string | StyleSpecification
  farmFieldsGeoJson: FeatureCollection<Geometry, FieldDashboardMapFeatureProperties>
  selectedFieldGeoJson: FeatureCollection<Geometry, FieldDashboardMapFeatureProperties>
  cultivation: {
    active: FieldDashboardCultivationSummary | null
  }
  fertilizer: {
    applicationCount: number
    lastApplicationDate: string | null
    applications: FieldDashboardFertilizerApplicationSummary[]
  }
  soil: {
    parameterCards: FieldDashboardSoilParameterCard[]
    analysisCount: number
    latestAnalysisDate: string | null
    latestAnalysisPdf: FieldDashboardLatestAnalysisPdf | null
    measuredCount: number
    estimatedCount: number
    unknownCount: number
    bcs: FieldDashboardBcsSummary | null
  }
  drainage: FieldDashboardDrainageSummary
  measures: {
    items: FieldDashboardMeasureSummary[]
    activeCount: number
    ongoingCount: number
    endedCount: number
  }
  asyncInsights: {
    showAvailabilityYearWarning: Promise<CultivationAvailabilityResult>
    fertilizer: Promise<FieldDashboardFertilizerAsyncSummary>
    bln: Promise<AsyncTileResult<FieldDashboardBlnSummary>>
    cultivationHistory: Promise<AsyncTileResult<FieldDashboardCultivationHistoryEntry[]>>
    cultivationSuggestion: Promise<CultivationSuggestionResult>
    fieldCultivationColors: Promise<Record<string, string | null>>
    nitrogenBalance: Promise<AsyncTileResult<FieldDashboardNitrogenBalanceSummary>>
    organicMatterBalance: Promise<AsyncTileResult<FieldDashboardOrganicMatterBalanceSummary>>
    phosphateBalance: Promise<AsyncTileResult<FieldDashboardPhosphateBalanceSummary>>
  }
}

export type FieldDashboardSectionId =
  | "anchor"
  | "gewas"
  | "bemesting"
  | "balansen"
  | "bodem"
  | "bodemindicatoren"

export interface FieldDashboardTileProps {
  dashboard: FieldDashboardData
  tile: FieldDashboardTileDefinition
}

export interface FieldDashboardTileDefinition {
  id: string
  section: FieldDashboardSectionId
  title: string
  span: string
  detailHref: string
  dataKey: string
  Component: ComponentType<FieldDashboardTileProps>
}

export interface FieldDashboardSectionDefinition {
  id: FieldDashboardSectionId
  title: string
  gridClassName: string
  showHeading?: boolean
}
