import type { MultiPolygon, Polygon } from "geojson"
import { formatDate } from "date-fns"
import { nl } from "date-fns/locale"

/**
 * The region of a data request from an uploaded GeoJSON file: a Polygon or MultiPolygon, as a
 * geometry, a Feature or a FeatureCollection. The polygons of several features are combined into
 * one MultiPolygon. Coordinates must be WGS84 (longitude, latitude), as GeoJSON prescribes.
 *
 * @returns The region, or an error message in Dutch.
 */
export function toRegionGeometry(
  json: unknown,
): { region: Polygon | MultiPolygon } | { error: string } {
  const geometries: unknown[] = []
  const collect = (value: unknown) => {
    if (!value || typeof value !== "object") return
    const object = value as { type?: unknown; geometry?: unknown; features?: unknown }
    if (object.type === "FeatureCollection" && Array.isArray(object.features)) {
      object.features.forEach(collect)
    } else if (object.type === "Feature") {
      collect(object.geometry)
    } else {
      geometries.push(value)
    }
  }
  collect(json)

  const polygons: Polygon["coordinates"][] = []
  for (const geometry of geometries) {
    const { type, coordinates } = geometry as { type?: unknown; coordinates?: unknown }
    if (type === "Polygon" && Array.isArray(coordinates)) {
      polygons.push(coordinates as Polygon["coordinates"])
    } else if (type === "MultiPolygon" && Array.isArray(coordinates)) {
      polygons.push(...(coordinates as MultiPolygon["coordinates"]))
    } else {
      return { error: "Het bestand bevat iets anders dan vlakken (Polygon of MultiPolygon)." }
    }
  }
  if (polygons.length === 0) {
    return { error: "Het bestand bevat geen gebied." }
  }
  const inWgs84 = polygons
    .flat(2)
    .every(
      (position) =>
        Array.isArray(position) &&
        typeof position[0] === "number" &&
        typeof position[1] === "number" &&
        Math.abs(position[0]) <= 180 &&
        Math.abs(position[1]) <= 90,
    )
  if (!inWgs84) {
    return {
      error:
        "De coördinaten zijn geen lengte- en breedtegraden (WGS84). Zet het bestand om naar WGS84.",
    }
  }
  return {
    region:
      polygons.length === 1
        ? { type: "Polygon", coordinates: polygons[0] }
        : { type: "MultiPolygon", coordinates: polygons },
  }
}

/** Dutch names of the crop groups (`b_lu_croprotation`) a data request can ask for. */
export const CROPROTATION_LABELS: Record<string, string> = {
  grass: "Grasland",
  clover: "Klaver",
  alfalfa: "Luzerne",
  maize: "Maïs",
  cereal: "Granen",
  potato: "Aardappel",
  starch: "Zetmeelaardappel",
  sugarbeet: "Suikerbiet",
  rapeseed: "Koolzaad",
  catchcrop: "Vanggewas",
  nature: "Natuur",
  other: "Overig",
}

/** Formats a date as "2 apr. 2026". */
export function formatShortDate(date: Date): string {
  return formatDate(date, "PP", { locale: nl })
}

/**
 * Whether farms can still join a data request and submit reports: its end date of access has not
 * passed.
 */
export function isRequestOpen(
  request: { b_request_access_end: Date | null },
  now = new Date(),
): boolean {
  return request.b_request_access_end === null || request.b_request_access_end > now
}

/** The years of a request as "2025, 2026". */
export function formatYears(years: number[]): string {
  return [...years].sort((a, b) => a - b).join(", ")
}

/**
 * The target group of a data request in plain Dutch, one line per criterion that is set. For the
 * organization it also names the KvK list and whether the request is only reached through the
 * invitation link. For a farm it names only the criteria the farm can see, and nothing when none
 * is set, because the farm cannot tell whether a KvK list limits the request.
 */
