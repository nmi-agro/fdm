/**
 * Data requests ("uitvragen") from both sides: an admin of a verified organization places a
 * request (`organization.$slug.requests.*`), which opens a helpdesk ticket and waits for approval
 * by the platform operator; a farm then finds it, joins and submits a report
 * (`farm.$b_id_farm.reports`, `farm.requests.$b_id_request`, `farm.$b_id_farm.requests.*`), and
 * the organization sees the farm, downloads the submitted report and ends the request.
 */
import { addReport, createFdmAuth, fdmSchema, listDataRequestsForFarm } from "@nmi-agro/fdm-core"
import { schemaHelpdesk } from "@nmi-agro/fdm-helpdesk"
import { and, eq, like, sql } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { auth } from "~/lib/auth.server"
import { sendEmail } from "~/lib/email.server"
import { fdm } from "~/lib/fdm.server"
import { loader as downloadLoader } from "~/routes/api.organization.$slug.requests.$b_id_request.download[.]json"
import { loader as farmReportsLoader } from "~/routes/farm.$b_id_farm.reports"
import {
  action as farmRequestAction,
  loader as farmRequestLoader,
} from "~/routes/farm.$b_id_farm.requests.$b_id_request"
import { loader as invitationLoader } from "~/routes/farm.requests.$b_id_request"
import { loader as reportViewerLoader } from "~/routes/organization.$slug.reports.$b_id_report"
import {
  action as requestAction,
  loader as requestLoader,
} from "~/routes/organization.$slug.requests.$b_id_request._index"
import {
  action as editRequestAction,
  loader as editRequestLoader,
} from "~/routes/organization.$slug.requests.$b_id_request.edit"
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

// The e-mails to farm owners and helpdesk agents are recorded instead of sent
vi.mock("~/lib/email.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/lib/email.server")>()),
  sendEmail: vi.fn(async () => {}),
  sendHelpdeskNewMessageEmail: vi.fn(async () => {}),
}))

/** Approves a pending request, as the platform operator does in the database. */
async function approve(id: string) {
  await fdm
    .insert(fdmSchema.dataRequestApproving)
    .values({ b_id_request: id, b_approved_by: "operator" })
}

/** Rejects a pending request with a reason, as the platform operator does. */
async function reject(id: string, reason: string) {
  await fdm.insert(fdmSchema.dataRequestRejecting).values({
    b_id_rejecting: randomUUID(),
    b_id_request: id,
    b_rejected_by: "operator",
    b_request_rejecting_reason: reason,
  })
}

/** The subjects of the approval tickets the admin opened for a request title. */
async function approvalTickets(requester_id: string, title: string): Promise<string[]> {
  const rows: { subject: string | null }[] = await fdm
    .select({ subject: schemaHelpdesk.tickets.subject })
    .from(schemaHelpdesk.tickets)
    .where(
      and(
        eq(schemaHelpdesk.tickets.requester_id, requester_id),
        // Also "Uitvraag gewijzigd, ter goedkeuring: …"
        like(schemaHelpdesk.tickets.subject, `Uitvraag%ter goedkeuring: ${title}%`),
      ),
    )
  return rows.map((row) => row.subject ?? "")
}

/** The fields of a complete request form. */
function requestForm(title: string, year: number, extra: [string, string][] = []) {
  return [
    ["b_request_title", title],
    ["b_request_purpose", "Monitoring van de bemesting."],
    ["b_report_type", "fertilizer_plan"],
    ["b_request_years", String(year)],
    ...extra,
  ] as [string, string][]
}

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

