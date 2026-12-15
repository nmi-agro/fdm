import type { MultiPolygon, Polygon } from "geojson"
import { Upload } from "lucide-react"
import { lazy, Suspense, useId, useRef, useState } from "react"
import { Button } from "~/components/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "~/components/ui/field"
import { toRegionGeometry } from "./util"

const RegionMap = lazy(() => import("./region-map"))

/** The largest GeoJSON file that is read, in bytes. */
const MAX_FILE_SIZE = 5 * 1024 * 1024

type Region = Polygon | MultiPolygon

/**
 * The region of a data request: a GeoJSON file read in the browser, shown on a map. Submitted as
 * the hidden input `b_request_region` with the geometry as JSON, or empty for no region.
 */
export function RegionField({
  defaultRegion,
  onChange,
}: {
  defaultRegion: Region | null
  /** Called with the new region, or `null` when it is removed. */
  onChange?: (region: Region | null) => void
}) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [region, setRegion] = useState(defaultRegion)
  const [fileName, setFileName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Remounts the file input after removing the region, so the same file can be chosen again
  const [inputKey, setInputKey] = useState(0)

  function changeRegion(next: Region | null) {
    setRegion(next)
    onChange?.(next)
  }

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
    setFileName(file.name)
    changeRegion(result.region)
  }

  const status = fileName ?? (region ? "Gebied van de uitvraag" : "Geen gebied gekozen")

  return (
    <Field data-invalid={error !== null}>
      <FieldLabel htmlFor={id}>Gebied</FieldLabel>
      <FieldDescription className="max-w-prose">
        Een bedrijf hoort bij de doelgroep als een van zijn percelen in een gevraagd jaar in het
        gebied ligt. Kies een GeoJSON-bestand (.geojson of .json) met een of meer vlakken in lengte-
        en breedtegraden (WGS84), zoals een export uit een GIS-programma.
      </FieldDescription>
      <input
        key={inputKey}
        ref={inputRef}
        id={id}
        type="file"
        accept=".geojson,.json,application/geo+json,application/json"
        className="sr-only"
        aria-invalid={error !== null}
        onChange={(event) => void readFile(event.target.files?.[0])}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
          <Upload aria-hidden="true" />
          <span>{region ? "Ander bestand kiezen" : "Bestand kiezen"}</span>
        </Button>
        {region && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              changeRegion(null)
              setFileName(null)
              setError(null)
              setInputKey((key) => key + 1)
            }}
          >
            <span>Gebied verwijderen</span>
          </Button>
        )}
        <span className="text-muted-foreground min-w-0 truncate text-sm">{status}</span>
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
