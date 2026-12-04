/**
 * Data requests ("uitvragen") from both sides: an admin of a verified organization places a
 * request (`organization.$slug.requests.*`), a farm finds it, joins and submits a report
 * (`farm.$b_id_farm.reports`, `farm.requests.$b_id_request`, `farm.$b_id_farm.requests.*`), and
 * the organization sees the farm and downloads the submitted report.
 */
import { addReport, createFdmAuth } from "@nmi-agro/fdm-core"
import { sql } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { auth } from "~/lib/auth.server"
import { countRequestsNeedingAttention } from "~/lib/data-request.server"
import { sendEmail } from "~/lib/email.server"
import { fdm } from "~/lib/fdm.server"
import { loader as downloadLoader } from "~/routes/api.organization.$slug.requests.$b_id_request.download[.]json"
import { loader as farmReportsLoader } from "~/routes/farm.$b_id_farm.reports"
import {
  action as farmRequestAction,
  loader as farmRequestLoader,
} from "~/routes/farm.$b_id_farm.requests.$b_id_request"
import { loader as invitationLoader } from "~/routes/farm.requests.$b_id_request"
import {
  action as requestAction,
  loader as requestLoader,
} from "~/routes/organization.$slug.requests.$b_id_request._index"
import { loader as requestsLoader } from "~/routes/organization.$slug.requests._index"
import {
  action as newRequestAction,
  loader as newRequestLoader,
} from "~/routes/organization.$slug.requests.new"
import {
  actionArgs as baseActionArgs,
  loaderArgs as baseLoaderArgs,
  runRoute,
  type SeededUser,
  seedUserWithFarm,
  TEST_ORIGIN,
} from "../helpers"
import { signInAs } from "../session"

// The e-mails to farm owners are recorded instead of sent
vi.mock("~/lib/email.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/lib/email.server")>()),
  sendEmail: vi.fn(async () => {}),
}))

// These routes type their arguments with the generated route types
const loaderArgs = (...args: Parameters<typeof baseLoaderArgs>) => baseLoaderArgs(...args) as never
const actionArgs = (...args: Parameters<typeof baseActionArgs>) => baseActionArgs(...args) as never

/** Action arguments for a form with repeated fields, such as the years of a request. */
function formArgs(path: string, params: Record<string, string>, form: [string, string][]) {
  const url = new URL(path, TEST_ORIGIN)
  return {
    request: new Request(url, { method: "POST", body: new URLSearchParams(form) }),
    url,
    params,
    context: {},
    unstable_pattern: "",
  } as never
}

const YEAR = 2032

let farmer: SeededUser
let admin: SeededUser
let organization: { id: string; slug: string; name: string }
let b_id_request: string
let b_id_report: string

beforeAll(async () => {
  farmer = await seedUserWithFarm("farmer")
  admin = await seedUserWithFarm("orgadmin")

  const slug = `request-org-${randomUUID().slice(0, 8)}`
  const created = await createFdmAuth(
    fdm,
    undefined,
    undefined,
    undefined,
    true,
  ).api.createOrganization({
    body: { name: "Test Drinkwaterbedrijf", slug, userId: admin.user.id },
  })
  if (!created) throw new Error("The organization could not be created")
  organization = { id: created.id, slug, name: "Test Drinkwaterbedrijf" }

  b_id_report = await addReport(fdm, farmer.user.id, farmer.ids.farm, {
    b_report_type: "fertilizer_plan",
    b_report_year: YEAR,
    b_report_parameters: {},
    b_report_hash: `hash-${YEAR}`,
    b_report_input: { secret: "collected input" },
    b_report_output: { schemaVersion: "1.0.0", year: YEAR },
    b_report_schema_version: "1.0.0",
    b_report_file_path: `reports/test-${randomUUID()}.pdf`,
  })

  // The organization pages look the organization and its members up through better-auth with the
  // session cookie, which the tests do not have; answer for the signed-in admin
  vi.spyOn(auth.api, "listOrganizations").mockImplementation((async () => [
    { ...organization, logo: null, createdAt: new Date(), metadata: undefined },
  ]) as unknown as typeof auth.api.listOrganizations)
  vi.spyOn(auth.api, "listMembers").mockImplementation((async () => ({
    members: [{ userId: admin.user.id, role: "owner" }],
    total: 1,
  })) as unknown as typeof auth.api.listMembers)
})

afterAll(() => {
  vi.restoreAllMocks()
})

const requestsPath = () => `/organization/${organization.slug}/requests`

