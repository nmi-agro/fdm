import { describe, expect, it } from "vitest"
import { getRequestStage } from "./approval-status"
import {
  buildApprovalTicket,
  describeCriteria,
  describeMatchingFields,
  isRequestOpen,
  toRegionGeometry,
} from "./util"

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

  it("refuses polygons without rings, rings of fewer than four positions and open rings", () => {
    const open = [
      [
        [5.6, 51.9],
        [5.7, 51.9],
        [5.7, 52.0],
        [5.6, 52.0],
      ],
    ]
    for (const coordinates of [[], [[]], [[[5.6, 51.9]]], open]) {
      expect(toRegionGeometry({ type: "Polygon", coordinates })).toHaveProperty("error")
    }
    expect(toRegionGeometry({ type: "MultiPolygon", coordinates: [] })).toHaveProperty("error")
    expect(toRegionGeometry({ type: "MultiPolygon", coordinates: [[]] })).toHaveProperty("error")
  })

  it("refuses a position with a number that is not finite, but accepts a height", () => {
    const withHeight = [
      [5.6, 51.9, 2],
      [5.7, 51.9, 2],
      [5.7, 52.0, 2],
      [5.6, 51.9, 2],
    ]
    expect(toRegionGeometry({ type: "Polygon", coordinates: [withHeight] })).toHaveProperty(
      "region",
    )
    const withText = [
      [5.6, 51.9],
      [5.7, 51.9, "2"],
      [5.7, 52.0],
      [5.6, 51.9],
    ]
    expect(toRegionGeometry({ type: "Polygon", coordinates: [withText] })).toHaveProperty("error")
  })

  it("refuses a feature nested in a feature without recursing, and skips a feature without geometry", () => {
    let nested: unknown = polygon
    for (let i = 0; i < 100_000; i++) nested = { type: "Feature", geometry: nested }
    expect(toRegionGeometry(nested)).toHaveProperty("error")
    expect(
      toRegionGeometry({
        type: "FeatureCollection",
        features: [
          { type: "Feature", geometry: null },
          { type: "Feature", geometry: polygon },
        ],
      }),
    ).toEqual({ region: polygon })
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
  const now = new Date("2026-06-01")

  it("is open once approved, until the end date of access", () => {
    const approved = { b_request_status: "approved" }
    expect(isRequestOpen({ ...approved, b_request_access_end: null }, now)).toBe(true)
    expect(isRequestOpen({ ...approved, b_request_access_end: new Date("2026-07-01") }, now)).toBe(
      true,
    )
    expect(isRequestOpen({ ...approved, b_request_access_end: new Date("2026-05-01") }, now)).toBe(
      false,
    )
  })

  it("is not open while it waits for approval, after a rejection or once ended", () => {
    for (const b_request_status of ["pending", "rejected", "ended"]) {
      expect(isRequestOpen({ b_request_status, b_request_access_end: null }, now)).toBe(false)
    }
  })
})

describe("getRequestStage", () => {
  const now = new Date("2026-06-01")

  it("tells an open request from one whose access ended", () => {
    const approved = { b_request_status: "approved" }
    expect(getRequestStage({ ...approved, b_request_access_end: null }, now)).toBe("open")
    expect(
      getRequestStage({ ...approved, b_request_access_end: new Date("2026-05-01") }, now),
    ).toBe("closed")
    expect(getRequestStage({ b_request_status: "ended", b_request_access_end: null }, now)).toBe(
      "ended",
    )
    expect(getRequestStage({ b_request_status: "pending", b_request_access_end: null }, now)).toBe(
      "pending",
    )
  })
})

describe("buildApprovalTicket", () => {
  const request = {
    b_id_request: "req1",
    b_request_title: "Bemestingsplannen",
    b_request_purpose: "Monitoring",
    b_request_years: [2026, 2025],
    b_request_deadline: new Date(2027, 2, 1),
    b_request_access_end: null,
    b_request_region: null,
    b_request_cultivations: null,
    b_request_croprotations: null,
    b_request_species: null,
    b_request_businessids: ["12345678", "87654321"],
    b_request_matching_fields_only: false,
    b_request_link_only: false,
  }
  const organization = { id: "org1", name: "Waterschap Test" }
  const labels = { cultivations: {}, species: {} }

  it("names the request in the subject and lists what it asks, without the KvK numbers", () => {
    const ticket = buildApprovalTicket(request, organization, "Bemestingsplan", labels, "placed")
    expect(ticket.subject).toBe("Uitvraag ter goedkeuring: Bemestingsplannen")
    expect(ticket.body).toContain("Waterschap Test heeft een uitvraag geplaatst")
    expect(ticket.body).toContain("Rapport: Bemestingsplan")
    expect(ticket.body).toContain("Percelen: Alle percelen van het bedrijf")
    expect(ticket.body).toContain("Jaren: 2025, 2026")
    expect(ticket.body).toContain("Deadline: 1 mrt. 2027")
    expect(ticket.body).toContain("Bedrijven met een van 2 KvK-nummers")
    expect(ticket.body).toContain("Uitvraag: req1")
    expect(ticket.body).not.toContain("12345678")
  })

  it("says when the request is offered again after a rejection, and keeps the subject short", () => {
    const ticket = buildApprovalTicket(
      { ...request, b_request_title: "x".repeat(200) },
      organization,
      "Bemestingsplan",
      labels,
      "resubmitted",
    )
    expect(ticket.body).toContain("na afwijzing gewijzigd en opnieuw ter goedkeuring aangeboden")
    expect(ticket.subject.length).toBeLessThanOrEqual(100)
  })

  it("marks a change to a pending request and names the scope of only the matching fields", () => {
    const ticket = buildApprovalTicket(
      { ...request, b_request_cultivations: ["nl_233"], b_request_matching_fields_only: true },
      organization,
      "Bemestingsplan",
      labels,
      "changed",
    )
    expect(ticket.subject).toBe("Uitvraag gewijzigd, ter goedkeuring: Bemestingsplannen")
    expect(ticket.body).toContain("gewijzigd voordat die is beoordeeld")
    expect(ticket.body).toContain(
      "Percelen: Alleen de percelen die een van de gevraagde gewassen telen. Totalen van het bedrijf gaan over alle percelen.",
    )
  })
})

describe("describeMatchingFields", () => {
  it("joins the criteria that are set with 'en', because a field meets all of them", () => {
    expect(
      describeMatchingFields({
        b_request_region: { type: "Polygon", coordinates: [] },
        b_request_cultivations: ["nl_233"],
        b_request_croprotations: null,
      }),
    ).toBe("de percelen die in het gebied liggen en een van de gevraagde gewassen telen")
    expect(
      describeMatchingFields({
        b_request_region: null,
        b_request_cultivations: [],
        b_request_croprotations: ["cereal"],
      }),
    ).toBe("de percelen die een gewas uit de gevraagde gewasgroepen telen")
  })
})
