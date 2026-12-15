/**
 * Map of the region of a data request: the area a farm must have a field in.
 *
 * Import with React.lazy, as the field dashboard does with its map, to keep maplibre-gl out of
 * server rendering and out of the bundle of pages without a region.
 */

import type { FeatureCollection, MultiPolygon, Polygon } from "geojson"
import { useMemo } from "react"
import { Layer, Source } from "react-map-gl/maplibre"
import { MapTilerAttribution } from "~/components/blocks/atlas/atlas-attribution"
import { Atlas } from "~/components/blocks/atlas/atlas-shell"
import { getViewState } from "~/components/blocks/atlas/atlas-viewstate"

export default function RegionMap({ region }: { region: Polygon | MultiPolygon }) {
  const collection = useMemo<FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: [{ type: "Feature", geometry: region, properties: {} }],
    }),
    [region],
  )
  // The default padding of 100px leaves little room for the region on this low map
  const initialViewState = useMemo(
    () => ({ ...getViewState(collection), fitBoundsOptions: { padding: 24 } }),
    [collection],
  )

  return (
    <Atlas
      initialViewState={initialViewState}
      interactive={true}
      useStoredViewState={false}
      updateFromInitialViewState={true}
      style={{ height: "280px", width: "100%" }}
    >
      <MapTilerAttribution />
      <Source id="data-request-region" type="geojson" data={collection}>
        <Layer
          id="data-request-region-fill"
          type="fill"
          paint={{ "fill-color": "#0f766e", "fill-opacity": 0.15 }}
        />
        <Layer
          id="data-request-region-outline"
          type="line"
          paint={{ "line-color": "#0f766e", "line-width": 2 }}
        />
      </Source>
    </Atlas>
  )
}
