/**
 * The settings overview (`farm.$b_id_farm.settings._index`) shows the current value of each farm
 * setting. It must reflect what is stored, offer changes only to users who may write, and refuse
 * users without access to the farm.
 */
import {
  acceptInvitation,
  addDerogation,
  addOrganicCertification,
  grantRoleToFarm,
  listPendingInvitationsForPrincipal,
  setGrazingIntention,
} from "@nmi-agro/fdm-core"
import { sql } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import { fdm } from "~/lib/fdm.server"
import { loader } from "~/routes/farm.$b_id_farm.settings._index"
import { loaderArgs, runRoute, type SeededUser, seedUserWithFarm } from "../helpers"
import { signInAs } from "../session"

let owner: SeededUser
let researcher: SeededUser
let stranger: SeededUser
const currentYear = new Date().getFullYear()

beforeAll(async () => {
  owner = await seedUserWithFarm("settingsowner")
  researcher = await seedUserWithFarm("settingsresearcher")
  stranger = await seedUserWithFarm("settingsstranger")

  await addDerogation(fdm, owner.user.id, owner.ids.farm, 2024)
  await addDerogation(fdm, owner.user.id, owner.ids.farm, 2023)
  await setGrazingIntention(fdm, owner.user.id, owner.ids.farm, currentYear, true)

  // A user who may only read the farm. Only a verified address can accept an invitation.
  await fdm.execute(
    sql`update "fdm-authn"."user" set email_verified = true where id = ${researcher.user.id}`,
  )
  await grantRoleToFarm(fdm, owner.user.id, researcher.user.email, owner.ids.farm, "researcher")
  const invitations = await listPendingInvitationsForPrincipal(fdm, researcher.user.id)
  const invitation = invitations.find((candidate) => candidate.resource_id === owner.ids.farm)
  if (!invitation) throw new Error("The researcher has no invitation for the farm")
  await acceptInvitation(fdm, invitation.invitation_id, researcher.user.id)
})

const args = () =>
  loaderArgs(`/farm/${owner.ids.farm}/settings`, {
    b_id_farm: owner.ids.farm,
  })

describe("settings overview loader", () => {
  it("returns the stored values and the owner's write permission", async () => {
    signInAs(owner.user)
    const { status, data } = await runRoute(() => loader(args()))
    expect(status).toBe(200)
    expect(data).toMatchObject({
      b_id_farm: owner.ids.farm,
      canWrite: true,
      farm: { b_name_farm: expect.any(String) },
      grazing: { year: currentYear, hasIntention: true },
      derogationYears: [2023, 2024],
      access: { pendingInvitations: 0 },
    })
    // The owner and the researcher
    expect((data as { access: { names: string[] } }).access.names).toHaveLength(2)
  })

  it("offers no changes to a user who may only read the farm", async () => {
    signInAs(researcher.user)
    const { status, data } = await runRoute(() => loader(args()))
    expect(status).toBe(200)
    expect(data).toMatchObject({ canWrite: false, derogationYears: [2023, 2024] })
  })

  it("treats a certificate without an expiry date as valid, as the dashboard does", async () => {
    const farmer = await seedUserWithFarm("settingsorganic")
    await addOrganicCertification(
      fdm,
      farmer.user.id,
      farmer.ids.farm,
      null,
      null,
      new Date(Date.UTC(currentYear - 1, 0, 1)),
      null,
    )
    signInAs(farmer.user)
    const { status, data } = await runRoute(() =>
      loader(loaderArgs(`/farm/${farmer.ids.farm}/settings`, { b_id_farm: farmer.ids.farm })),
    )
    expect(status).toBe(200)
    expect(data).toMatchObject({ certification: { status: "valid", b_organic_expires: null } })
  })

  it("refuses another user's farm", async () => {
    signInAs(stranger.user)
    const { status } = await runRoute(() => loader(args()))
    expect(status).toBe(403)
  })
})
