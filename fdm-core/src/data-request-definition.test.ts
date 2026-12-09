import type { Polygon } from "geojson"
import { beforeAll, describe, expect, it } from "vitest"
import type { FdmType } from "./fdm.types"
import {
  createDataRequest,
  endDataRequest,
  getDataRequest,
  listDataRequests,
  updateDataRequest,
} from "./data-request"
import {
  approveDataRequest,
  createSeeder,
  createTestFdm,
  expectMessage,
  grantReportType,
  region,
  rejectDataRequest,
} from "./data-request.test-helpers"
import { createId } from "./id"

const DENIED = "Principal does not have permission to perform this action"

const definition = {
  b_request_title: "Bemestingsplannen 2026",
  b_request_purpose: "Monitoring of the project area",
  b_report_type: "fertilizer_plan",
  b_request_years: [2026],
}

describe("data requests", () => {
  let fdm: FdmType
  let seed: ReturnType<typeof createSeeder>
  let owner: string
  let admin: string
  let member: string
  let organization: string

  beforeAll(async () => {
    fdm = createTestFdm()
    seed = createSeeder(fdm)
    owner = await seed.createUser("orgowner")
    admin = await seed.createUser("orgadmin")
    member = await seed.createUser("orgmember")
    organization = await seed.createOrganization(owner)
    await seed.addMember(organization, admin, "admin")
    await seed.addMember(organization, member, "member")
  })

  it("lets an admin of a verified organization place a request, which its members can read", async () => {
    const b_id_request = await createDataRequest(fdm, admin, organization, {
      ...definition,
      b_request_deadline: new Date("2027-03-01"),
      b_request_region: region(5.6, 51.9),
      b_request_businessids: ["12345678"],
    })

    const request = await getDataRequest(fdm, member, b_id_request)
    expect(request).toMatchObject({
      b_id_request,
      b_id_organization: organization,
      b_request_status: "pending",
      b_request_title: definition.b_request_title,
      b_report_type: "fertilizer_plan",
      b_request_years: [2026],
      b_request_deadline: new Date("2027-03-01"),
      b_request_region: region(5.6, 51.9),
    })
    // The KvK list names businesses, so only admins see it
    expect(request.b_request_businessids).toBeNull()
    expect((await getDataRequest(fdm, admin, b_id_request)).b_request_businessids).toEqual([
      "12345678",
    ])
    expect(
      (await listDataRequests(fdm, member, organization)).map((r) => r.b_id_request),
    ).toContain(b_id_request)
  })

  it("changes a pending request in place", async () => {
    // Other years than the other tests, which share the organization
    const b_id_request = await createDataRequest(fdm, owner, organization, {
      ...definition,
      b_request_years: [2022],
    })

    await expect(
      updateDataRequest(fdm, admin, b_id_request, { b_request_years: [2022, 2023] }),
    ).resolves.toBe("pending")

    const request = await getDataRequest(fdm, member, b_id_request)
    expect(request).toMatchObject({
      b_request_status: "pending",
      b_request_title: definition.b_request_title,
      b_request_years: [2022, 2023],
    })
  })

  it("is only for admins of verified organizations", async () => {
    await expect(createDataRequest(fdm, member, organization, definition)).rejects.toThrow(DENIED)
    const outsider = await seed.createUser("outsider")
    await expect(createDataRequest(fdm, outsider, organization, definition)).rejects.toThrow(DENIED)
    await expect(listDataRequests(fdm, outsider, organization)).rejects.toThrow(DENIED)

    const unverified = await seed.createOrganization(owner, false)
    await expectMessage(
      createDataRequest(fdm, owner, unverified, definition),
      "Only verified organizations can place data requests",
    )
  })

  it("only asks for a report type the organization may use", async () => {
    // A type of its own: the grant limits the type for the other tests in this database too
    const restricted = `restricted_${createId()}`
    const other = await seed.createOrganization(owner)
    await grantReportType(fdm, restricted, other)
    await expectMessage(
      createDataRequest(fdm, admin, organization, { ...definition, b_report_type: restricted }),
      "This report type is not available to this organization",
    )
  })

  it("allows one request per organization, report type and year", async () => {
    const own = await seed.createOrganization(owner)
    const first = await createDataRequest(fdm, owner, own, {
      ...definition,
      b_request_years: [2026],
    })
    await expectMessage(
      createDataRequest(fdm, owner, own, { ...definition, b_request_years: [2026, 2027] }),
      "The organization already has a data request for this report type in 2026",
    )
    const second = await createDataRequest(fdm, owner, own, {
      ...definition,
      b_request_years: [2027],
    })
    // A change may not make two requests overlap either, but a request may keep its own years
    await expectMessage(
      updateDataRequest(fdm, owner, second, { ...definition, b_request_years: [2026, 2027] }),
      "The organization already has a data request for this report type in 2026",
    )
    await expect(
      updateDataRequest(fdm, owner, first, { ...definition, b_request_years: [2025, 2026] }),
    ).resolves.toBe("pending")
    // A rejected request no longer holds its years
    await rejectDataRequest(fdm, first, "Niet duidelijk")
    await expect(
      createDataRequest(fdm, owner, own, { ...definition, b_request_years: [2026] }),
    ).resolves.toBeDefined()
    // Another organization may ask for the same type and year
    const other = await seed.createOrganization(owner)
    await expect(
      createDataRequest(fdm, owner, other, { ...definition, b_request_years: [2026] }),
    ).resolves.toBeDefined()
  })

  it("refuses an incomplete request", async () => {
    await expectMessage(
      createDataRequest(fdm, admin, organization, { ...definition, b_request_years: [] }),
      "Invalid data request",
    )
    await expectMessage(
      createDataRequest(fdm, admin, organization, { ...definition, b_request_title: " " }),
      "Invalid data request",
    )
    // Years from 2020 up to and including next year, as for reports
    const nextYear = new Date().getFullYear() + 1
    for (const year of [2019, nextYear + 1]) {
      await expectMessage(
        createDataRequest(fdm, admin, organization, { ...definition, b_request_years: [year] }),
        "Invalid data request",
      )
    }
    await expect(getDataRequest(fdm, member, createId())).rejects.toThrow(DENIED)
  })

  it("stores KvK numbers of 8 digits without spaces and dots, once each", async () => {
    const own = await seed.createOrganization(owner)
    const b_id_request = await createDataRequest(fdm, owner, own, {
      ...definition,
      b_request_businessids: ["1234 5678", "12.34.56.78", "87654321"],
    })

    expect((await getDataRequest(fdm, owner, b_id_request)).b_request_businessids).toEqual([
      "12345678",
      "87654321",
    ])
    for (const wrong of ["1234567", "123456789", "1234567a"]) {
      await expectMessage(
        createDataRequest(fdm, owner, own, {
          ...definition,
          b_request_years: [2025],
          b_request_businessids: [wrong],
        }),
        "A KvK number has 8 digits",
      )
    }
  })

  it("refuses a region without polygons, rings or closed rings", async () => {
    const own = await seed.createOrganization(owner)
    const empty = [
      { type: "Polygon", coordinates: [] },
      { type: "Polygon", coordinates: [[]] },
      { type: "Polygon", coordinates: [[[5.6, 51.9]]] },
      // Not closed: the last position differs from the first
      {
        type: "Polygon",
        coordinates: [
          [
            [5.6, 51.9],
            [5.7, 51.9],
            [5.7, 52.0],
            [5.6, 52.0],
          ],
        ],
      },
      { type: "MultiPolygon", coordinates: [] },
      { type: "MultiPolygon", coordinates: [[]] },
    ] as unknown as Polygon[]
    for (const b_request_region of empty) {
      await expectMessage(
        createDataRequest(fdm, owner, own, { ...definition, b_request_region }),
        "The region must be a GeoJSON Polygon or MultiPolygon",
      )
    }
  })

  it("asks for only the matching fields only with a region or crop criterion", async () => {
    const own = await seed.createOrganization(owner)
    await expectMessage(
      createDataRequest(fdm, owner, own, { ...definition, b_request_matching_fields_only: true }),
      "Only the matching fields needs a region or crop criterion",
    )
    await expectMessage(
      createDataRequest(fdm, owner, own, {
        ...definition,
        b_request_species: ["cattle"],
        b_request_matching_fields_only: true,
      }),
      "Only the matching fields needs a region or crop criterion",
    )

    const b_id_request = await createDataRequest(fdm, owner, own, {
      ...definition,
      b_request_croprotations: ["grass"],
      b_request_matching_fields_only: true,
    })
    expect(await getDataRequest(fdm, owner, b_id_request)).toMatchObject({
      b_request_matching_fields_only: true,
    })
  })

  it("derives the status from what happened: placed, rejected, placed again, approved, ended", async () => {
    const own = await seed.createOrganization(owner)
    const status = async (b_id_request: string) =>
      (await getDataRequest(fdm, owner, b_id_request)).b_request_status
    const b_id_request = await createDataRequest(fdm, owner, own, definition)
    expect(await status(b_id_request)).toBe("pending")

    await rejectDataRequest(fdm, b_id_request, "Het doel is niet duidelijk")
    expect(await getDataRequest(fdm, owner, b_id_request)).toMatchObject({
      b_request_status: "rejected",
      b_request_rejecting_reason: "Het doel is niet duidelijk",
    })

    // A change places the request again; the earlier rejection no longer counts
    await expect(
      updateDataRequest(fdm, owner, b_id_request, { b_request_purpose: "Duidelijker doel" }),
    ).resolves.toBe("rejected")
    expect(await getDataRequest(fdm, owner, b_id_request)).toMatchObject({
      b_request_status: "pending",
      b_request_rejecting_reason: null,
    })

    await approveDataRequest(fdm, b_id_request)
    expect(await status(b_id_request)).toBe("approved")

    await endDataRequest(fdm, owner, b_id_request)
    expect(await status(b_id_request)).toBe("ended")
    await expectMessage(
      endDataRequest(fdm, owner, b_id_request),
      "Only an approved data request can be ended",
    )
    await expectMessage(
      updateDataRequest(fdm, owner, b_id_request, { b_request_title: "Nieuwe titel" }),
      "An ended data request cannot change",
    )
  })
})
