import { eq, inArray } from "drizzle-orm"
import { beforeEach, describe, expect, inject, it } from "vitest"
import type { FdmType } from "./fdm.types"
import type { ReportToAdd } from "./report.types"
import { grantRole } from "./authorization"
import { grantReportType } from "./data-request.test-helpers"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import * as authZSchema from "./db/schema-authz"
import { addFarm, getFarm, getFarms, removeFarm } from "./farm"
import { createFdmServer } from "./fdm-server"
import { getFields } from "./field"
import { createId } from "./id"
import { addReport, getReport, getReports, removeReport } from "./report"
import {
  getSharingNotification,
  isReportTypeAvailable,
  listReceivedReports,
  listReportSharings,
  replaceSharedReport,
  shareReport,
  withdrawReport,
} from "./report-sharing"

const DENIED = "Principal does not have permission to perform this action"

/** handleError wraps the original error as `cause`; assert on its message. */
const expectCause = async (promise: Promise<unknown>, text: string) => {
  const error = await promise.then(
    () => undefined,
    (e: Error) => e,
  )
  expect(error).toBeDefined()
  expect((error?.cause as Error | undefined)?.message).toContain(text)
}

/** A synthetic report of the given type and year. */
function reportOf(b_report_year: number, b_report_type = "fertilizer_plan"): ReportToAdd {
  return {
    b_report_type,
    b_report_year,
    b_report_parameters: {},
    b_report_hash: `hash-${b_report_type}-${b_report_year}`,
    b_report_input: { secret: "collected input" },
    b_report_output: { year: b_report_year, fields: [] },
    b_report_schema_version: "1.0.0",
    b_report_file_path: `reports/${b_report_type}-${b_report_year}.pdf`,
  }
}

