import type { MultiPolygon, Polygon } from "geojson"
import { lazy, Suspense } from "react"
import { ReportContents } from "~/components/blocks/reports/report-contents"
import { getReportTypeLabel } from "~/components/blocks/reports/util"
import { describeCriteria, describeScope, formatShortDate, formatYears } from "./util"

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
  b_request_matching_fields_only: boolean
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
  scopeNote,
  audience = "organization",
  preview = false,
}: {
  request: RequestForSummary
  /** Names of the cultivations and animal species of the request, by code. */
  labels: { cultivations: Record<string, string>; species: Record<string, string> }
  /** A line under the region, such as how many fields of the farm lie in it. */
  regionNote?: string
  /** A line under the fields the report covers, such as how many fields of the farm that is. */
  scopeNote?: string
  /** Who reads the summary; see {@link describeCriteria}. */
  audience?: "organization" | "farm"
  /** Shown next to the request form, which already shows the region: leaves out the map. */
  preview?: boolean
}) {
  const criteria = describeCriteria(request, labels, audience)
  return (
    // Labels sit beside their values when the summary has the room, and above them in a narrow
    // column, whatever the width of the window
    <div className="@container/summary space-y-5">
      <dl className="grid text-sm @md/summary:grid-cols-[10rem_1fr] @md/summary:gap-x-6 @md/summary:gap-y-3 [&>dd]:mt-0.5 [&>dd]:mb-3 @md/summary:[&>dd]:my-0 [&>dd:last-of-type]:mb-0">
        <dt className="text-muted-foreground">Doel</dt>
        {/* Empty only in the preview of a request that is being written */}
        {request.b_request_purpose ? (
          <dd key="purpose" className="whitespace-pre-line">
            {request.b_request_purpose}
          </dd>
        ) : (
          <dd key="no-purpose" className="text-muted-foreground">
            Nog geen doel ingevuld
          </dd>
        )}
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
        {/* After the target group, which names the region and crops it refers to */}
        <dt className="text-muted-foreground">Percelen</dt>
        <dd>
          <span className="block">{describeScope(request)}</span>
          {scopeNote && <span className="text-muted-foreground block">{scopeNote}</span>}
        </dd>
      </dl>
      <ReportContents b_report_type={request.b_report_type} />
      {request.b_request_region && !preview && (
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
