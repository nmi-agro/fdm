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
 * @param resubmitted - Whether the organization changed the request after a rejection.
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
    b_request_link_only: boolean
  },
  organization: { id: string; name: string },
  reportTypeLabel: string,
  labels: { cultivations: Record<string, string>; species: Record<string, string> },
  resubmitted: boolean,
): { subject: string; body: string } {
  const subject = `Uitvraag ter goedkeuring: ${request.b_request_title}`
  const lines = [
    resubmitted
      ? `${organization.name} heeft de uitvraag na afwijzing gewijzigd en opnieuw ter goedkeuring aangeboden.`
      : `${organization.name} heeft een uitvraag geplaatst en vraagt om goedkeuring.`,
    "",
    `Titel: ${request.b_request_title}`,
    `Doel: ${request.b_request_purpose}`,
    `Rapport: ${reportTypeLabel}`,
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