describe("placing a data request", () => {
  it("is only for verified organizations", async () => {
    signInAs(admin.user)
    const list = await runRoute(() =>
      requestsLoader(loaderArgs(requestsPath(), { slug: organization.slug })),
    )
    expect(list.status).toBe(200)
    expect(list.data).toMatchObject({ organization: { isAdmin: true, isVerified: false } })

    const form = await runRoute(() =>
      newRequestLoader(loaderArgs(`${requestsPath()}/new`, { slug: organization.slug })),
    )
    expect(form.status).toBe(403)
  })

  it("lets an admin of a verified organization place a request", async () => {
    // Verified by the platform operator
    await fdm.execute(
      sql`UPDATE "fdm-authn"."organization" SET is_verified = true WHERE id = ${organization.id}`,
    )
    signInAs(admin.user)
    const { status, location } = await runRoute(() =>
      newRequestAction(
        formArgs(`${requestsPath()}/new`, { slug: organization.slug }, [
          ["b_request_title", `Bemestingsplannen "Schoon Water" ${YEAR}`],
          ["b_request_purpose", "Monitoring van de bemesting in het intrekgebied."],
          ["b_report_type", "fertilizer_plan"],
          ["b_request_years", String(YEAR)],
          ["b_request_deadline", ""],
          ["b_request_access_end", ""],
          ["b_request_region", ""],
          ["b_request_businessids", ""],
        ]),
      ),
    )
    expect(status).toBe(302)
    const match = location?.match(/\/requests\/([^/]+)$/)
    expect(match).not.toBeNull()
    b_id_request = match?.[1] ?? ""

    const { data } = await runRoute(() =>
      requestLoader(
        loaderArgs(`${requestsPath()}/${b_id_request}`, {
          slug: organization.slug,
          b_id_request,
        }),
      ),
    )
    // Quotes in the title are kept
    expect(data).toMatchObject({
      request: { b_request_title: `Bemestingsplannen "Schoon Water" ${YEAR}` },
      participants: [],
      invitationUrl: `${TEST_ORIGIN}/farm/requests/${b_id_request}`,
    })
  })

  it("refuses a form without years", async () => {
    signInAs(admin.user)
    const { status } = await runRoute(() =>
      newRequestAction(
        formArgs(`${requestsPath()}/new`, { slug: organization.slug }, [
          ["b_request_title", "Zonder jaren"],
          ["b_request_purpose", "Test"],
          ["b_report_type", "fertilizer_plan"],
        ]),
      ),
    )
    // A warning toast with the message of the field, not a server error
    expect(status).toBe(200)
  })
})

