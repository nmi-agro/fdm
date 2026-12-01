/**
 * Sharing a report with an organization (`farm.$b_id_farm.reports`) and reading it as a member of
 * that organization (`organization.$slug.reports`, `...reports.$b_id_report`, the downloads): the
 * member reads the shared report and nothing else of the farm, and loses it when it is withdrawn.
 */
import { addReport, createFdmAuth } from "@nmi-agro/fdm-core"
import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { auth } from "~/lib/auth.server"
import { fdm } from "~/lib/fdm.server"
import { loader as jsonLoader } from "~/routes/api.report.download.$b_id_report[.]json"
import { loader as fieldsTableLoader } from "~/routes/farm.$b_id_farm.$calendar.field"
import {
  action as farmReportsAction,
  loader as farmReportsLoader,
} from "~/routes/farm.$b_id_farm.reports"
import { loader as farmSettingsLoader } from "~/routes/farm.$b_id_farm.settings.properties"
import { loader as inboxLoader } from "~/routes/organization.$slug.reports"
import { loader as viewerLoader } from "~/routes/organization.$slug.reports.$b_id_report"
import {
  actionArgs as baseActionArgs,
  loaderArgs as baseLoaderArgs,
  runRoute,
  type SeededUser,
  seedUserWithFarm,
} from "../helpers"
import { signInAs } from "../session"

// These routes type their arguments with the generated route types
const loaderArgs = (...args: Parameters<typeof baseLoaderArgs>) => baseLoaderArgs(...args) as never
const actionArgs = (...args: Parameters<typeof baseActionArgs>) => baseActionArgs(...args) as never

let farmer: SeededUser
let member: SeededUser
let organization: { id: string; slug: string; name: string }
let shared: string
let notShared: string

/** A synthetic report of the farmer's farm. */
async function addSyntheticReport(year: number) {
  return await addReport(fdm, farmer.user.id, farmer.ids.farm, {
    b_report_type: "fertilizer_plan",
    b_report_year: year,
    b_report_parameters: {},
    b_report_hash: `hash-${year}`,
    b_report_input: { secret: "collected input" },
    b_report_output: { schemaVersion: "1.0.0", year },
    b_report_schema_version: "1.0.0",
    b_report_file_path: `reports/test-${randomUUID()}.pdf`,
  })
}

const farmReportsPath = () => `/farm/${farmer.ids.farm}/reports`

beforeAll(async () => {
  farmer = await seedUserWithFarm("farmer")
  member = await seedUserWithFarm("orgmember")

  const slug = `report-org-${randomUUID().slice(0, 8)}`
  const created = await createFdmAuth(
    fdm,
    undefined,
    undefined,
    undefined,
    true,
  ).api.createOrganization({
    body: { name: "Test Waterschap", slug, userId: member.user.id },
  })
  if (!created) throw new Error("The organization could not be created")
  organization = { id: created.id, slug, name: "Test Waterschap" }

  shared = await addSyntheticReport(2030)
  notShared = await addSyntheticReport(2031)

  // The organization pages look the organization up through better-auth with the session cookie,
  // which the tests do not have; answer for the signed-in member
  vi.spyOn(auth.api, "listOrganizations").mockImplementation((async () => [
    { ...organization, logo: null, createdAt: new Date(), metadata: undefined },
  ]) as unknown as typeof auth.api.listOrganizations)
})

afterAll(() => {
  vi.restoreAllMocks()
})