// Requests ask for years from 2020 up to and including next year; this file uses YEAR - 1 to
// YEAR + 3 and the current year, the year of the seeded farm data
const YEAR = 2022
const CURRENT_YEAR = new Date().getFullYear()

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

  it("lets an admin of a verified organization place a request, which waits for approval", async () => {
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
      request: {
        b_request_title: `Bemestingsplannen "Schoon Water" ${YEAR}`,
        b_request_status: "pending",
      },
      participants: [],
      invitationUrl: `${TEST_ORIGIN}/farm/requests/${b_id_request}`,
    })
    // The platform operator gets a ticket to review it
    await expect(
      approvalTickets(admin.user.id, `Bemestingsplannen "Schoon Water" ${YEAR}`),
    ).resolves.toHaveLength(1)
  })

  it("hides a pending request from farms", async () => {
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
    ).not.toContain(b_id_request)
    await approve(b_id_request)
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
    // Other test files approve requests open to this farm meanwhile, so this request is followed,
    // not the number of open requests
    const lists = async () => {
      const { open, declined } = await listDataRequestsForFarm(fdm, farmer.user.id, farmer.ids.farm)
      return {
        open: open.map((entry) => entry.request.b_id_request),
        declined: declined.map((entry) => entry.request.b_id_request),
      }
    }
    expect((await lists()).open).toContain(b_id_request)
    const declined = await runRoute(() =>
      farmRequestAction(actionArgs(farmRequestPath(), params, { intent: "decline" })),
    )
    expect(declined.status).toBe(200)
    const after = await lists()
    expect(after.open).not.toContain(b_id_request)
    expect(after.declined).toContain(b_id_request)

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

describe("approval, changes and ending a request", () => {
  const title = `Rapporten na afwijzing ${randomUUID().slice(0, 8)}`
  let rejected: string

  it("offers a rejected request for approval again when the admin changes it", async () => {
    signInAs(admin.user)
    const placed = await runRoute(() =>
      newRequestAction(
        formArgs(
          `${requestsPath()}/new`,
          { slug: organization.slug },
          requestForm(title, YEAR + 2),
        ),
      ),
    )
    rejected = placed.location?.match(/\/requests\/([^/]+)$/)?.[1] ?? ""
    await reject(rejected, "Beschrijf het doel concreter.")

    const params = { slug: organization.slug, b_id_request: rejected }
    const page = await runRoute(() =>
      requestLoader(loaderArgs(`${requestsPath()}/${rejected}`, params)),
    )
    expect(page.data).toMatchObject({
      request: {
        b_request_status: "rejected",
        b_request_rejecting_reason: "Beschrijf het doel concreter.",
      },
    })

    const changed = await runRoute(() =>
      editRequestAction(
        formArgs(`${requestsPath()}/${rejected}/edit`, params, requestForm(title, YEAR + 2)),
      ),
    )
    expect(changed.status).toBe(302)
    const after = await runRoute(() =>
      requestLoader(loaderArgs(`${requestsPath()}/${rejected}`, params)),
    )
    expect(after.data).toMatchObject({
      request: { b_request_status: "pending", b_request_rejecting_reason: null },
    })
    // A second ticket for the operator
    await expect(approvalTickets(admin.user.id, title)).resolves.toHaveLength(2)
  })

  it("changes only the title and link-only of an approved request", async () => {
    await approve(rejected)
    signInAs(admin.user)
    const params = { slug: organization.slug, b_id_request: rejected }
    const form = await runRoute(() =>
      editRequestLoader(loaderArgs(`${requestsPath()}/${rejected}/edit`, params)),
    )
    expect(form.status).toBe(200)

    // The full form, opened while the request still waited, is refused: it would lose the rest
    const stale = await runRoute(() =>
      editRequestAction(
        formArgs(`${requestsPath()}/${rejected}/edit`, params, [
          ["form_mode", "full"],
          ...requestForm(`${title} (verouderd)`, YEAR + 3),
        ]),
      ),
    )
    expect(stale.status).toBe(409)

    // The form for an approved request changes the title; farms agreed to what the request asks
    const changed = await runRoute(() =>
      editRequestAction(
        formArgs(`${requestsPath()}/${rejected}/edit`, params, [
          ["form_mode", "approved"],
          ["b_request_title", `${title} (nieuw)`],
          ["b_request_link_only", "false"],
        ]),
      ),
    )
    expect(changed.status).toBe(302)
    const after = await runRoute(() =>
      requestLoader(loaderArgs(`${requestsPath()}/${rejected}`, params)),
    )
    expect(after.data).toMatchObject({
      request: {
        b_request_title: `${title} (nieuw)`,
        b_request_years: [YEAR + 2],
        b_request_status: "approved",
      },
    })
  })

  it("ends a request: the farms that take part hear of it and can no longer submit", async () => {
    signInAs(admin.user)
    vi.mocked(sendEmail).mockClear()
    const params = { slug: organization.slug, b_id_request }
    const ended = await runRoute(() =>
      requestAction(
        actionArgs(`${requestsPath()}/${b_id_request}`, params, { intent: "end_request" }),
      ),
    )
    expect(ended.status).toBe(200)
    expect(vi.mocked(sendEmail).mock.calls.map(([email]) => [email.To, email.Tag])).toEqual([
      [farmer.user.email, "data-request-closed"],
    ])
    // An ended request cannot change any more
    const edit = await runRoute(() =>
      editRequestLoader(loaderArgs(`${requestsPath()}/${b_id_request}/edit`, params)),
    )
    expect(edit.status).toBe(403)

    signInAs(farmer.user)
    const farmParams = { b_id_farm: farmer.ids.farm, b_id_request }
    const farmPath = `/farm/${farmer.ids.farm}/requests/${b_id_request}`
    const { data } = await runRoute(() => farmRequestLoader(loaderArgs(farmPath, farmParams)))
    expect(data).toMatchObject({
      request: { b_request_status: "ended" },
      participation: { active: false },
      years: [{ year: YEAR, submitted: { b_id_report } }],
    })
    const submit = await runRoute(() =>
      farmRequestAction(
        actionArgs(farmPath, farmParams, { intent: "submit", year: String(YEAR), b_id_report }),
      ),
    )
    // Refused before anything is generated; the page offers no submit buttons for an ended request
    expect(submit.status).toBe(400)
  })

  it("offers only a new version for a report the organization holds through an ended request", async () => {
    // A new request for the same type and year, after the first one ended
    signInAs(admin.user)
    const placed = await runRoute(() =>
      newRequestAction(
        formArgs(
          `${requestsPath()}/new`,
          { slug: organization.slug },
          requestForm(`Opvolger ${randomUUID().slice(0, 8)}`, YEAR),
        ),
      ),
    )
    const next = placed.location?.match(/\/requests\/([^/]+)$/)?.[1] ?? ""
    await approve(next)

    signInAs(farmer.user)
    const farmParams = { b_id_farm: farmer.ids.farm, b_id_request: next }
    const farmPath = `/farm/${farmer.ids.farm}/requests/${next}`
    const joined = await runRoute(() =>
      farmRequestAction(actionArgs(farmPath, farmParams, { intent: "join" })),
    )
    expect(joined.status).toBe(200)
    const { data } = await runRoute(() => farmRequestLoader(loaderArgs(farmPath, farmParams)))
    // Still shared through the ended request: submitting it again would be refused
    expect(data).toMatchObject({
      years: [{ year: YEAR, submitted: null, latest: { b_id_report, heldByOrganization: true } }],
    })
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
    await approve(linkOnly)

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
    const viewReport = () =>
      runRoute(() =>
        reportViewerLoader(
          loaderArgs(`/organization/${organization.slug}/reports/${b_id_report}`, {
            slug: organization.slug,
            b_id_report,
          }),
        ),
      )
    // Ending the request kept the submitted report readable
    expect((await viewReport()).status).toBe(200)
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
    expect((await viewReport()).status).toBe(404)
    expect(await listedRequests()).not.toContain(b_id_request)
  })
})

describe("the target group: a KvK list and only the matching fields", () => {
  /** Places a request through the form and returns its id. */
  const place = async (form: [string, string][]) => {
    signInAs(admin.user)
    const placed = await runRoute(() =>
      newRequestAction(formArgs(`${requestsPath()}/new`, { slug: organization.slug }, form)),
    )
    expect(placed.status).toBe(302)
    return placed.location?.match(/\/requests\/([^/]+)$/)?.[1] ?? ""
  }

  it("opens a request with a KvK list only to a farm with one of its KvK numbers", async () => {
    const listed = await seedUserWithFarm("kvk")
    // Synthetic KvK number, entered by the farm itself under its details
    await fdm
      .update(fdmSchema.farms)
      .set({ b_businessid_farm: "12345678" })
      .where(eq(fdmSchema.farms.b_id_farm, listed.ids.farm))
    // Spaces within a number are left out
    const id = await place(
      requestForm("Alleen bekende bedrijven", YEAR - 1, [["b_request_businessids", "1234 5678"]]),
    )
    await approve(id)

    signInAs(listed.user)
    const opened = await runRoute(() =>
      invitationLoader(loaderArgs(`/farm/requests/${id}`, { b_id_request: id })),
    )
    expect(opened).toMatchObject({
      status: 302,
      location: `/farm/${listed.ids.farm}/requests/${id}`,
    })

    // The farmer's farm has no KvK number, so the request is not for it
    signInAs(farmer.user)
    const explained = await runRoute(() =>
      invitationLoader(loaderArgs(`/farm/requests/${id}`, { b_id_request: id })),
    )
    expect(explained.data).toMatchObject({ kind: "none", ownsAFarm: true })
    const farmPage = await runRoute(() =>
      farmRequestLoader(
        loaderArgs(`/farm/${farmer.ids.farm}/requests/${id}`, {
          b_id_farm: farmer.ids.farm,
          b_id_request: id,
        }),
      ),
    )
    expect(farmPage.status).toBe(404)
  })

  it("refuses only the matching fields without a region or crops", async () => {
    signInAs(admin.user)
    const refused = await runRoute(() =>
      newRequestAction(
        formArgs(
          `${requestsPath()}/new`,
          { slug: organization.slug },
          requestForm("Percelen zonder doelgroep", CURRENT_YEAR, [
            ["b_request_matching_fields_only", "true"],
          ]),
        ),
      ),
    )
    expect(refused.status).toBe(400)
  })

  it("asks for a report of only the matching fields and accepts only such a report", async () => {
    const title = `Alleen tarwepercelen ${randomUUID().slice(0, 8)}`
    // Placed for the whole farm, then changed to the matching fields while it waits for approval
    const id = await place(requestForm(title, CURRENT_YEAR, [["b_request_cultivations", "nl_233"]]))
    const params = { slug: organization.slug, b_id_request: id }
    const changed = await runRoute(() =>
      editRequestAction(
        formArgs(
          `${requestsPath()}/${id}/edit`,
          params,
          requestForm(title, CURRENT_YEAR, [
            ["b_request_cultivations", "nl_233"],
            ["b_request_matching_fields_only", "true"],
          ]),
        ),
      ),
    )
    expect(changed.status).toBe(302)
    // The operator gets a ticket with the changed terms
    await expect(approvalTickets(admin.user.id, title)).resolves.toEqual(
      expect.arrayContaining([
        `Uitvraag ter goedkeuring: ${title}`,
        `Uitvraag gewijzigd, ter goedkeuring: ${title}`,
      ]),
    )
    await approve(id)

    const report = (b_report_parameters: Record<string, unknown>) =>
      addReport(fdm, farmer.user.id, farmer.ids.farm, {
        b_report_type: "fertilizer_plan",
        b_report_year: CURRENT_YEAR,
        b_report_parameters,
        b_report_hash: `hash-${randomUUID()}`,
        b_report_input: {},
        b_report_output: { schemaVersion: "1.1.0", year: CURRENT_YEAR },
        b_report_schema_version: "1.1.0",
        b_report_file_path: `reports/test-${randomUUID()}.pdf`,
      })
    const matching = await report({ b_id_request: id })
    // Newer, but of the whole farm
    const wholeFarm = await report({})

    signInAs(farmer.user)
    const farmParams = { b_id_farm: farmer.ids.farm, b_id_request: id }
    const farmPath = `/farm/${farmer.ids.farm}/requests/${id}`
    const joined = await runRoute(() =>
      farmRequestAction(actionArgs(farmPath, farmParams, { intent: "join" })),
    )
    expect(joined.status).toBe(200)
    const { data } = await runRoute(() => farmRequestLoader(loaderArgs(farmPath, farmParams)))
    expect(data).toMatchObject({
      request: { b_request_matching_fields_only: true },
      // Of the two seeded fields, only the wheat field grows the requested crop
      scopeNote: `In ${CURRENT_YEAR}: 1 van de 2 percelen van uw bedrijf.`,
      years: [{ year: CURRENT_YEAR, latest: { b_id_report: matching } }],
    })
    // On Rapporten the report names the request it was made for
    const reportsPage = await runRoute(() =>
      farmReportsLoader(
        loaderArgs(`/farm/${farmer.ids.farm}/reports`, { b_id_farm: farmer.ids.farm }),
      ),
    )
    const rows = (
      reportsPage.data as {
        reports: { b_id_report: string; forRequest: { b_request_title: string | null } | null }[]
      }
    ).reports
    // The farm takes part in the open request, so a new version can be made there
    expect(rows.find((row) => row.b_id_report === matching)?.forRequest).toEqual({
      b_id_request: id,
      b_request_title: title,
      canSubmit: true,
    })
    expect(rows.find((row) => row.b_id_report === wholeFarm)?.forRequest).toBeNull()

    const submitWholeFarm = await runRoute(() =>
      farmRequestAction(
        actionArgs(farmPath, farmParams, {
          intent: "submit",
          year: String(CURRENT_YEAR),
          b_id_report: wholeFarm,
        }),
      ),
    )
    expect(submitWholeFarm.status).toBe(400)
    const submitMatching = await runRoute(() =>
      farmRequestAction(
        actionArgs(farmPath, farmParams, {
          intent: "submit",
          year: String(CURRENT_YEAR),
          b_id_report: matching,
        }),
      ),
    )
    expect(submitMatching.status).toBe(200)
  })
})
