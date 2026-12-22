/**
 * The last step of the NMI Portal import (`farm.create.$b_id_farm.$calendar.import-advisors`)
 * invites the advisors the user selected, and BodemUp when the user chose it and the organization
 * exists. The invitation emails are recorded instead of sent.
 */
import type { ActionFunctionArgs } from "react-router"
import { listPrincipalsForFarm } from "@nmi-agro/fdm-core"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { serverConfig } from "~/lib/config.server"
import { sendEmail } from "~/lib/email.server"
import { fdm } from "~/lib/fdm.server"
import { action, loader } from "~/routes/farm.create.$b_id_farm.$calendar.import-advisors"
import { loaderArgs, runRoute, type SeededUser, seedUserWithFarm, TEST_ORIGIN } from "../helpers"
import { signInAs } from "../session"

vi.mock("~/lib/email.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/lib/email.server")>()),
  sendEmail: vi.fn(async () => {}),
}))

let owner: SeededUser
let stranger: SeededUser

beforeAll(async () => {
  owner = await seedUserWithFarm("advisors")
  stranger = await seedUserWithFarm("advisors-stranger")
})

// The step only exists when the import is configured
const { portal_import } = serverConfig.integrations
beforeEach(() => {
  serverConfig.integrations.portal_import = { base_url: "http://localhost:8080" }
})
afterAll(() => {
  serverConfig.integrations.portal_import = portal_import
})

/** Arguments of the action for the farm of `owner`, with the form fields. */
function args(form: Record<string, string>): ActionFunctionArgs {
  const params = { b_id_farm: owner.ids.farm, calendar: String(owner.ids.year) }
  const url = new URL(
    `/farm/create/${params.b_id_farm}/${params.calendar}/import-advisors`,
    TEST_ORIGIN,
  )
  return {
    request: new Request(url, { method: "POST", body: new URLSearchParams(form) }),
    url,
    params,
    context: {},
    unstable_pattern: "",
  } as unknown as ActionFunctionArgs
}

/** An email address of an advisor, unique per test. */
const advisorEmail = (label: string) => `${label}-${crypto.randomUUID().slice(0, 8)}@example.com`

