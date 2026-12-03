import { describe, expect, it } from "vitest"
import { describeCriteria, isRequestOpen, toRegionGeometry } from "./util"

const ring = [
  [5.6, 51.9],
  [5.7, 51.9],
  [5.7, 52.0],
  [5.6, 51.9],
]
const polygon = { type: "Polygon", coordinates: [ring] }

describe("toRegionGeometry", () => {
  it("accepts a polygon as geometry, feature or feature collection", () => {
    expect(toRegionGeometry(polygon)).toEqual({ region: polygon })
    expect(toRegionGeometry({ type: "Feature", geometry: polygon, properties: {} })).toEqual({
      region: polygon,
    })
    expect(
      toRegionGeometry({
        type: "FeatureCollection",
        features: [{ type: "Feature", geometry: polygon, properties: {} }],
      }),
    ).toEqual({ region: polygon })
  })

  it("combines the polygons of several features into one MultiPolygon", () => {
    const result = toRegionGeometry({
      type: "FeatureCollection",
      features: [
        { type: "Feature", geometry: polygon, properties: {} },
        { type: "Feature", geometry: { type: "MultiPolygon", coordinates: [[ring], [ring]] } },
      ],
    })
    expect(result).toEqual({
      region: { type: "MultiPolygon", coordinates: [[ring], [ring], [ring]] },
    })
  })

  it("refuses other geometries, an empty file and coordinates that are not WGS84", () => {
    expect(toRegionGeometry({ type: "Point", coordinates: [5.6, 51.9] })).toHaveProperty("error")
    expect(toRegionGeometry({ type: "FeatureCollection", features: [] })).toHaveProperty("error")
    expect(
      toRegionGeometry({
        type: "Polygon",
        coordinates: [
          [
            [155000, 463000],
            [156000, 463000],
            [156000, 464000],
            [155000, 463000],
          ],
        ],
      }),
    ).toHaveProperty("error")
  })
})

describe("describeCriteria", () => {
  const empty = {
    b_request_region: null,
    b_request_cultivations: null,
    b_request_croprotations: null,
    b_request_species: null,
    b_request_businessids: null,
  }
  const labels = { cultivations: { "265": "Grasland, blijvend" }, species: { cattle: "Rundvee" } }

  it("says the request is for all farms when no criterion is set", () => {
    expect(describeCriteria(empty, labels)).toEqual(["Alle bedrijven"])
  })

  it("names every criterion that is set, with Dutch names", () => {
    expect(
      describeCriteria(
        {
          ...empty,
          b_request_region: polygon,
          b_request_cultivations: ["265"],
          b_request_croprotations: ["maize"],
          b_request_species: ["cattle"],
          b_request_businessids: ["12345678", "87654321"],
        },
        labels,
      ),
    ).toEqual([
      "Bedrijven met een perceel in het gebied op de kaart",
      "Bedrijven met een van deze gewassen: Grasland, blijvend",
      "Bedrijven met een van deze gewasgroepen: Maïs",
      "Bedrijven met een van deze diersoorten: Rundvee",
      "Bedrijven met een van 2 KvK-nummers (bedrijven zien deze lijst niet)",
    ])
  })

  it("tells the organization that a request is only reached through the link", () => {
    expect(describeCriteria({ ...empty, b_request_link_only: true }, labels)).toEqual([
      "Alle bedrijven",
      "Alleen via de uitnodigingslink: de uitvraag staat niet bij de rapporten van bedrijven",
    ])
  })

  it("shows a farm only the criteria it can see, and nothing when none is set", () => {
    expect(describeCriteria(empty, labels, "farm")).toEqual([])
    expect(
      describeCriteria(
        { ...empty, b_request_species: ["cattle"], b_request_link_only: true },
        labels,
        "farm",
      ),
    ).toEqual(["Bedrijven met een van deze diersoorten: Rundvee"])
  })
})

describe("isRequestOpen", () => {
  it("is open until the end date of access", () => {
    const now = new Date("2026-06-01")
    expect(isRequestOpen({ b_request_access_end: null }, now)).toBe(true)
    expect(isRequestOpen({ b_request_access_end: new Date("2026-07-01") }, now)).toBe(true)
    expect(isRequestOpen({ b_request_access_end: new Date("2026-05-01") }, now)).toBe(false)
  })
})