describe("report sharing", () => {
  let fdm: FdmType
  let owner_id: string
  let member_id: string
  let b_id_organization: string
  let b_id_farm: string
  let year: number

  /** Creates a user and returns its ID. */
  async function createUser(): Promise<string> {
    const id = createId()
    await fdm.insert(authNSchema.user).values({
      id,
      name: `sharing-${id}`,
      email: `sharing-${id.toLowerCase()}@example.com`,
    })
    return id
  }

  /** Creates an organization with one member, who is its owner. */
  async function createOrganization(member: string): Promise<string> {
    const id = createId()
    await fdm.insert(authNSchema.organization).values({
      id,
      name: `Sharing Org ${id}`,
      slug: `sharing-org-${id.toLowerCase()}`,
      createdAt: new Date(),
    })
    await fdm.insert(authNSchema.member).values({
      id: createId(),
      organizationId: id,
      userId: member,
      role: "owner",
      createdAt: new Date(),
    })
    return id
  }

  beforeEach(async () => {
    fdm = createFdmServer(
      inject("host"),
      inject("port"),
      inject("user"),
      inject("password"),
      inject("database"),
    )
    owner_id = createId()
    member_id = await createUser()
    b_id_organization = await createOrganization(member_id)
    b_id_farm = await addFarm(fdm, owner_id, "Farm for Sharing", null, null, null)
    year = 2033 + Math.floor(Math.random() * 1000)
  })

  describe("shareReport", () => {
    it("lets the members of the organization read the report, without its input", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))

      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      const report = await getReport(fdm, member_id, b_id_report)
      expect(report?.b_report_output).toEqual({ year, fields: [] })
      expect(report?.b_id_farm).toBe(b_id_farm)
      expect(report?.b_name_farm).toBe("Farm for Sharing")
      expect(report).not.toHaveProperty("b_report_input")
    })

    it("gives the organization nothing else of the farm", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      const other_year = await addReport(fdm, owner_id, b_id_farm, reportOf(year + 1))
      const other_type = await addReport(fdm, owner_id, b_id_farm, reportOf(year, "other_type"))

      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      await expect(getFarm(fdm, member_id, b_id_farm)).rejects.toThrow(DENIED)
      await expect(getFields(fdm, member_id, b_id_farm)).rejects.toThrow(DENIED)
      await expect(getReports(fdm, member_id, b_id_farm)).rejects.toThrow(DENIED)
      await expect(getReport(fdm, member_id, other_year)).rejects.toThrow(DENIED)
      await expect(getReport(fdm, member_id, other_type)).rejects.toThrow(DENIED)
      await expect(getFarms(fdm, b_id_organization)).resolves.toEqual([])
    })

    it("can only be done by a principal that may share the farm", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      const advisor_id = createId()
      const researcher_id = createId()
      await grantRole(fdm, "farm", "advisor", b_id_farm, advisor_id)
      await grantRole(fdm, "farm", "researcher", b_id_farm, researcher_id)

      await expect(shareReport(fdm, advisor_id, b_id_report, b_id_organization)).rejects.toThrow(
        DENIED,
      )
      await expect(shareReport(fdm, researcher_id, b_id_report, b_id_organization)).rejects.toThrow(
        DENIED,
      )
      await expect(getReport(fdm, member_id, b_id_report)).rejects.toThrow(DENIED)
    })

    it("only shares with an organization", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      const user_id = await createUser()

      await expectCause(
        shareReport(fdm, owner_id, b_id_report, user_id),
        "Reports can only be shared with an organization",
      )
      await expect(getReport(fdm, user_id, b_id_report)).rejects.toThrow(DENIED)
    })

    it("refuses to share a report twice with the same organization", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      await expectCause(
        shareReport(fdm, owner_id, b_id_report, b_id_organization),
        "Report is already shared with this organization",
      )
    })

    it("replaces a report of the same type and year that the organization holds", async () => {
      const earlier = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, earlier, b_id_organization)
      const newer = await addReport(fdm, owner_id, b_id_farm, reportOf(year))

      const result = await shareReport(fdm, owner_id, newer, b_id_organization)

      expect(result.replaced).toBe(true)
      await expect(getReport(fdm, member_id, earlier)).rejects.toThrow(DENIED)
      const received = await listReceivedReports(fdm, member_id, b_id_organization)
      expect(received.map((r) => r.b_unsharing_reason).sort()).toEqual([null, "replaced"].sort())
    })

    it("refuses an older report while the organization holds a newer one", async () => {
      const older = await addReport(
        fdm,
        owner_id,
        b_id_farm,
        reportOf(year),
        new Date("2030-01-01"),
      )
      const newer = await addReport(
        fdm,
        owner_id,
        b_id_farm,
        reportOf(year),
        new Date("2030-03-01"),
      )
      await shareReport(fdm, owner_id, newer, b_id_organization)

      await expectCause(
        shareReport(fdm, owner_id, older, b_id_organization),
        "A newer report of this type and year is shared with this organization",
      )
      await expectCause(
        replaceSharedReport(fdm, owner_id, older),
        "No earlier report of this type and year is shared",
      )
      await expect(getReport(fdm, member_id, newer)).resolves.toBeDefined()
    })

    it("does not tell a principal without access whether a report exists", async () => {
      const outsider_id = await createUser()
      for (const b_id_report of [
        await addReport(fdm, owner_id, b_id_farm, reportOf(year)),
        "unknown-report",
      ]) {
        await expect(shareReport(fdm, outsider_id, b_id_report, b_id_organization)).rejects.toThrow(
          DENIED,
        )
        await expect(replaceSharedReport(fdm, outsider_id, b_id_report)).rejects.toThrow(DENIED)
        await expect(
          withdrawReport(fdm, outsider_id, b_id_report, b_id_organization),
        ).rejects.toThrow(DENIED)
      }
      await expect(getSharingNotification(fdm, outsider_id, "unknown-sharing")).rejects.toThrow(
        DENIED,
      )
    })
  })

  describe("removed organizations and farms", () => {
    it("lets the farm delete a report shared with an organization that no longer exists", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      await fdm
        .delete(authNSchema.member)
        .where(eq(authNSchema.member.organizationId, b_id_organization))
      await fdm
        .delete(authNSchema.organization)
        .where(eq(authNSchema.organization.id, b_id_organization))

      await expect(listReportSharings(fdm, owner_id, b_id_farm)).resolves.toEqual([])
      await expect(removeReport(fdm, owner_id, b_id_report)).resolves.toBeUndefined()
    })

    it("ends the reading when the farm is removed", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      await removeFarm(fdm, owner_id, b_id_farm)

      await expect(getReport(fdm, member_id, b_id_report)).rejects.toThrow(DENIED)
    })
  })

  describe("withdrawReport", () => {
    it("ends the reading and leaves the organization an entry without content", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      await withdrawReport(fdm, owner_id, b_id_report, b_id_organization)

      await expect(getReport(fdm, member_id, b_id_report)).rejects.toThrow(DENIED)
      const received = await listReceivedReports(fdm, member_id, b_id_organization)
      expect(received).toEqual([
        expect.objectContaining({
          b_id_report: null,
          b_id_farm,
          b_name_farm: "Farm for Sharing",
          b_report_type: "fertilizer_plan",
          b_report_year: year,
          b_unsharing_reason: "withdrawn",
          b_unsharing_date: expect.any(Date),
        }),
      ])
    })

    it("can only be done by a principal that may share the farm", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      await expect(withdrawReport(fdm, member_id, b_id_report, b_id_organization)).rejects.toThrow(
        DENIED,
      )
      await expect(getReport(fdm, member_id, b_id_report)).resolves.toBeDefined()
    })

    it("refuses a report that is not shared with the organization", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))

      await expectCause(
        withdrawReport(fdm, owner_id, b_id_report, b_id_organization),
        "Report is not shared with this organization",
      )
    })

    it("allows sharing the report again", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, b_id_report, b_id_organization)
      await withdrawReport(fdm, owner_id, b_id_report, b_id_organization)

      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      await expect(getReport(fdm, member_id, b_id_report)).resolves.toBeDefined()
    })
  })

  describe("audit log", () => {
    it("records sharing, opening and withdrawing", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, b_id_report, b_id_organization)
      await getReport(fdm, member_id, b_id_report)
      await withdrawReport(fdm, owner_id, b_id_report, b_id_organization)

      const entries = await fdm
        .select({
          audit_origin: authZSchema.audit.audit_origin,
          principal_id: authZSchema.audit.principal_id,
          granting_resource: authZSchema.audit.granting_resource,
          allowed: authZSchema.audit.allowed,
        })
        .from(authZSchema.audit)
        .where(inArray(authZSchema.audit.target_resource_id, [b_id_report, b_id_farm]))
      expect(entries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ audit_origin: "shareReport", principal_id: owner_id }),
          expect.objectContaining({
            audit_origin: "getReport",
            principal_id: member_id,
            granting_resource: "report",
            allowed: true,
          }),
          expect.objectContaining({ audit_origin: "withdrawReport", principal_id: owner_id }),
        ]),
      )
    })
  })

  describe("replaceSharedReport", () => {
    it("shares a newer report in place of the earlier one, at every organization", async () => {
      const other_member_id = await createUser()
      const other_organization = await createOrganization(other_member_id)
      const earlier = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, earlier, b_id_organization)
      await shareReport(fdm, owner_id, earlier, other_organization)
      const newer = await addReport(fdm, owner_id, b_id_farm, reportOf(year))

      const sharings = await replaceSharedReport(fdm, owner_id, newer)

      expect(sharings.map((s) => s.b_id_organization).sort()).toEqual(
        [b_id_organization, other_organization].sort(),
      )
      await expect(getReport(fdm, member_id, newer)).resolves.toBeDefined()
      await expect(getReport(fdm, other_member_id, newer)).resolves.toBeDefined()
      await expect(getReport(fdm, member_id, earlier)).rejects.toThrow(DENIED)
      const received = await listReceivedReports(fdm, member_id, b_id_organization)
      expect(received.filter((r) => r.b_unsharing_reason === null)).toEqual([
        expect.objectContaining({ b_id_report: newer }),
      ])
      expect(received.filter((r) => r.b_unsharing_reason === "replaced")).toEqual([
        expect.objectContaining({ b_id_report: null, b_unsharing_date: expect.any(Date) }),
      ])
    })

    it("refuses a report without an earlier shared report of the same type and year", async () => {
      const earlier = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, earlier, b_id_organization)
      const other_year = await addReport(fdm, owner_id, b_id_farm, reportOf(year + 1))

      await expectCause(
        replaceSharedReport(fdm, owner_id, other_year),
        "No earlier report of this type and year is shared",
      )
    })

    it("can only be done by a principal that may share the farm", async () => {
      const earlier = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, earlier, b_id_organization)
      const newer = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      const advisor_id = createId()
      await grantRole(fdm, "farm", "advisor", b_id_farm, advisor_id)

      await expect(replaceSharedReport(fdm, advisor_id, newer)).rejects.toThrow(DENIED)
    })
  })

  describe("removeReport", () => {
    it("refuses a shared report, and keeps the entry of the organization after withdrawing", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      await expectCause(
        removeReport(fdm, owner_id, b_id_report),
        "Report is shared; withdraw it first",
      )

      await withdrawReport(fdm, owner_id, b_id_report, b_id_organization)
      await removeReport(fdm, owner_id, b_id_report)

      const received = await listReceivedReports(fdm, member_id, b_id_organization)
      expect(received).toEqual([
        expect.objectContaining({ b_id_report: null, b_unsharing_reason: "withdrawn" }),
      ])
    })
  })

  describe("getSharingNotification", () => {
    it("addresses the owners and admins of the organization, not its other members", async () => {
      const admin_id = await createUser()
      const plain_member_id = await createUser()
      for (const [userId, role] of [
        [admin_id, "admin"],
        [plain_member_id, "member"],
      ]) {
        await fdm.insert(authNSchema.member).values({
          id: createId(),
          organizationId: b_id_organization,
          userId,
          role,
          createdAt: new Date(),
        })
      }
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      const { b_id_sharing } = await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      const notification = await getSharingNotification(fdm, owner_id, b_id_sharing)

      expect(notification).toEqual({
        organization_name: `Sharing Org ${b_id_organization}`,
        organization_slug: `sharing-org-${b_id_organization.toLowerCase()}`,
        b_name_farm: "Farm for Sharing",
        b_report_type: "fertilizer_plan",
        b_report_year: year,
        b_report_date: expect.any(Date),
        recipients: expect.arrayContaining([
          `sharing-${member_id.toLowerCase()}@example.com`,
          `sharing-${admin_id.toLowerCase()}@example.com`,
        ]),
      })
      expect(notification.recipients).toHaveLength(2)
    })

    it("is only for principals that may share the farm", async () => {
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      const { b_id_sharing } = await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      await expect(getSharingNotification(fdm, member_id, b_id_sharing)).rejects.toThrow(DENIED)
    })
  })

  describe("listReportSharings", () => {
    it("lists the organizations each report of the farm is shared with now", async () => {
      const shared = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      const withdrawn = await addReport(fdm, owner_id, b_id_farm, reportOf(year + 1))
      await shareReport(fdm, owner_id, shared, b_id_organization)
      await shareReport(fdm, owner_id, withdrawn, b_id_organization)
      await withdrawReport(fdm, owner_id, withdrawn, b_id_organization)
      const advisor_id = createId()
      await grantRole(fdm, "farm", "advisor", b_id_farm, advisor_id)

      const sharings = await listReportSharings(fdm, advisor_id, b_id_farm)

      expect(sharings).toEqual([
        {
          b_id_sharing: expect.any(String),
          b_id_report: shared,
          b_id_organization,
          organization_name: `Sharing Org ${b_id_organization}`,
          organization_slug: `sharing-org-${b_id_organization.toLowerCase()}`,
          organization_logo: null,
          organization_is_verified: false,
          b_sharing_date: expect.any(Date),
          b_id_request: null,
        },
      ])
    })

    it("is only for principals that may read the farm", async () => {
      await expect(listReportSharings(fdm, member_id, b_id_farm)).rejects.toThrow(DENIED)
    })
  })

  describe("listReceivedReports", () => {
    it("lists the current reports with their farm and the date of the snapshot", async () => {
      const b_report_date = new Date("2030-03-01T10:00:00Z")
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year), b_report_date)
      await shareReport(fdm, owner_id, b_id_report, b_id_organization)

      const received = await listReceivedReports(fdm, member_id, b_id_organization)

      expect(received).toEqual([
        {
          b_id_sharing: expect.any(String),
          b_id_report,
          b_id_farm,
          b_name_farm: "Farm for Sharing",
          b_report_type: "fertilizer_plan",
          b_report_year: year,
          b_report_date,
          b_report_schema_version: "1.0.0",
          b_sharing_date: expect.any(Date),
          b_unsharing_reason: null,
          b_unsharing_date: null,
          b_id_request: null,
        },
      ])
    })

    it("is only for members of the organization", async () => {
      const outsider_id = await createUser()
      await expect(listReceivedReports(fdm, outsider_id, b_id_organization)).rejects.toThrow(DENIED)
    })
  })

  describe("reports submitted for a data request", () => {
    /** A data request of the organization with one version, which the farm accepted. */
    async function createRequest(b_request_access_end: Date | null) {
      const b_id_request = createId()
      const b_id_request_version = createId()
      await fdm.insert(schema.dataRequests).values({ b_id_request, b_id_organization })
      await fdm.insert(schema.dataRequestVersions).values({
        b_id_request_version,
        b_id_request,
        b_request_version: 1,
        b_request_title: "Test request",
        b_request_purpose: "Testing",
        b_report_type: "fertilizer_plan",
        b_request_years: [year, year + 1],
        b_request_access_end,
        b_created_by: member_id,
      })
      await fdm.insert(schema.dataRequestJoining).values({
        b_id_request,
        b_id_farm,
        b_id_request_version,
        b_joined_by: owner_id,
      })
      return b_id_request
    }

    it("are refused when the farm does not take part, or the request is of another organization", async () => {
      const b_id_request = await createRequest(null)
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      const other_organization = await createOrganization(await createUser())

      await expectCause(
        shareReport(fdm, owner_id, b_id_report, other_organization, { b_id_request }),
        "The farm does not take part in this data request",
      )
      await fdm.insert(schema.dataRequestLeaving).values({
        b_id_request,
        b_id_farm,
        b_leaved_by: owner_id,
      })
      await expectCause(
        shareReport(fdm, owner_id, b_id_report, b_id_organization, { b_id_request }),
        "The farm does not take part in this data request",
      )
    })

    it("are linked to their data request", async () => {
      const b_id_request = await createRequest(null)
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year))

      await shareReport(fdm, owner_id, b_id_report, b_id_organization, { b_id_request })

      const received = await listReceivedReports(fdm, member_id, b_id_organization)
      expect(received).toEqual([expect.objectContaining({ b_id_report, b_id_request })])
    })

    it("can be read until the end date of access, and then expire", async () => {
      const open = await createRequest(new Date(Date.now() + 86_400_000))
      const ended = await createRequest(new Date(Date.now() + 86_400_000))
      const readable = await addReport(fdm, owner_id, b_id_farm, reportOf(year))
      const expired = await addReport(fdm, owner_id, b_id_farm, reportOf(year + 1))
      await shareReport(fdm, owner_id, readable, b_id_organization, { b_id_request: open })
      await shareReport(fdm, owner_id, expired, b_id_organization, { b_id_request: ended })
      // The end date of access passes
      await fdm
        .update(schema.dataRequestVersions)
        .set({ b_request_access_end: new Date(Date.now() - 1000) })
        .where(eq(schema.dataRequestVersions.b_id_request, ended))

      await expect(getReport(fdm, member_id, readable)).resolves.toBeDefined()
      await expect(getReport(fdm, member_id, expired)).rejects.toThrow(DENIED)
      const received = await listReceivedReports(fdm, member_id, b_id_organization)
      expect(received).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ b_id_report: readable, b_unsharing_reason: null }),
          expect.objectContaining({ b_id_report: null, b_unsharing_reason: "expired" }),
        ]),
      )
      // The farm sees the sharing ended too, and can delete the report
      const sharings = await listReportSharings(fdm, owner_id, b_id_farm)
      expect(sharings.map((sharing) => sharing.b_id_report)).toEqual([readable])
      await expect(removeReport(fdm, owner_id, expired)).resolves.toBeUndefined()
    })
  })

  describe("report types for some organizations only", () => {
    it("can only be shared with the organizations of their audience", async () => {
      const restricted = `restricted_${createId()}`
      const other_member = await createUser()
      const other_organization = await createOrganization(other_member)
      await grantReportType(fdm, restricted, other_organization)
      const b_id_report = await addReport(fdm, owner_id, b_id_farm, reportOf(year, restricted))

      await expectCause(
        shareReport(fdm, owner_id, b_id_report, b_id_organization),
        "This report type is not available to this organization",
      )
      await expect(
        shareReport(fdm, owner_id, b_id_report, other_organization),
      ).resolves.toBeDefined()

      await expect(
        isReportTypeAvailable(fdm, other_member, restricted, other_organization),
      ).resolves.toBe(true)
      await expect(
        isReportTypeAvailable(fdm, member_id, restricted, b_id_organization),
      ).resolves.toBe(false)
      await expect(
        isReportTypeAvailable(fdm, member_id, "fertilizer_plan", b_id_organization),
      ).resolves.toBe(true)
      // Only members of the organization may ask
      await expect(
        isReportTypeAvailable(fdm, member_id, restricted, other_organization),
      ).rejects.toThrow(DENIED)
    })

    it("is available to every organization again once its last grant is revoked", async () => {
      const restricted = `restricted_${createId()}`
      const other_member = await createUser()
      const other_organization = await createOrganization(other_member)
      const first = await grantReportType(fdm, restricted, other_organization)
      const second = await grantReportType(fdm, restricted, other_organization)
      const revoke = (b_id_granting: string) =>
        fdm.insert(schema.reportTypeRevoking).values({ b_id_granting, b_revoked_by: "operator" })

      // One grant left: still limited to that organization
      await revoke(first)
      await expect(
        isReportTypeAvailable(fdm, other_member, restricted, other_organization),
      ).resolves.toBe(true)
      await expect(
        isReportTypeAvailable(fdm, member_id, restricted, b_id_organization),
      ).resolves.toBe(false)

      // No grant left: available to every organization
      await revoke(second)
      await expect(
        isReportTypeAvailable(fdm, member_id, restricted, b_id_organization),
      ).resolves.toBe(true)
    })
  })
})