describe("NMI Portal import, advisors step", () => {
  it("is not found when the import is not configured", async () => {
    signInAs(owner.user)
    serverConfig.integrations.portal_import = undefined
    const loaded = await runRoute(() =>
      loader(
        loaderArgs(`/farm/create/${owner.ids.farm}/${owner.ids.year}/import-advisors`, {
          b_id_farm: owner.ids.farm,
          calendar: String(owner.ids.year),
        }) as never,
      ),
    )
    expect(loaded.status).toBe(404)
    const posted = await runRoute(() => action(args({ intent: "skip" }) as never))
    expect(posted.status).toBe(404)
  })

  it("loads whether the user may share the farm, without BodemUp when it does not exist", async () => {
    signInAs(owner.user)
    const result = await runRoute(() =>
      loader(
        loaderArgs(`/farm/create/${owner.ids.farm}/${owner.ids.year}/import-advisors`, {
          b_id_farm: owner.ids.farm,
          calendar: String(owner.ids.year),
        }) as never,
      ),
    )
    expect(result.status).toBe(200)
    expect(result.data).toMatchObject({ b_id_farm: owner.ids.farm, canShare: true })
    expect((result.data as { bodemUpRole: string | null }).bodemUpRole).toBeNull()
  })

  it("invites the selected advisors with their role and goes to the farm", async () => {
    signInAs(owner.user)
    const email = advisorEmail("advisor")
    const result = await runRoute(() =>
      action(
        args({
          intent: "invite",
          suggested: "1",
          invitations: JSON.stringify([{ email: email.toUpperCase(), role: "advisor" }]),
          bodemup: "",
        }) as never,
      ),
    )
    expect(result).toMatchObject({ status: 302, location: `/farm/${owner.ids.farm}` })

    const principals = await listPrincipalsForFarm(fdm, owner.user.id, owner.ids.farm)
    expect(principals).toContainEqual(
      expect.objectContaining({ email, role: "advisor", status: "pending" }),
    )
  })

  it("lists the invitations that failed and keeps the ones that were sent", async () => {
    signInAs(owner.user)
    const email = advisorEmail("other")
    const result = await runRoute(() =>
      action(
        args({
          intent: "invite",
          suggested: "2",
          invitations: JSON.stringify([
            // The owner already has access
            { email: owner.user.email, role: "advisor" },
            { email, role: "researcher" },
          ]),
          bodemup: "",
        }) as never,
      ),
    )
    expect(result.status).toBe(200)
    expect(result.data).toEqual({
      failed: [
        {
          target: owner.user.email,
          reason: "Heeft al toegang tot het bedrijf.",
          role: "advisor",
          pending: false,
          retry: null,
        },
      ],
      invited: 1,
      total: 2,
    })
    const principals = await listPrincipalsForFarm(fdm, owner.user.id, owner.ids.farm)
    expect(principals).toContainEqual(expect.objectContaining({ email, role: "researcher" }))
  })

  it("keeps an invitation whose email could not be sent, to try again with the chosen role", async () => {
    signInAs(owner.user)
    const email = advisorEmail("unsent")
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("Mail server unavailable"))
    const result = await runRoute(() =>
      action(
        args({
          intent: "invite",
          suggested: "1",
          invitations: JSON.stringify([{ email, role: "owner" }]),
          bodemup: "",
        }) as never,
      ),
    )
    expect(result.status).toBe(200)
    expect(result.data).toEqual({
      failed: [
        {
          target: email,
          reason: "De e-mail met de uitnodiging kon niet worden verstuurd.",
          role: "owner",
          pending: true,
          retry: "now",
        },
      ],
      invited: 0,
      total: 1,
    })
    const principals = await listPrincipalsForFarm(fdm, owner.user.id, owner.ids.farm)
    expect(principals).toContainEqual(
      expect.objectContaining({ email, role: "owner", status: "pending" }),
    )
  })

  it("cancels the invitation of a registered user whose address can't receive email", async () => {
    signInAs(owner.user)
    vi.mocked(sendEmail).mockRejectedValueOnce(Object.assign(new Error("Inactive"), { code: 406 }))
    const result = await runRoute(() =>
      action(
        args({
          intent: "invite",
          suggested: "1",
          invitations: JSON.stringify([{ email: stranger.user.email, role: "advisor" }]),
          bodemup: "",
        }) as never,
      ),
    )
    expect(result.status).toBe(200)
    expect(result.data).toEqual({
      failed: [
        {
          target: stranger.user.email,
          reason: "Dit e-mailadres kan geen e-mail ontvangen.",
          pending: false,
          retry: null,
        },
      ],
      invited: 0,
      total: 1,
    })
    const principals = await listPrincipalsForFarm(fdm, owner.user.id, owner.ids.farm)
    expect(principals).not.toContainEqual(
      expect.objectContaining({ email: stranger.user.email, status: "pending" }),
    )
  })

  it("doesn't invite BodemUp with a role other than the one the page showed", async () => {
    signInAs(owner.user)
    const result = await runRoute(() =>
      action(
        args({
          intent: "invite",
          suggested: "0",
          invitations: JSON.stringify([]),
          // The organization doesn't exist in the test database, so it can't get this role now
          bodemup: "researcher",
        }) as never,
      ),
    )
    expect(result.status).toBe(200)
    expect(result.data).toEqual({
      failed: [
        {
          target: "BodemUp",
          reason:
            "BodemUp kan op dit moment geen toegang tot bedrijven krijgen. Daarom is BodemUp niet uitgenodigd.",
          pending: false,
          retry: null,
        },
      ],
      invited: 0,
      total: 1,
    })
  })

  it("goes to the farm without inviting anyone when the user skips the step", async () => {
    signInAs(owner.user)
    const before = await listPrincipalsForFarm(fdm, owner.user.id, owner.ids.farm)
    const result = await runRoute(() => action(args({ intent: "skip", suggested: "1" }) as never))
    expect(result).toMatchObject({ status: 302, location: `/farm/${owner.ids.farm}` })
    expect(await listPrincipalsForFarm(fdm, owner.user.id, owner.ids.farm)).toHaveLength(
      before.length,
    )
  })

  it("refuses invitations that are not email addresses", async () => {
    signInAs(owner.user)
    const result = await runRoute(() =>
      action(
        args({
          intent: "invite",
          suggested: "1",
          invitations: JSON.stringify([{ email: "not-an-email", role: "advisor" }]),
          bodemup: "",
        }) as never,
      ),
    )
    expect(result.status).toBe(400)
  })

  it("refuses a user who may not share the farm", async () => {
    signInAs(stranger.user)
    const result = await runRoute(() =>
      action(
        args({
          intent: "invite",
          suggested: "1",
          invitations: JSON.stringify([{ email: advisorEmail("stranger"), role: "advisor" }]),
          bodemup: "",
        }) as never,
      ),
    )
    expect(result.status).toBe(403)
  })
})
