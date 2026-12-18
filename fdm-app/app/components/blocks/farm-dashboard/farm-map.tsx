import type { FeatureCollection, Geometry } from "geojson"
import { MapIcon } from "lucide-react"
import { lazy, Suspense } from "react"
import { getCultivationColor } from "~/components/custom/cultivation-colors"
import { useHydrated } from "~/hooks/use-hydrated"
import { InlineLink } from "./inline-link"

const FarmMapCanvas = lazy(() => import("./farm-map-canvas"))

const formatArea = (ha: number) =>
  `${ha.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ha`

/** Crops beyond this many share one "Overige gewassen" row in the legend. */
const LEGEND_MAX_CROPS = 6

/** A main cultivation in the legend: its name, its colour on the map and its area. */
export type FarmMapLegendCrop = {
  /** The cultivation's name (`b_lu_name`), such as "Grasland, blijvend". */
  name: string
  /** The crop group (`b_lu_croprotation`), which sets the colour. */
  croprotation: string
  area: number
}

/**
 * "Bedrijfskaart": the fields of the farm on the aerial photo, coloured by the crop group of their
 * main cultivation, with a legend of the area per crop, largest first. Every field has the white
 * dotted outline of the Atlas; a field without a main cultivation has no fill. A click on a field
 * opens it; the link under the legend opens the Atlas.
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
  legend: FarmMapLegendCrop[]
  areaWithoutMain: number
}) {
  const isHydrated = useHydrated()
  const shown = legend.slice(0, LEGEND_MAX_CROPS)
  const rest = legend.slice(LEGEND_MAX_CROPS)
  const restArea = rest.reduce((sum, crop) => sum + crop.area, 0)
  const loading = <MapLoading />

  return (
    // The block's own width decides whether the legend fits beside the map: beside the sidebar
    // on a tablet the viewport is wide but the block is not
    <section
      aria-labelledby="farm-map-title"
      className="@container overflow-hidden rounded-xl border"
    >
      <div className="grid @lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="bg-muted/40 h-72 @lg:h-80">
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
        <div className="flex flex-col gap-3 border-t p-4 @lg:border-t-0 @lg:border-l">
          <h2 id="farm-map-title" className="text-base font-semibold">
            Bedrijfskaart
          </h2>
          <ul className="space-y-1.5 text-sm" aria-label="Legenda per gewas">
            {shown.map((crop) => (
              <li key={`${crop.croprotation}:${crop.name}`} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-1 size-3 shrink-0 rounded-sm"
                  style={{ backgroundColor: getCultivationColor(crop.croprotation) }}
                />
                <span className="min-w-0 flex-1 wrap-break-word">{crop.name}</span>
                <span className="text-muted-foreground tabular-nums">{formatArea(crop.area)}</span>
              </li>
            ))}
            {rest.length > 0 && (
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="bg-muted-foreground/40 mt-1 size-3 shrink-0 rounded-sm"
                />
                {/* The names in sight, not in a hover title, so a touch screen shows them too */}
                <span className="min-w-0 flex-1">
                  <span className="block">{`Overige gewassen (${rest.length})`}</span>
                  <span className="text-muted-foreground block text-xs wrap-break-word">
                    {rest.map((crop) => crop.name).join(", ")}
                  </span>
                </span>
                <span className="text-muted-foreground tabular-nums">{formatArea(restArea)}</span>
              </li>
            )}
            {areaWithoutMain > 0 && (
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="border-muted-foreground mt-1 size-3 shrink-0 rounded-sm border border-dotted"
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
