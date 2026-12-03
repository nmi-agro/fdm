import type { MultiPolygon, Polygon } from "geojson"
import { lazy, Suspense, useId, useState } from "react"
import { Button } from "~/components/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { toRegionGeometry } from "./util"

const RegionMap = lazy(() => import("./region-map"))

/** The largest GeoJSON file that is read, in bytes. */
const MAX_FILE_SIZE = 5 * 1024 * 1024

/**
 * The region of a data request: a GeoJSON file read in the browser, shown on a map. Submitted as
 * the hidden input `b_request_region` with the geometry as JSON, or empty for no region.
 */
export function RegionField({ defaultRegion }: { defaultRegion: Polygon | MultiPolygon | null }) {
  const id = useId()
  const [region, setRegion] = useState(defaultRegion)
  const [error, setError] = useState<string | null>(null)
  // Remounts the file input after removing the region, so the same file can be chosen again
  const [inputKey, setInputKey] = useState(0)

  async function readFile(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_FILE_SIZE) {
      setError("Het bestand is groter dan 5 MB.")
      return
    }
    let json: unknown
    try {
      json = JSON.parse(await file.text())
    } catch {
      setError("Dit is geen geldig GeoJSON-bestand.")
      return
    }
    const result = toRegionGeometry(json)
    if ("error" in result) {
      setError(result.error)
      return
    }
    setError(null)
    setRegion(result.region)
  }

  return (
    <Field data-invalid={error !== null}>
      <FieldLabel htmlFor={id}>Gebied</FieldLabel>
      <FieldDescription>
        Een GeoJSON-bestand met een of meer vlakken in WGS84. Een bedrijf hoort bij de doelgroep als
        een van zijn percelen in een gevraagd jaar in het gebied ligt.
      </FieldDescription>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          key={inputKey}
          id={id}
          type="file"
          accept=".geojson,.json,application/geo+json,application/json"
          className="max-w-sm"
          aria-invalid={error !== null}
          onChange={(event) => void readFile(event.target.files?.[0])}
        />
        {region && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setRegion(null)
              setError(null)
              setInputKey((key) => key + 1)
            }}
          >
            <span>Gebied verwijderen</span>
          </Button>
        )}
      </div>
      {error && <FieldError>{error}</FieldError>}
      {region && (
        <div className="overflow-hidden rounded-md border">
          <Suspense fallback={<div className="bg-muted/40 h-[280px] animate-pulse" />}>
            <RegionMap region={region} />
          </Suspense>
        </div>
      )}
      <input type="hidden" name="b_request_region" value={region ? JSON.stringify(region) : ""} />
    </Field>
  )
}