export function describeCriteria(
  request: {
    b_request_region: unknown
    b_request_cultivations: string[] | null
    b_request_croprotations: string[] | null
    b_request_species: string[] | null
    b_request_businessids: string[] | null
    b_request_link_only?: boolean
  },
  labels: {
    cultivations: Record<string, string>
    species: Record<string, string>
  },
  audience: "organization" | "farm" = "organization",
): string[] {
  const lines: string[] = []
  if (request.b_request_region) {
    lines.push("Bedrijven met een perceel in het gebied op de kaart")
  }
  if (request.b_request_cultivations?.length) {
    lines.push(
      `Bedrijven met een van deze gewassen: ${request.b_request_cultivations
        .map((code) => labels.cultivations[code] ?? code)
        .join(", ")}`,
    )
  }
  if (request.b_request_croprotations?.length) {
    lines.push(
      `Bedrijven met een van deze gewasgroepen: ${request.b_request_croprotations
        .map((code) => CROPROTATION_LABELS[code] ?? code)
        .join(", ")}`,
    )
  }
  if (request.b_request_species?.length) {
    lines.push(
      `Bedrijven met een van deze diersoorten: ${request.b_request_species
        .map((code) => labels.species[code] ?? code)
        .join(", ")}`,
    )
  }
  // A farm never gets the KvK list, so it cannot tell whether the request is for every farm
  if (audience === "farm") return lines

  if (request.b_request_businessids?.length) {
    lines.push(
      `Bedrijven met een van ${request.b_request_businessids.length} KvK-nummers (bedrijven zien deze lijst niet)`,
    )
  }
  if (lines.length === 0) {
    lines.push("Alle bedrijven")
  }
  if (request.b_request_link_only) {
    lines.push(
      "Alleen via de uitnodigingslink: de uitvraag staat niet bij de rapporten van bedrijven",
    )
  }
  return lines
}

/** The terms of a data request a farm agrees to when it takes part. */
export type RequestTerms = {
  b_report_type: string
  b_request_years: number[]
  b_request_deadline: Date | null
  b_request_access_end: Date | null
}

/** One changed term: its label and the old and new value, in Dutch. */
export type TermChange = { label: string; before: string; after: string }

function sameDate(a: Date | null, b: Date | null): boolean {
  return (a?.getTime() ?? null) === (b?.getTime() ?? null)
}

/**
 * The terms that differ between two versions of a data request, such as the version a farm
 * accepted and the request as it is now ("Was" and "Wordt").
 *
 * @param reportTypeLabel - Turns a report type into its Dutch name.
 */
export function describeTermChanges(
  before: RequestTerms,
  after: RequestTerms,
  reportTypeLabel: (b_report_type: string) => string,
): TermChange[] {
  const changes: TermChange[] = []
  if (before.b_report_type !== after.b_report_type) {
    changes.push({
      label: "Rapport",
      before: reportTypeLabel(before.b_report_type),
      after: reportTypeLabel(after.b_report_type),
    })
  }
  if (formatYears(before.b_request_years) !== formatYears(after.b_request_years)) {
    changes.push({
      label: "Jaren",
      before: formatYears(before.b_request_years),
      after: formatYears(after.b_request_years),
    })
  }
  if (!sameDate(before.b_request_deadline, after.b_request_deadline)) {
    const show = (date: Date | null) => (date ? formatShortDate(date) : "Geen")
    changes.push({
      label: "Deadline",
      before: show(before.b_request_deadline),
      after: show(after.b_request_deadline),
    })
  }
  if (!sameDate(before.b_request_access_end, after.b_request_access_end)) {
    const show = (date: Date | null) => (date ? formatShortDate(date) : "Geen einddatum")
    changes.push({
      label: "Einde van de toegang",
      before: show(before.b_request_access_end),
      after: show(after.b_request_access_end),
    })
  }
  return changes
}

/**
 * Whether a change to a data request touches what taking part means for a farm: the report, the
 * years, the deadline, the end of access or the purpose. Farms that take part are told about such
 * a change; a new title or target group alone is not worth a message.
 */
export function consentTermsChanged(
  before: RequestTerms & { b_request_purpose: string },
  after: RequestTerms & { b_request_purpose: string },
): boolean {
  return (
    before.b_request_purpose.trim() !== after.b_request_purpose.trim() ||
    describeTermChanges(before, after, (type) => type).length > 0
  )
}
