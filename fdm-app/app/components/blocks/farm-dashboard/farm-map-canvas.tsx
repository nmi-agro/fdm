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
import { getFieldsStyle } from "~/components/blocks/atlas/atlas-styles"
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

  // The crop colours of the Atlas; a field without a main cultivation gets almost no fill and a
  // dashed outline, as in the legend
  const fill: LayerProps = {
    id: "farm-map-fill",
    type: "fill",
    filter: ["==", ["get", "hasMainCultivation"], true],
    paint: (getFieldsStyle("farm-map-fill") as { paint: FillLayerSpecification["paint"] }).paint,
  }
  const missingFill: LayerProps = {
    id: "farm-map-missing-fill",
    type: "fill",
    filter: ["==", ["get", "hasMainCultivation"], false],
    paint: { "fill-color": "#ffffff", "fill-opacity": 0.15 },
  }
  const outline: LayerProps = {
    id: "farm-map-outline",
    type: "line",
    filter: ["==", ["get", "hasMainCultivation"], true],
    paint: { "line-color": "#ffffff", "line-width": 1.5 },
  }
  const missingOutline: LayerProps = {
    id: "farm-map-missing-outline",
    type: "line",
    filter: ["==", ["get", "hasMainCultivation"], false],
    layout: { "line-cap": "butt", "line-join": "round" },
    paint: { "line-color": "#ffffff", "line-width": 2, "line-dasharray": [2, 2] },
  }
  // Invisible layer for hover and click; its id makes the tooltip show name and area
  const hitArea = { ...getFieldsStyle("fieldsSaved"), id: "fieldsSaved" }

  return (
    <Atlas
      initialViewState={initialViewState}
      interactive={true}
      interactiveLayerIds={[hitArea.id]}
      useStoredViewState={false}
      updateFromInitialViewState={true}
      style={{ height: "100%", width: "100%" }}
    >
      <Controls
        initialViewState={initialViewState}
        showGeocoder={false}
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
        <Layer {...missingFill} />
        <Layer {...outline} />
        <Layer {...missingOutline} />
        <Layer {...hitArea} />
      </FieldSourceClickable>
      <FieldTooltip zoomLevelFields={-1} layer="fieldsSaved" touchDisplaysPopupInstead={false} />
    </Atlas>
  )
}
