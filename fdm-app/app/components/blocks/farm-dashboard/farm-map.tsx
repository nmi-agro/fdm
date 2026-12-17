import type { FeatureCollection, Geometry } from "geojson"
import { ArrowRight } from "lucide-react"
import { lazy, Suspense } from "react"
import { Link } from "react-router"
import { getCultivationColor } from "~/components/custom/cultivation-colors"
import { useHydrated } from "~/hooks/use-hydrated"

const FarmMapCanvas = lazy(() => import("./farm-map-canvas"))

const formatArea = (ha: number) =>
  `${ha.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ha`

/** Crops beyond this many share one "Overige gewassen" row in the legend. */
const LEGEND_MAX_CROPS = 6

/**
 * "Bedrijfskaart": the fields of the farm coloured by their main cultivation, with a legend of
 * the area per crop. Fields without a main cultivation have a dashed outline. A click on a field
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
  legend: Array<{ name: string; croprotation: string | null; area: number }>
  areaWithoutMain: number
}) {
  const isHydrated = useHydrated()
  const shown = legend.slice(0, LEGEND_MAX_CROPS)
  const rest = legend.slice(LEGEND_MAX_CROPS)
  const restArea = rest.reduce((sum, crop) => sum + crop.area, 0)

  return (
    <section aria-labelledby="farm-map-title" className="overflow-hidden rounded-xl border">
      <div className="grid md:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="bg-muted/40 h-72 md:h-80">
          {isHydrated ? (
            <Suspense fallback={<div className="h-full w-full animate-pulse" />}>
              <FarmMapCanvas
                geojson={geojson}
                fieldHref={(b_id) => `/farm/${b_id_farm}/${calendar}/field/${b_id}`}
              />
            </Suspense>
          ) : (
            <div className="h-full w-full animate-pulse" />
          )}
        </div>
        <div className="flex flex-col gap-3 border-t p-4 md:border-t-0 md:border-l">
          <h2 id="farm-map-title" className="text-sm font-semibold">
            Bedrijfskaart
          </h2>
          <ul className="space-y-1.5 text-sm">
            {shown.map((crop) => (
              <li key={crop.name} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-sm"
                  style={{ backgroundColor: getCultivationColor(crop.croprotation ?? undefined) }}
                />
                <span className="min-w-0 flex-1 truncate" title={crop.name}>
                  {crop.name}
                </span>
                <span className="text-muted-foreground tabular-nums">{formatArea(crop.area)}</span>
              </li>
            ))}
            {rest.length > 0 && (
              <li className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="bg-muted-foreground/40 size-3 shrink-0 rounded-sm"
                />
                <span className="min-w-0 flex-1 truncate">
                  {`Overige gewassen (${rest.length})`}
                </span>
                <span className="text-muted-foreground tabular-nums">{formatArea(restArea)}</span>
              </li>
            )}
            {areaWithoutMain > 0 && (
              <li className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="border-muted-foreground size-3 shrink-0 rounded-sm border border-dashed"
                />
                <span className="min-w-0 flex-1 truncate">Zonder hoofdteelt</span>
                <span className="text-muted-foreground tabular-nums">
                  {formatArea(areaWithoutMain)}
                </span>
              </li>
            )}
          </ul>
          <Link
            to={`/farm/${b_id_farm}/${calendar}/atlas`}
            className="text-muted-foreground hover:text-foreground mt-auto inline-flex items-center gap-1.5 text-sm"
          >
            <span>Open in Atlas</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}
