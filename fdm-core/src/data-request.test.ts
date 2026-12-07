import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"
import type { FdmType } from "./fdm.types"
import type { ReportToAdd } from "./report.types"
import {
  createDataRequest,
  declineDataRequest,
  endDataRequest,
  getDataRequest,
  getDataRequestForFarm,
  getDataRequestNotification,
  getLimitedReportTypesForFarm,
  joinDataRequest,
  leaveDataRequest,
  listDataRequestParticipants,
  listDataRequestsForFarm,
  removeDataRequest,
  submitReport,
  updateDataRequest,
} from "./data-request"
import {
  approveDataRequest,
  createSeeder,
  createTestFdm,
  expectMessage,
  grantReportType,
  rejectDataRequest,
  square,
} from "./data-request.test-helpers"
import * as fdmSchema from "./db/schema"
import { addFarmToGroup, createFarmGroup, getFarmGroup } from "./farm-group"
import { createId } from "./id"
import { addReport, getReport } from "./report"
import { listReceivedReports, listReportSharings } from "./report-sharing"

const DENIED = "Principal does not have permission to perform this action"

const definition = {
  b_request_title: "Bemestingsplannen",
  b_request_purpose: "Monitoring",
  b_report_type: "fertilizer_plan",
  b_request_years: [2026],
}

/** A synthetic report of the given year. */
function reportOf(b_report_year: number): ReportToAdd {
  return {
    b_report_type: "fertilizer_plan",
    b_report_year,
    b_report_parameters: {},
    b_report_hash: `hash-${b_report_year}`,
    b_report_input: { secret: "collected input" },
    b_report_output: { year: b_report_year },
    b_report_schema_version: "1.0.0",
    b_report_file_path: `reports/${b_report_year}.pdf`,
  }
}

/** Sets dates of a request that the API does not let pass, such as a deadline in the past. */
async function setRequestDates(
  fdm: FdmType,
  b_id_request: string,
  dates: { b_request_deadline?: Date | null; b_request_access_end?: Date | null },
) {
  await fdm
    .update(fdmSchema.dataRequests)
    .set(dates)
    .where(eq(fdmSchema.dataRequests.b_id_request, b_id_request))
}

