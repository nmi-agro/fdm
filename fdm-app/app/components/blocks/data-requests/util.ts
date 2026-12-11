import type { MultiPolygon, Polygon } from "geojson"
import { formatDate } from "date-fns"
import { nl } from "date-fns/locale"
import { CROPROTATION_LABELS } from "~/lib/measure-labels"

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
  // Unwrapped one level at a time, without recursion: a deeply nested file must not overflow the
  // stack. A feature holds a geometry, and a collection holds features; anything else is refused
  // below as "not a polygon"
  type GeoJsonObject = { type?: unknown; geometry?: unknown; features?: unknown }
  const geometryOf = (value: unknown) =>
    value && typeof value === "object" && (value as GeoJsonObject).type === "Feature"
      ? (value as GeoJsonObject).geometry
      : value
  const root = (json ?? {}) as GeoJsonObject
  const geometries: unknown[] = (
    root.type === "FeatureCollection" && Array.isArray(root.features)
      ? root.features.map(geometryOf)
      : [geometryOf(json)]
  ).filter((geometry) => geometry && typeof geometry === "object") // a feature may have no geometry

  const polygons: Polygon["coordinates"][] = []
  for (const geometry of geometries) {
    const { type, coordinates } = geometry as { type?: unknown; coordinates?: unknown }
    if (type === "Polygon" && Array.isArray(coordinates)) {
      polygons.push(coordinates as Polygon["coordinates"])
    } else if (type === "MultiPolygon" && Array.isArray(coordinates)) {
      // One at a time: spreading a large file into `push` can exceed the argument limit
      for (const polygon of coordinates as MultiPolygon["coordinates"]) polygons.push(polygon)
    } else {
      return { error: "Het bestand bevat iets anders dan vlakken (Polygon of MultiPolygon)." }
    }
  }
  // A polygon has an outer ring, and every ring at least four positions, the last the same as the
  // first (a closed ring)
  const isClosed = (ring: unknown[]) => {
    const first = ring[0]
    const last = ring[ring.length - 1]
    return (
      Array.isArray(first) && Array.isArray(last) && first[0] === last[0] && first[1] === last[1]
    )
  }
  const hasRings = polygons.every(
    (polygon) =>
      Array.isArray(polygon) &&
      polygon.length > 0 &&
      polygon.every((ring) => Array.isArray(ring) && ring.length >= 4 && isClosed(ring)),
  )
  if (polygons.length === 0 || !hasRings) {
    return { error: "Het bestand bevat geen gebied." }
  }
  // Every number of a position must be finite, as core checks; the first two are WGS84
  const inWgs84 = polygons
    .flat(2)
    .every(
      (position) =>
        Array.isArray(position) &&
        position.length >= 2 &&
        position.every((n) => typeof n === "number" && Number.isFinite(n)) &&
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

/** Formats a date as "2 apr. 2026". */
export function formatShortDate(date: Date): string {
  return formatDate(date, "PP", { locale: nl })
}

/**
 * Whether farms can still join a data request and submit reports: the platform operator approved
 * it, the organization did not end it, and its end date of access has not passed.
 */
export function isRequestOpen(
  request: { b_request_status: string; b_request_access_end: Date | null },
  now = new Date(),
): boolean {
  return (
    request.b_request_status === "approved" &&
    (request.b_request_access_end === null || request.b_request_access_end > now)
  )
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

/**
 * The fields that match a request of only the matching fields, as "de percelen die …": a field
 * meets every field-level criterion that is set, so the parts are joined with "en".
 */
export function describeMatchingFields(request: {
  b_request_region: unknown
  b_request_cultivations: string[] | null
  b_request_croprotations: string[] | null
}): string {
  const parts = [
    request.b_request_region ? "in het gebied liggen" : null,
    request.b_request_cultivations?.length ? "een van de gevraagde gewassen telen" : null,
    request.b_request_croprotations?.length
      ? "een gewas uit de gevraagde gewasgroepen telen"
      : null,
  ].filter((part): part is string => part !== null)
  return `de percelen die ${parts.join(" en ")}`
}

/**
 * Which fields a report for a data request covers: every field of the farm, or only the fields that
 * meet the region and crop criteria. Farm totals always cover the whole farm.
 */
export function describeScope(request: {
  b_request_region: unknown
  b_request_cultivations: string[] | null
  b_request_croprotations: string[] | null
  b_request_matching_fields_only: boolean
}): string {
  return request.b_request_matching_fields_only
    ? `Alleen ${describeMatchingFields(request)}. Totalen van het bedrijf gaan over alle percelen.`
    : "Alle percelen van het bedrijf"
}

/** The helpdesk ticket keeps its subject to this many characters. */
const MAX_TICKET_SUBJECT_LENGTH = 100

/**
 * The helpdesk ticket that asks the platform operator to approve a data request: a subject and a
 * message with what the request asks. The KvK list is only counted, never listed, because it names
 * businesses. The operator approves or rejects the request in the database, as the documentation
 * of data requests describes, and answers the organization in the ticket.
 *
 * @param reportTypeLabel - The Dutch name of the requested report type.
 * @param labels - The names of cultivations and animal species, by code.
 * @param occasion - Why approval is asked: a new request, a request changed after a rejection, or a
 *   pending request that changed before the operator reviewed it.
 */
export function buildApprovalTicket(
  request: {
    b_id_request: string
    b_request_title: string
    b_request_purpose: string
    b_request_years: number[]
    b_request_deadline: Date | null
    b_request_access_end: Date | null
    b_request_region: unknown
    b_request_cultivations: string[] | null
    b_request_croprotations: string[] | null
    b_request_species: string[] | null
    b_request_businessids: string[] | null
    b_request_matching_fields_only: boolean
    b_request_link_only: boolean
  },
  organization: { id: string; name: string },
  reportTypeLabel: string,
  labels: { cultivations: Record<string, string>; species: Record<string, string> },
  occasion: "placed" | "resubmitted" | "changed",
): { subject: string; body: string } {
  const subject =
    occasion === "changed"
      ? `Uitvraag gewijzigd, ter goedkeuring: ${request.b_request_title}`
      : `Uitvraag ter goedkeuring: ${request.b_request_title}`
  const intro = {
    placed: `${organization.name} heeft een uitvraag geplaatst en vraagt om goedkeuring.`,
    resubmitted: `${organization.name} heeft de uitvraag na afwijzing gewijzigd en opnieuw ter goedkeuring aangeboden.`,
    changed: `${organization.name} heeft de uitvraag gewijzigd voordat die is beoordeeld. Beoordeel deze versie; eerdere tickets over deze uitvraag zijn achterhaald.`,
  }[occasion]
  const lines = [
    intro,
    "",
    `Titel: ${request.b_request_title}`,
    `Doel: ${request.b_request_purpose}`,
    `Rapport: ${reportTypeLabel}`,
    `Percelen: ${describeScope(request)}`,
    `Jaren: ${formatYears(request.b_request_years)}`,
    `Deadline: ${request.b_request_deadline ? formatShortDate(request.b_request_deadline) : "Geen"}`,
    `Einde van de toegang: ${
      request.b_request_access_end
        ? formatShortDate(request.b_request_access_end)
        : "Geen einddatum"
    }`,
    "Doelgroep:",
    ...describeCriteria(request, labels).map((line) => `- ${line}`),
    "",
    `Organisatie: ${organization.name} (${organization.id})`,
    `Uitvraag: ${request.b_id_request}`,
  ]
  return {
    subject:
      subject.length > MAX_TICKET_SUBJECT_LENGTH
        ? `${subject.slice(0, MAX_TICKET_SUBJECT_LENGTH - 1)}…`
        : subject,
    body: lines.join("\n"),
  }
}
