import type { MultiPolygon, Polygon } from "geojson"
import { lazy, Suspense } from "react"
import { ReportContents } from "~/components/blocks/reports/report-contents"
import { getReportTypeLabel } from "~/components/blocks/reports/util"
import { describeCriteria, formatShortDate, formatYears } from "./util"

const RegionMap = lazy(() => import("./region-map"))

/** The fields of a data request that the summary shows. */
export type RequestForSummary = {
  b_request_purpose: string
  b_report_type: string
  b_request_years: number[]
  b_request_deadline: Date | null
  b_request_access_end: Date | null
  b_request_region: Polygon | MultiPolygon | null
  b_request_cultivations: string[] | null
  b_request_croprotations: string[] | null
  b_request_species: string[] | null
  b_request_businessids: string[] | null
  b_request_link_only: boolean
}

/**
 * What a data request asks: the purpose, the report and what it contains, the years, the dates and
 * the target group with the region on a map. Shown to the organization on its request and to a farm
 * before it decides to take part.
 */
export function RequestSummary({
  request,
  labels,
  regionNote,
  audience = "organization",
}: {
  request: RequestForSummary
  /** Names of the cultivations and animal species of the request, by code. */
  labels: { cultivations: Record<string, string>; species: Record<string, string> }
  /** A line under the region, such as how many fields of the farm lie in it. */
  regionNote?: string
  /** Who reads the summary; see {@link describeCriteria}. */
  audience?: "organization" | "farm"
}) {
  const criteria = describeCriteria(request, labels, audience)
  return (
    <div className="space-y-5">
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[12rem_1fr]">
        <dt className="text-muted-foreground">Doel</dt>
        <dd className="whitespace-pre-line">{request.b_request_purpose}</dd>
        <dt className="text-muted-foreground">Rapport</dt>
        <dd>{getReportTypeLabel(request.b_report_type)}</dd>
        <dt className="text-muted-foreground">Jaren</dt>
        <dd>{formatYears(request.b_request_years)}</dd>
        <dt className="text-muted-foreground">Deadline</dt>
        <dd>{request.b_request_deadline ? formatShortDate(request.b_request_deadline) : "Geen"}</dd>
        <dt className="text-muted-foreground">Einde van de toegang</dt>
        <dd>
          {request.b_request_access_end
            ? formatShortDate(request.b_request_access_end)
            : "Geen einddatum; tot het bedrijf een rapport intrekt"}
        </dd>
        {criteria.length > 0 && (
          <>
            <dt className="text-muted-foreground">Voor bedrijven</dt>
            <dd>
              <ul className="space-y-1">
                {criteria.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </dd>
          </>
        )}
      </dl>
      <ReportContents b_report_type={request.b_report_type} />
      {request.b_request_region && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">Gebied</h3>
          {regionNote && <p className="text-muted-foreground text-sm">{regionNote}</p>}
          <div className="overflow-hidden rounded-md border">
            <Suspense fallback={<div className="bg-muted/40 h-[280px] animate-pulse" />}>
              <RegionMap region={request.b_request_region} />
            </Suspense>
          </div>
        </div>
      )}
    </div>
  )
}
