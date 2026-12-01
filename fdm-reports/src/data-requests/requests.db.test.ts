import type { FdmType } from "@nmi-agro/fdm-core"
import { createId, fdmSchema } from "@nmi-agro/fdm-core"
import { eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import { createSeeder, createTestFdm, region } from "../tests/db-helpers"
import { createDataRequest, getDataRequest, listDataRequests, updateDataRequest } from "./requests"

const DENIED = "Principal does not have permission to perform this action"

/** handleError-style errors wrap the cause; assert on the message anywhere in the chain. */
async function expectMessage(promise: Promise<unknown>, text: string) {
  const error = await promise.then(
    () => undefined,
    (e: Error) => e,
  )
  expect(error).toBeDefined()
  const messages: string[] = []
  let current: unknown = error
  while (current instanceof Error) {
    messages.push(current.message)
    current = current.cause
  }
  expect(messages.join(" | ")).toContain(text)
}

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
      b_request_version: 1,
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

  it("keeps earlier versions when a request changes", async () => {
    const b_id_request = await createDataRequest(fdm, owner, organization, definition)

    await updateDataRequest(fdm, admin, b_id_request, {
      ...definition,
      b_request_years: [2026, 2027],
    })

    const request = await getDataRequest(fdm, member, b_id_request)
    expect(request.b_request_version).toBe(2)
    expect(request.b_request_years).toEqual([2026, 2027])
    const versions = await fdm
      .select({ version: fdmSchema.dataRequestVersions.b_request_version })
      .from(fdmSchema.dataRequestVersions)
      .where(eq(fdmSchema.dataRequestVersions.b_id_request, b_id_request))
    expect(versions.map((v: { version: number }) => v.version).sort()).toEqual([1, 2])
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
    await expectMessage(
      createDataRequest(fdm, admin, organization, { ...definition, b_report_type: "unknown" }),
      "Unknown report type: unknown",
    )

    const other = await seed.createOrganization(owner)
    await fdm
      .insert(fdmSchema.reportTypeAudiences)
      .values({ b_report_type: "fertilizer_plan", b_id_organization: other })
    try {
      await expectMessage(
        createDataRequest(fdm, admin, organization, definition),
        "This report type is not available to this organization",
      )
    } finally {
      await fdm
        .delete(fdmSchema.reportTypeAudiences)
        .where(eq(fdmSchema.reportTypeAudiences.b_id_organization, other))
    }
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
    await expect(getDataRequest(fdm, member, createId())).rejects.toThrow(DENIED)
  })
})