describe("taking part as a farm", () => {
  const farmRequestPath = () => `/farm/${farmer.ids.farm}/requests/${b_id_request}`

  it("shows the request to the farm and opens it from the invitation link", async () => {
    signInAs(farmer.user)
    const reports = await runRoute(() =>
      farmReportsLoader(
        loaderArgs(`/farm/${farmer.ids.farm}/reports`, { b_id_farm: farmer.ids.farm }),
      ),
    )
    expect(
      (reports.data as { dataRequests: { b_id_request: string }[] }).dataRequests.map(
        (entry) => entry.b_id_request,
      ),
    ).toContain(b_id_request)

    const invitation = await runRoute(() =>
      invitationLoader(loaderArgs(`/farm/requests/${b_id_request}`, { b_id_request })),
    )
    expect(invitation).toMatchObject({ status: 302, location: farmRequestPath() })
  })

  it("lets the farm owner decline the request, which then no longer counts as new", async () => {
    signInAs(farmer.user)
    const params = { b_id_farm: farmer.ids.farm, b_id_request }
    const declined = await runRoute(() =>
      farmRequestAction(actionArgs(farmRequestPath(), params, { intent: "decline" })),
    )
    expect(declined.status).toBe(200)
    await expect(countRequestsNeedingAttention(farmer.user.id, farmer.ids.farm)).resolves.toBe(0)

    const reports = await runRoute(() =>
      farmReportsLoader(
        loaderArgs(`/farm/${farmer.ids.farm}/reports`, { b_id_farm: farmer.ids.farm }),
      ),
    )
    const entry = (
      reports.data as {
        dataRequests: { b_id_request: string; b_request_declined: Date | null }[]
      }
    ).dataRequests.find((request) => request.b_id_request === b_id_request)
    expect(entry?.b_request_declined).toBeInstanceOf(Date)
  })

  it("lets the farm owner join and submit a report", async () => {
    signInAs(farmer.user)
    const params = { b_id_farm: farmer.ids.farm, b_id_request }
    const join = await runRoute(() =>
      farmRequestAction(actionArgs(farmRequestPath(), params, { intent: "join" })),
    )
    expect(join.status).toBe(200)

    const submit = await runRoute(() =>
      farmRequestAction(
        actionArgs(farmRequestPath(), params, {
          intent: "submit",
          year: String(YEAR),
          b_id_report,
        }),
      ),
    )
    expect(submit.status).toBe(200)

    const { data } = await runRoute(() => farmRequestLoader(loaderArgs(farmRequestPath(), params)))
    expect(data).toMatchObject({
      participation: { active: true },
      years: [{ year: YEAR, submitted: { b_id_report } }],
    })
  })

  it("shows the organization the farm and its report, and downloads it", async () => {
    signInAs(admin.user)
    const { data } = await runRoute(() =>
      requestLoader(
        loaderArgs(`${requestsPath()}/${b_id_request}`, {
          slug: organization.slug,
          b_id_request,
        }),
      ),
    )
    expect(data).toMatchObject({
      participants: [
        {
          b_id_farm: farmer.ids.farm,
          submissions: [{ b_id_report, b_report_year: YEAR, afterDeadline: false }],
        },
      ],
    })

    const download = await downloadLoader(
      loaderArgs(`/api/organization/${organization.slug}/requests/${b_id_request}/download.json`, {
        slug: organization.slug,
        b_id_request,
      }),
    )
    expect(download).toBeInstanceOf(Response)
    const body = await (download as Response).json()
    expect(body.reports).toEqual([
      expect.objectContaining({
        b_id_farm: farmer.ids.farm,
        b_report_year: YEAR,
        data: { schemaVersion: "1.0.0", year: YEAR },
      }),
    ])
    expect(JSON.stringify(body)).not.toContain("collected input")
  })

  it("does not show the request to another farm's page for a user without that farm", async () => {
    const other = await seedUserWithFarm("other")
    signInAs(other.user)
    const { status } = await runRoute(() =>
      farmRequestLoader(
        loaderArgs(`/farm/${farmer.ids.farm}/requests/${b_id_request}`, {
          b_id_farm: farmer.ids.farm,
          b_id_request,
        }),
      ),
    )
    expect(status).toBe(403)
  })
})

describe("a request only through the link, and deleting a request", () => {
  const listedRequests = async () => {
    signInAs(farmer.user)
    const reports = await runRoute(() =>
      farmReportsLoader(
        loaderArgs(`/farm/${farmer.ids.farm}/reports`, { b_id_farm: farmer.ids.farm }),
      ),
    )
    return (reports.data as { dataRequests: { b_id_request: string }[] }).dataRequests.map(
      (entry) => entry.b_id_request,
    )
  }

  it("does not list a request that is only reached through the link", async () => {
    signInAs(admin.user)
    const placed = await runRoute(() =>
      newRequestAction(
        formArgs(`${requestsPath()}/new`, { slug: organization.slug }, [
          ["b_request_title", "Alleen op uitnodiging"],
          ["b_request_purpose", "Pilot met enkele bedrijven."],
          ["b_report_type", "fertilizer_plan"],
          ["b_request_years", String(YEAR + 1)],
          ["b_request_link_only", "true"],
        ]),
      ),
    )
    expect(placed.status).toBe(302)
    const linkOnly = placed.location?.match(/\/requests\/([^/]+)$/)?.[1] ?? ""

    expect(await listedRequests()).not.toContain(linkOnly)
    const invitation = await runRoute(() =>
      invitationLoader(loaderArgs(`/farm/requests/${linkOnly}`, { b_id_request: linkOnly })),
    )
    expect(invitation).toMatchObject({
      status: 302,
      location: `/farm/${farmer.ids.farm}/requests/${linkOnly}`,
    })
  })

  it("lets an admin delete a request; its submitted report is no longer readable", async () => {
    signInAs(admin.user)
    vi.mocked(sendEmail).mockClear()
    const params = { slug: organization.slug, b_id_request }
    const removed = await runRoute(() =>
      requestAction(
        actionArgs(`${requestsPath()}/${b_id_request}`, params, { intent: "remove_request" }),
      ),
    )
    expect(removed).toMatchObject({ status: 302, location: requestsPath() })
    // Only the owner of the participating farm hears of it
    expect(vi.mocked(sendEmail).mock.calls.map(([email]) => [email.To, email.Tag])).toEqual([
      [farmer.user.email, "data-request-removed"],
    ])

    const gone = await runRoute(() =>
      requestLoader(loaderArgs(`${requestsPath()}/${b_id_request}`, params)),
    )
    expect(gone.status).toBe(403)
    expect(await listedRequests()).not.toContain(b_id_request)
  })
})