describe("taking part in a data request", () => {
  let fdm: FdmType
  let seed: ReturnType<typeof createSeeder>
  let farmer: string
  let admin: string
  let member: string
  let organization: string
  let b_id_farm: string
  let b_id_request: string

  beforeEach(async () => {
    fdm = createTestFdm()
    seed = createSeeder(fdm)
    farmer = await seed.createUser("farmer")
    admin = await seed.createUser("orgadmin")
    member = await seed.createUser("orgmember")
    organization = await seed.createOrganization(admin)
    await seed.addMember(organization, member, "member")
    b_id_farm = (await seed.createFarm(farmer, [square(5.61, 51.91)])).b_id_farm
    b_id_request = await createDataRequest(fdm, admin, organization, {
      ...definition,
      b_request_deadline: new Date(Date.now() + 30 * 86_400_000),
    })
    await approveDataRequest(fdm, b_id_request)
  })

  it("lets the farm owner join, submit a report and the organization read it", async () => {
    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    const b_id_report = await addReport(fdm, farmer, b_id_farm, reportOf(2026))

    const result = await submitReport(fdm, farmer, b_id_request, b_id_farm, b_id_report)

    expect(result).toMatchObject({ replaced: false, afterDeadline: false })
    await expect(getReport(fdm, member, b_id_report)).resolves.toMatchObject({ b_id_farm })
    const participants = await listDataRequestParticipants(fdm, member, b_id_request)
    expect(participants).toEqual([
      expect.objectContaining({
        b_id_farm,
        b_name_farm: "Test farm",
        participation: expect.objectContaining({ active: true }),
        submissions: [
          expect.objectContaining({ b_report_year: 2026, b_id_report, afterDeadline: false }),
        ],
      }),
    ])
    await expect(listReportSharings(fdm, farmer, b_id_farm)).resolves.toEqual([
      expect.objectContaining({ b_id_report, b_id_request, organization_is_verified: true }),
    ])
    const forFarm = await listDataRequestsForFarm(fdm, farmer, b_id_farm)
    expect(forFarm.participating.map((entry) => entry.request.b_id_request)).toContain(b_id_request)
    // The farm sees who asks: the name, the verified sign and the logo of the organization
    expect(forFarm.participating[0]?.organization).toEqual(
      expect.objectContaining({ b_id_organization: organization, isVerified: true, logo: null }),
    )
    expect(forFarm.open.map((entry) => entry.request.b_id_request)).not.toContain(b_id_request)
  })

  it("shows the organization nothing of a farm that did not join", async () => {
    await expect(listDataRequestParticipants(fdm, member, b_id_request)).resolves.toEqual([])
  })

  it("can only be joined and submitted by the farm owner", async () => {
    await expect(joinDataRequest(fdm, member, b_id_request, b_id_farm)).rejects.toThrow(DENIED)

    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    await expectMessage(
      joinDataRequest(fdm, farmer, b_id_request, b_id_farm),
      "The farm already takes part in this data request",
    )
    const b_id_report = await addReport(fdm, farmer, b_id_farm, reportOf(2026))
    await expect(submitReport(fdm, member, b_id_request, b_id_farm, b_id_report)).rejects.toThrow(
      DENIED,
    )
  })

  it("only accepts a report of the farm, of the requested type and year", async () => {
    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    const otherYear = await addReport(fdm, farmer, b_id_farm, reportOf(2025))
    await expectMessage(
      submitReport(fdm, farmer, b_id_request, b_id_farm, otherYear),
      "The data request does not ask for this report",
    )

    const otherFarm = (await seed.createFarm(farmer)).b_id_farm
    const ofOtherFarm = await addReport(fdm, farmer, otherFarm, reportOf(2026))
    await expectMessage(
      submitReport(fdm, farmer, b_id_request, b_id_farm, ofOtherFarm),
      "The report is not a report of this farm",
    )
  })

  it("replaces an earlier submission and marks one after the deadline", async () => {
    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    const first = await addReport(fdm, farmer, b_id_farm, reportOf(2026))
    await submitReport(fdm, farmer, b_id_request, b_id_farm, first)
    await setRequestDates(fdm, b_id_request, { b_request_deadline: new Date(Date.now() - 1000) })

    const newer = await addReport(fdm, farmer, b_id_farm, reportOf(2026))
    const result = await submitReport(fdm, farmer, b_id_request, b_id_farm, newer)

    expect(result).toMatchObject({ replaced: true, afterDeadline: true })
    const [participant] = await listDataRequestParticipants(fdm, member, b_id_request)
    expect(participant.submissions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ b_id_report: newer, afterDeadline: true }),
        expect.objectContaining({ b_id_report: null, b_unsharing_reason: "replaced" }),
      ]),
    )
  })

  it("hides a request from farms until it is approved, and shows the reason of a rejection to the organization", async () => {
    const pending = await createDataRequest(fdm, admin, organization, {
      ...definition,
      b_request_years: [2025],
    })
    await expect(getDataRequest(fdm, member, pending)).resolves.toMatchObject({
      b_request_status: "pending",
      b_request_rejecting_reason: null,
    })
    const listed = await listDataRequestsForFarm(fdm, farmer, b_id_farm)
    expect(listed.open.map((entry) => entry.request.b_id_request)).not.toContain(pending)
    await expectMessage(
      getDataRequestForFarm(fdm, farmer, pending, b_id_farm),
      "Data request not found",
    )
    await expectMessage(joinDataRequest(fdm, farmer, pending, b_id_farm), "Data request not found")

    // While pending, everything can change in place
    await expect(
      updateDataRequest(fdm, admin, pending, { b_request_purpose: "Onderzoek" }),
    ).resolves.toBe("pending")

    await rejectDataRequest(fdm, pending, "Het doel is niet duidelijk")
    await expect(getDataRequest(fdm, member, pending)).resolves.toMatchObject({
      b_request_status: "rejected",
      b_request_rejecting_reason: "Het doel is niet duidelijk",
    })
    await expectMessage(
      getDataRequestForFarm(fdm, farmer, pending, b_id_farm),
      "Data request not found",
    )

    // Changing a rejected request offers it for approval again
    await expect(
      updateDataRequest(fdm, admin, pending, { b_request_purpose: "Monitoring van de bemesting" }),
    ).resolves.toBe("rejected")
    await expect(getDataRequest(fdm, member, pending)).resolves.toMatchObject({
      b_request_status: "pending",
      b_request_rejecting_reason: null,
      b_request_purpose: "Monitoring van de bemesting",
    })
  })

  it("after approval only changes the title and link-only, also for a taking-part farm", async () => {
    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)

    await expectMessage(
      updateDataRequest(fdm, admin, b_id_request, { b_request_years: [2027] }),
      "An approved data request only changes its title and link-only",
    )
    await expectMessage(
      updateDataRequest(fdm, admin, b_id_request, { b_request_purpose: "Iets anders" }),
      "An approved data request only changes its title and link-only",
    )
    await expect(
      updateDataRequest(fdm, member, b_id_request, { b_request_title: "Nieuw" }),
    ).rejects.toThrow()

    const status = await updateDataRequest(fdm, admin, b_id_request, {
      b_request_title: "Bemestingsplannen 2026",
    })

    expect(status).toBe("approved")
    const seen = await getDataRequestForFarm(fdm, farmer, b_id_request, b_id_farm)
    expect(seen.request).toMatchObject({
      b_request_title: "Bemestingsplannen 2026",
      b_request_years: [2026],
      b_request_status: "approved",
    })
    expect(seen.participation?.active).toBe(true)
  })

  it("ends a request: farms can no longer take part or submit, submitted reports stay", async () => {
    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    const b_id_report = await addReport(fdm, farmer, b_id_farm, reportOf(2026))
    await submitReport(fdm, farmer, b_id_request, b_id_farm, b_id_report)
    const b_id_group = await createFarmGroup(fdm, member, organization, "Uitvraag")
    await addFarmToGroup(fdm, member, b_id_group, b_id_farm)

    // Only owners and admins of the organization
    await expect(endDataRequest(fdm, member, b_id_request)).rejects.toThrow()
    await endDataRequest(fdm, admin, b_id_request)

    await expect(getDataRequest(fdm, member, b_id_request)).resolves.toMatchObject({
      b_request_status: "ended",
    })
    const [participant] = await listDataRequestParticipants(fdm, member, b_id_request)
    expect(participant.participation.active).toBe(false)
    // The submitted report stays readable for the organization; the farm stays in the group for it
    await expect(getReport(fdm, member, b_id_report)).resolves.toMatchObject({ b_id_farm })
    expect((await getFarmGroup(fdm, member, b_id_group)).b_id_farms).toEqual([b_id_farm])
    // The farm still sees it as a request it took part in
    const forFarm = await listDataRequestsForFarm(fdm, farmer, b_id_farm)
    expect(forFarm.participating.map((entry) => entry.request.b_request_status)).toEqual(["ended"])

    const later = await addReport(fdm, farmer, b_id_farm, reportOf(2026))
    await expectMessage(
      submitReport(fdm, farmer, b_id_request, b_id_farm, later),
      "This data request has ended",
    )
    await expectMessage(
      joinDataRequest(fdm, farmer, b_id_request, b_id_farm),
      "This data request is closed",
    )
    await expectMessage(
      updateDataRequest(fdm, admin, b_id_request, { b_request_title: "Nieuw" }),
      "An ended data request cannot change",
    )
    await expectMessage(
      endDataRequest(fdm, admin, b_id_request),
      "Only an approved data request can be ended",
    )

    // A new request for the same report type and year can be placed, and replaces the report
    const next = await createDataRequest(fdm, admin, organization, definition)
    await approveDataRequest(fdm, next)
    await joinDataRequest(fdm, farmer, next, b_id_farm)
    const result = await submitReport(fdm, farmer, next, b_id_farm, later)
    expect(result.replaced).toBe(true)
  })

  it("can be ended by either side; submitted reports stay shared", async () => {
    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    const b_id_report = await addReport(fdm, farmer, b_id_farm, reportOf(2026))
    await submitReport(fdm, farmer, b_id_request, b_id_farm, b_id_report)

    await expect(leaveDataRequest(fdm, member, b_id_request, b_id_farm)).rejects.toThrow(DENIED)
    await leaveDataRequest(fdm, admin, b_id_request, b_id_farm)

    await expect(getReport(fdm, member, b_id_report)).resolves.toBeDefined()
    const [participant] = await listDataRequestParticipants(fdm, member, b_id_request)
    expect(participant.participation.active).toBe(false)
    await expectMessage(
      leaveDataRequest(fdm, farmer, b_id_request, b_id_farm),
      "The farm does not take part in this data request",
    )
  })

  it("lets the organization group a taking-part farm, until it leaves", async () => {
    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    const b_id_group = await createFarmGroup(fdm, member, organization, "Uitvraag")
    await addFarmToGroup(fdm, member, b_id_group, b_id_farm)
    expect((await getFarmGroup(fdm, member, b_id_group)).b_id_farms).toEqual([b_id_farm])

    await leaveDataRequest(fdm, farmer, b_id_request, b_id_farm)

    expect((await getFarmGroup(fdm, member, b_id_group)).b_id_farms).toEqual([])
  })

  it("ends the reading of submitted reports after the end date of access", async () => {
    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    const b_id_report = await addReport(fdm, farmer, b_id_farm, reportOf(2026))
    await submitReport(fdm, farmer, b_id_request, b_id_farm, b_id_report)

    await setRequestDates(fdm, b_id_request, {
      b_request_deadline: new Date(Date.now() - 2000),
      b_request_access_end: new Date(Date.now() - 1000),
    })

    await expect(getReport(fdm, member, b_id_report)).rejects.toThrow(DENIED)
    const [participant] = await listDataRequestParticipants(fdm, member, b_id_request)
    expect(participant.submissions).toEqual([
      expect.objectContaining({ b_id_report: null, b_unsharing_reason: "expired" }),
    ])
    // Nothing can be submitted any more, and a closed request is not offered to new farms
    const later = await addReport(fdm, farmer, b_id_farm, reportOf(2026))
    await expectMessage(
      submitReport(fdm, farmer, b_id_request, b_id_farm, later),
      "The end date of access of this data request has passed",
    )
    const newcomer = await seed.createUser("newcomer")
    const newFarm = (await seed.createFarm(newcomer, [square(5.61, 51.91)])).b_id_farm
    await expectMessage(
      joinDataRequest(fdm, newcomer, b_id_request, newFarm),
      "Data request not found",
    )
  })

  it("tells which limited report types a farm may generate for a data request", async () => {
    const limited = `limited_${createId()}`
    await grantReportType(fdm, limited, organization)
    const limitedRequest = await createDataRequest(fdm, admin, organization, {
      ...definition,
      b_report_type: limited,
    })
    await approveDataRequest(fdm, limitedRequest)

    const before = await getLimitedReportTypesForFarm(fdm, farmer, b_id_farm)
    expect(before.limited).toContain(limited)
    expect(before.limited).not.toContain("fertilizer_plan")
    expect(before.requested).not.toContain(limited)

    await joinDataRequest(fdm, farmer, limitedRequest, b_id_farm)
    await expect(getLimitedReportTypesForFarm(fdm, farmer, b_id_farm)).resolves.toMatchObject({
      requested: [limited],
    })

    // Not once the end of access of the request has passed: nothing can be submitted any more
    await setRequestDates(fdm, limitedRequest, {
      b_request_deadline: new Date(Date.now() - 2000),
      b_request_access_end: new Date(Date.now() - 1000),
    })
    const closed = await getLimitedReportTypesForFarm(fdm, farmer, b_id_farm)
    expect(closed.requested).not.toContain(limited)
    await setRequestDates(fdm, limitedRequest, {
      b_request_deadline: null,
      b_request_access_end: null,
    })

    await leaveDataRequest(fdm, farmer, limitedRequest, b_id_farm)
    const after = await getLimitedReportTypesForFarm(fdm, farmer, b_id_farm)
    expect(after.requested).not.toContain(limited)

    // Only users who may read the farm
    await expect(getLimitedReportTypesForFarm(fdm, member, b_id_farm)).rejects.toThrow(DENIED)
  })

  it("does not tell a limited report type as requested once the request ended", async () => {
    const limited = `limited_${createId()}`
    await grantReportType(fdm, limited, organization)
    const limitedRequest = await createDataRequest(fdm, admin, organization, {
      ...definition,
      b_report_type: limited,
    })
    await approveDataRequest(fdm, limitedRequest)
    await joinDataRequest(fdm, farmer, limitedRequest, b_id_farm)

    await endDataRequest(fdm, admin, limitedRequest)

    const ended = await getLimitedReportTypesForFarm(fdm, farmer, b_id_farm)
    expect(ended.requested).not.toContain(limited)
  })

  it("does not list a request that is only for farms with the link, but opens it by link", async () => {
    const linkOnly = await createDataRequest(fdm, admin, organization, {
      ...definition,
      b_request_years: [2025],
      b_request_link_only: true,
    })
    await approveDataRequest(fdm, linkOnly)
    const ids = (entries: { request: { b_id_request: string } }[]) =>
      entries.map((entry) => entry.request.b_id_request)

    const before = await listDataRequestsForFarm(fdm, farmer, b_id_farm)
    expect(ids(before.open)).toContain(b_id_request)
    expect(ids(before.open)).not.toContain(linkOnly)
    // The link opens it for a farm that fits, and the farm can take part
    await expect(getDataRequestForFarm(fdm, farmer, linkOnly, b_id_farm)).resolves.toMatchObject({
      request: { b_request_link_only: true },
    })
    await joinDataRequest(fdm, farmer, linkOnly, b_id_farm)

    const after = await listDataRequestsForFarm(fdm, farmer, b_id_farm)
    expect(ids(after.participating)).toContain(linkOnly)
  })

  it("lets the farm owner decline a request, unseen by the organization, and still join later", async () => {
    const ids = (entries: { request: { b_id_request: string } }[]) =>
      entries.map((entry) => entry.request.b_id_request)
    await expect(declineDataRequest(fdm, member, b_id_request, b_id_farm)).rejects.toThrow(DENIED)

    await declineDataRequest(fdm, farmer, b_id_request, b_id_farm)
    // Declining again changes nothing
    await declineDataRequest(fdm, farmer, b_id_request, b_id_farm)

    const listed = await listDataRequestsForFarm(fdm, farmer, b_id_farm)
    expect(ids(listed.open)).not.toContain(b_id_request)
    expect(ids(listed.declined)).toEqual([b_id_request])
    expect(listed.declined[0]?.b_request_declined).toBeInstanceOf(Date)
    await expect(
      getDataRequestForFarm(fdm, farmer, b_id_request, b_id_farm),
    ).resolves.toMatchObject({ b_request_declined: expect.any(Date), participation: null })
    await expect(listDataRequestParticipants(fdm, member, b_id_request)).resolves.toEqual([])

    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    const joined = await listDataRequestsForFarm(fdm, farmer, b_id_farm)
    expect(ids(joined.participating)).toContain(b_id_request)
    expect(ids(joined.declined)).not.toContain(b_id_request)
    // A request the farm takes part in cannot be declined; it ends the participation instead
    await expectMessage(
      declineDataRequest(fdm, farmer, b_id_request, b_id_farm),
      "The farm takes or took part in this data request",
    )
  })

  it("deletes a request and its participations, and keeps the farm's record of what it shared", async () => {
    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    const b_id_report = await addReport(fdm, farmer, b_id_farm, reportOf(2026))
    await submitReport(fdm, farmer, b_id_request, b_id_farm, b_id_report)
    const b_id_group = await createFarmGroup(fdm, member, organization, "Uitvraag")
    await addFarmToGroup(fdm, member, b_id_group, b_id_farm)

    // Only owners and admins of the organization
    await expect(removeDataRequest(fdm, member, b_id_request)).rejects.toThrow()
    await expect(removeDataRequest(fdm, farmer, b_id_request)).rejects.toThrow()
    await removeDataRequest(fdm, admin, b_id_request)

    // The organization can no longer open the report; the report stays with the farm
    await expect(getReport(fdm, member, b_id_report)).rejects.toThrow(DENIED)
    await expect(getReport(fdm, farmer, b_id_report)).resolves.toMatchObject({ b_id_farm })
    await expect(listReportSharings(fdm, farmer, b_id_farm)).resolves.toEqual([])
    // The sharing is kept as an entry without content, ended because the request was deleted
    await expect(listReceivedReports(fdm, member, organization)).resolves.toEqual([
      expect.objectContaining({
        b_id_farm,
        b_id_report: null,
        b_id_request: null,
        b_unsharing_reason: "request_removed",
      }),
    ])
    await expect(getDataRequest(fdm, admin, b_id_request)).rejects.toThrow(DENIED)
    await expectMessage(
      getDataRequestForFarm(fdm, farmer, b_id_request, b_id_farm),
      "Data request not found",
    )
    expect((await getFarmGroup(fdm, member, b_id_group)).b_id_farms).toEqual([])
  })

  it("tells an admin of the organization whom to notify about a change", async () => {
    const other = (await seed.createFarm(farmer, [square(5.62, 51.92)])).b_id_farm
    // Only owners and admins of the organization
    await expect(getDataRequestNotification(fdm, member, b_id_request)).rejects.toThrow()
    await expect(getDataRequestNotification(fdm, farmer, b_id_request)).rejects.toThrow()
    // No farm takes part yet
    await expect(getDataRequestNotification(fdm, admin, b_id_request)).resolves.toMatchObject({
      b_request_title: definition.b_request_title,
      farms: [],
    })

    await joinDataRequest(fdm, farmer, b_id_request, b_id_farm)
    await joinDataRequest(fdm, farmer, b_id_request, other)
    const b_id_report = await addReport(fdm, farmer, other, reportOf(2026))
    await submitReport(fdm, farmer, b_id_request, other, b_id_report)
    await leaveDataRequest(fdm, farmer, b_id_request, other)

    // A farm that takes part, and a farm that left but whose report is still shared
    const notification = await getDataRequestNotification(fdm, admin, b_id_request)
    expect(notification.organization_name).not.toBe("")
    expect(notification.farms.map((farm) => farm.b_id_farm).sort()).toEqual(
      [b_id_farm, other].sort(),
    )
    for (const farm of notification.farms) {
      expect(farm.recipients).toEqual([expect.stringMatching(/^farmer-.*@example\.com$/)])
    }

    // One farm, also after its participation ended
    const one = await getDataRequestNotification(fdm, admin, b_id_request, other)
    expect(one.farms.map((farm) => farm.b_id_farm)).toEqual([other])
    const unrelated = (await seed.createFarm(farmer, [square(5.63, 51.93)])).b_id_farm
    await expect(
      getDataRequestNotification(fdm, admin, b_id_request, unrelated),
    ).resolves.toMatchObject({ farms: [] })
  })
})
