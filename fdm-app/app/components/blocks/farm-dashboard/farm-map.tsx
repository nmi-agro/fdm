import type { FeatureCollection, Geometry } from "geojson"
import { MapIcon } from "lucide-react"
import { lazy, Suspense } from "react"
import { getCultivationColor } from "~/components/custom/cultivation-colors"
import { useHydrated } from "~/hooks/use-hydrated"
import { InlineLink } from "./inline-link"

const FarmMapCanvas = lazy(() => import("./farm-map-canvas"))

const formatArea = (ha: number) =>
  `${ha.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ha`

/** Crop groups beyond this many share one "Overige groepen" row in the legend. */
const LEGEND_MAX_GROUPS = 6

/** A crop group in the legend: its colour on the map, area and crops. */
export type FarmMapLegendGroup = {
  /** Dutch name of the group, such as "Grasland". */
  name: string
  /** The crop group (`b_lu_croprotation`), which sets the colour. */
  croprotation: string
  area: number
  /** The crops of the group, largest area first. */
  crops: string[]
}

/**
 * "Bedrijfskaart": the fields of the farm coloured by the crop group of their main cultivation,
 * with a legend of the area per group. Fields without a main cultivation have a dashed outline. A
 * click on a field opens it; the link under the legend opens the Atlas.
 */
export function FarmMap({
  b_id_farm,
  calendar,
  geojson,
  legend,
  areaWithoutMain,
}: {
  b_id_farm: string
  calendar: string
  geojson: FeatureCollection<Geometry, { b_id: string; hasMainCultivation: boolean }>
  legend: FarmMapLegendGroup[]
  areaWithoutMain: number
}) {
  const isHydrated = useHydrated()
  const shown = legend.slice(0, LEGEND_MAX_GROUPS)
  const rest = legend.slice(LEGEND_MAX_GROUPS)
  const restArea = rest.reduce((sum, group) => sum + group.area, 0)
  const loading = <MapLoading />

  return (
    <section aria-labelledby="farm-map-title" className="overflow-hidden rounded-xl border">
      <div className="grid md:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="bg-muted/40 h-72 md:h-80">
          {isHydrated ? (
            <Suspense fallback={loading}>
              <FarmMapCanvas
                geojson={geojson}
                fieldHref={(b_id) => `/farm/${b_id_farm}/${calendar}/field/${b_id}`}
              />
            </Suspense>
          ) : (
            loading
          )}
        </div>
        <div className="flex flex-col gap-3 border-t p-4 md:border-t-0 md:border-l">
          <h2 id="farm-map-title" className="text-base font-semibold">
            Bedrijfskaart
          </h2>
          <ul className="space-y-1.5 text-sm" aria-label="Legenda per gewasgroep">
            {shown.map((group) => (
              <li
                key={group.croprotation}
                className="flex items-start gap-2"
                title={group.crops.join(", ")}
              >
                <span
                  aria-hidden="true"
                  className="mt-1 size-3 shrink-0 rounded-sm"
                  style={{ backgroundColor: getCultivationColor(group.croprotation) }}
                />
                <span className="min-w-0 flex-1 wrap-break-word">{group.name}</span>
                <span className="text-muted-foreground tabular-nums">{formatArea(group.area)}</span>
              </li>
            ))}
            {rest.length > 0 && (
              <li
                className="flex items-start gap-2"
                title={rest.map((group) => group.name).join(", ")}
              >
                <span
                  aria-hidden="true"
                  className="bg-muted-foreground/40 mt-1 size-3 shrink-0 rounded-sm"
                />
                <span className="min-w-0 flex-1">{`Overige groepen (${rest.length})`}</span>
                <span className="text-muted-foreground tabular-nums">{formatArea(restArea)}</span>
              </li>
            )}
            {areaWithoutMain > 0 && (
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="border-muted-foreground mt-1 size-3 shrink-0 rounded-sm border border-dashed"
                />
                <span className="min-w-0 flex-1">Zonder hoofdteelt</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatArea(areaWithoutMain)}
                </span>
              </li>
            )}
          </ul>
          <InlineLink to={`/farm/${b_id_farm}/${calendar}/atlas`} className="mt-auto self-start">
            Bekijk in Atlas
          </InlineLink>
        </div>
      </div>
    </section>
  )
}

/** The map's place while maplibre loads: says so, instead of a blank panel. */
function MapLoading() {
  return (
    <div
      className="text-muted-foreground flex h-full w-full animate-pulse items-center justify-center gap-2 text-sm"
      aria-busy="true"
    >
      <MapIcon className="size-4" aria-hidden="true" />
      <span>Kaart laden…</span>
    </div>
  )
}
