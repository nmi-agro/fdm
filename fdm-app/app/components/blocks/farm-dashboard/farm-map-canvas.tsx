/**
 * The maplibre map of the "Bedrijfskaart" block. Import with React.lazy, as the field dashboard
 * map, so maplibre-gl stays out of the server render and the first JavaScript of the page.
 */
import type { FeatureCollection, Geometry } from "geojson"
import type { FillLayerSpecification } from "maplibre-gl"
import { cn } from "cn"
import { useMemo } from "react"
import { Layer, type LayerProps } from "react-map-gl/maplibre"
import { NavLink, useNavigate } from "react-router"
import { MapTilerAttribution } from "~/components/blocks/atlas/atlas-attribution"
import { Controls } from "~/components/blocks/atlas/atlas-controls"
import { Atlas } from "~/components/blocks/atlas/atlas-shell"
import { FieldSourceClickable } from "~/components/blocks/atlas/atlas-sources"
import { getDottedFieldOutlineStyle, getFieldsStyle } from "~/components/blocks/atlas/atlas-styles"
import {
  AtlasTooltip,
  AtlasTooltipContent,
  AtlasTooltipFooter,
  AtlasTooltipHeader,
} from "~/components/blocks/atlas/atlas-tooltip"
import { getViewState } from "~/components/blocks/atlas/atlas-viewstate"
import { getCultivationColor } from "~/components/custom/cultivation-colors"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
import { CardDescription, CardTitle } from "~/components/ui/card"
import { useIsCoarsePointer } from "~/hooks/use-coarse-pointer"

/** The hint maplibre shows when a finger swipes over the map. */
const TOUCH_GESTURES_LOCALE = {
  "CooperativeGesturesHandler.MobileHelpText": "Gebruik twee vingers om de kaart te verschuiven",
}

export default function FarmMapCanvas({
  geojson,
  fieldHref,
}: {
  geojson: FeatureCollection<Geometry, { b_id: string; hasMainCultivation: boolean }>
  /** The page a click on a field opens. */
  fieldHref: (b_id: string) => string
}) {
  const navigate = useNavigate()
  // The Atlas pads its fit with 100px a side; on this small map, narrower than 200px on a
  // tablet beside the sidebar, that leaves no room and maplibre shows the whole world
  const initialViewState = useMemo(
    () => ({ ...getViewState(geojson), fitBoundsOptions: { padding: 24 } }),
    [geojson],
  )
  // With a mouse the wheel zooms the map directly. With a finger one-finger swipes scroll the
  // page and two fingers move the map, so the map does not trap the scroll on a phone
  const isTouch = useIsCoarsePointer()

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
      cooperativeGestures={isTouch}
      locale={TOUCH_GESTURES_LOCALE}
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
          // A finger cannot hover: its tap opens the popup, whose button opens the field
          if (isTouch) return
          const b_id = feature.properties?.b_id
          if (b_id) void navigate(fieldHref(b_id))
        }}
      >
        <Layer {...fill} />
        <Layer {...outline} />
        <Layer {...hitArea} />
      </FieldSourceClickable>
      <AtlasTooltip
        layers={[hitArea.id]}
        touchDisplaysPopupInstead={isTouch}
        render={({ features, mode }) => {
          const field = features[0]
          if (!field) return null
          return (
            <FarmFieldTooltipBody
              properties={field.properties}
              href={mode === "popup" ? fieldHref(String(field.properties.b_id)) : null}
            />
          )
        }}
      />
    </Atlas>
  )
}

/**
 * The field under the pointer: its name, area and main cultivation. As a popup after a tap it
 * also has the button that opens the field.
 */
function FarmFieldTooltipBody({
  properties,
  href,
}: {
  properties: Record<string, unknown>
  href: string | null
}) {
  const name = typeof properties.b_name === "string" ? properties.b_name : "Perceel"
  const area = typeof properties.b_area === "number" ? properties.b_area : null
  // maplibre leaves out properties that are null, so a missing name means no main cultivation
  const mainCultivation = typeof properties.b_lu_name === "string" ? properties.b_lu_name : null
  const croprotation =
    typeof properties.b_lu_croprotation === "string" ? properties.b_lu_croprotation : undefined
  return (
    <>
      <AtlasTooltipHeader>
        <CardTitle className="text-xs">{name}</CardTitle>
        {area !== null && (
          <CardDescription className="text-xs">
            {`${area.toLocaleString("nl-NL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ha`}
          </CardDescription>
        )}
      </AtlasTooltipHeader>
      <AtlasTooltipContent>
        <span className="text-muted-foreground shrink-0">Hoofdteelt</span>
        {mainCultivation ? (
          // In the colour of the crop group, as on the map and in the badges of the balances
          <Badge
            key="main"
            className="h-auto min-w-0 shrink text-xs font-normal whitespace-normal text-white"
            style={{ backgroundColor: getCultivationColor(croprotation) }}
          >
            {mainCultivation}
          </Badge>
        ) : (
          <span key="none" className="text-muted-foreground italic">
            Geen hoofdteelt
          </span>
        )}
      </AtlasTooltipContent>
      {href && (
        <AtlasTooltipFooter>
          <NavLink to={href} className={cn(buttonVariants({ size: "sm" }), "h-10 grow")}>
            Open perceel
          </NavLink>
        </AtlasTooltipFooter>
      )}
    </>
  )
}