describe("sharing a report", () => {
  it("lets the farm owner share a report with an organization", async () => {
    signInAs(farmer.user)
    const { status } = await runRoute(() =>
      farmReportsAction(
        actionArgs(
          farmReportsPath(),
          { b_id_farm: farmer.ids.farm },
          {
            intent: "share_report",
            b_id_report: shared,
            organization: organization.slug,
          },
        ),
      ),
    )
    expect(status).toBe(200)

    const { data } = await runRoute(() =>
      farmReportsLoader(loaderArgs(farmReportsPath(), { b_id_farm: farmer.ids.farm })),
    )
    const reports = (data as { reports: { b_id_report: string; sharedWith: unknown[] }[] }).reports
    expect(reports.find((r) => r.b_id_report === shared)?.sharedWith).toEqual([
      expect.objectContaining({ b_id_organization: organization.id }),
    ])
  })

  it("lets a member read the shared report, without its input", async () => {
    signInAs(member.user)
    const inbox = await runRoute(() =>
      inboxLoader(
        loaderArgs(`/organization/${organization.slug}/reports`, { slug: organization.slug }),
      ),
    )
    expect(inbox.status).toBe(200)
    expect((inbox.data as { reports: unknown[] }).reports).toEqual([
      expect.objectContaining({ b_id_report: shared, b_id_farm: farmer.ids.farm }),
    ])

    const viewer = await runRoute(() =>
      viewerLoader(
        loaderArgs(`/organization/${organization.slug}/reports/${shared}`, {
          slug: organization.slug,
          b_id_report: shared,
        }),
      ),
    )
    expect(viewer.status).toBe(200)

    const json = await jsonLoader(
      loaderArgs(`/api/report/download/${shared}.json`, { b_id_report: shared }) as never,
    )
    expect(json).toBeInstanceOf(Response)
    const body = await (json as Response).text()
    expect(body).toContain('"year": 2030')
    expect(body).not.toContain("collected input")
  })

  it("gives the member nothing else of the farm", async () => {
    signInAs(member.user)
    const farmReports = await runRoute(() =>
      farmReportsLoader(loaderArgs(farmReportsPath(), { b_id_farm: farmer.ids.farm })),
    )
    expect(farmReports.status).toBe(403)
    const farmSettings = await runRoute(() =>
      farmSettingsLoader(
        loaderArgs(`/farm/${farmer.ids.farm}/settings/properties`, { b_id_farm: farmer.ids.farm }),
      ),
    )
    expect(farmSettings.status).toBe(403)
    const calendar = String(farmer.ids.year)
    const fields = await runRoute(() =>
      fieldsTableLoader(
        loaderArgs(`/farm/${farmer.ids.farm}/${calendar}/field`, {
          b_id_farm: farmer.ids.farm,
          calendar,
        }),
      ),
    )
    expect(fields.status).toBe(403)

    // Another report of the farm (another year): not in the inbox, and not readable directly
    const otherReport = await runRoute(() =>
      viewerLoader(
        loaderArgs(`/organization/${organization.slug}/reports/${notShared}`, {
          slug: organization.slug,
          b_id_report: notShared,
        }),
      ),
    )
    expect(otherReport.status).toBe(404)
    const otherJson = await runRoute(() =>
      jsonLoader(loaderArgs(`/api/report/download/${notShared}.json`, { b_id_report: notShared })),
    )
    expect(otherJson.status).toBe(403)
  })

  it("ends the reading when the farm owner withdraws the report", async () => {
    signInAs(farmer.user)
    const { status } = await runRoute(() =>
      farmReportsAction(
        actionArgs(
          farmReportsPath(),
          { b_id_farm: farmer.ids.farm },
          {
            intent: "withdraw_report",
            b_id_report: shared,
            b_id_organization: organization.id,
          },
        ),
      ),
    )
    expect(status).toBe(200)

    signInAs(member.user)
    const viewer = await runRoute(() =>
      viewerLoader(
        loaderArgs(`/organization/${organization.slug}/reports/${shared}`, {
          slug: organization.slug,
          b_id_report: shared,
        }),
      ),
    )
    expect(viewer.status).toBe(404)
    const json = await runRoute(() =>
      jsonLoader(loaderArgs(`/api/report/download/${shared}.json`, { b_id_report: shared })),
    )
    expect(json.status).toBe(403)
    const inbox = await runRoute(() =>
      inboxLoader(
        loaderArgs(`/organization/${organization.slug}/reports`, { slug: organization.slug }),
      ),
    )
    expect((inbox.data as { reports: unknown[] }).reports).toEqual([
      expect.objectContaining({ b_id_report: null, b_unsharing_reason: "withdrawn" }),
    ])
  })
})
