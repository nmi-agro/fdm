/**
 * The maplibre map of the "Bedrijfskaart" block. Import with React.lazy, as the field dashboard
 * map, so maplibre-gl stays out of the server render and the first JavaScript of the page.
 */
import type { FeatureCollection, Geometry } from "geojson"
import type { FillLayerSpecification } from "maplibre-gl"
import { useMemo } from "react"
import { Layer, type LayerProps } from "react-map-gl/maplibre"
import { useNavigate } from "react-router"
import { MapTilerAttribution } from "~/components/blocks/atlas/atlas-attribution"
import { Controls } from "~/components/blocks/atlas/atlas-controls"
import { FieldTooltip } from "~/components/blocks/atlas/atlas-panels"
import { Atlas } from "~/components/blocks/atlas/atlas-shell"
import { FieldSourceClickable } from "~/components/blocks/atlas/atlas-sources"
import { getDottedFieldOutlineStyle, getFieldsStyle } from "~/components/blocks/atlas/atlas-styles"
import { getViewState } from "~/components/blocks/atlas/atlas-viewstate"

export default function FarmMapCanvas({
  geojson,
  fieldHref,
}: {
  geojson: FeatureCollection<Geometry, { b_id: string; hasMainCultivation: boolean }>
  /** The page a click on a field opens. */
  fieldHref: (b_id: string) => string
}) {
  const navigate = useNavigate()
  const initialViewState = useMemo(() => getViewState(geojson), [geojson])

  // The crop colours of the Atlas; a field without a main cultivation has no fill, only the
  // outline, as in the legend
  const fill: LayerProps = {
    id: "farm-map-fill",
    type: "fill",
    filter: ["==", ["get", "hasMainCultivation"], true],
    paint: (getFieldsStyle("farm-map-fill") as { paint: FillLayerSpecification["paint"] }).paint,
  }
  // Every field gets the white dotted outline of the thematic Atlas layers
  const outline: LayerProps = { ...getDottedFieldOutlineStyle(), id: "farm-map-outline" }
  // Invisible layer for hover and click; its id makes the tooltip show name and area
  const hitArea = { ...getFieldsStyle("fieldsSaved"), id: "fieldsSaved" }

  return (
    <Atlas
      initialViewState={initialViewState}
      interactive={true}
      interactiveLayerIds={[hitArea.id]}
      useStoredViewState={false}
      updateFromInitialViewState={true}
      // The aerial photo, the default basemap of the Atlas
      mapStyle="satellite"
      attributionControl={{ compact: true }}
      // maplibre opens the compact attribution at first; on this small map it covers the
      // MapTiler logo, so it starts folded to its "i" button
      onLoad={(event) => {
        event.target
          .getContainer()
          .querySelector(".maplibregl-ctrl-attrib")
          ?.classList.remove("maplibregl-compact-show")
      }}
      style={{ height: "100%", width: "100%" }}
    >
      <Controls
        initialViewState={initialViewState}
        showGeocoder={false}
        showStyleSelect={false}
        showGeolocate={false}
        showCompass={false}
        showFlyToFields={geojson.features.length > 0}
      />
      <MapTilerAttribution />
      <FieldSourceClickable
        id="fieldsSaved"
        fieldsData={geojson}
        onFieldClick={(feature) => {
          const b_id = feature.properties?.b_id
          if (b_id) void navigate(fieldHref(b_id))
        }}
      >
        <Layer {...fill} />
        <Layer {...outline} />
        <Layer {...hitArea} />
      </FieldSourceClickable>
      <FieldTooltip zoomLevelFields={-1} layer="fieldsSaved" touchDisplaysPopupInstead={false} />
    </Atlas>
  )
}
