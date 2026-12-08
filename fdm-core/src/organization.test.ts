import { eq } from "drizzle-orm"
import { beforeAll, describe, expect, inject, it } from "vitest"
import type { Role } from "./authorization.types"
import type { FdmServerType } from "./fdm-server.types"
import { createFdmAuth } from "./authentication"
import { grantRole, revokePrincipal } from "./authorization"
import { grantReportType } from "./data-request.test-helpers"
import * as fdmSchema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import * as authZSchema from "./db/schema-authz"
import {
  addFarm,
  grantRoleToFarm,
  listPrincipalsForFarm,
  revokeOrganizationFromFarm,
  revokePrincipalFromFarm,
  updateRoleOfPrincipalAtFarm,
} from "./farm"
import { createFdmServer } from "./fdm-server"
import { createId } from "./id"
import { acceptInvitation } from "./invitation"
import { listFarmsWithUnacceptedRole, listOrganizationRolesOfUser } from "./organization"
import { getPrincipals } from "./principal"
import { isReportTypeAvailableUnchecked } from "./report-sharing"

describe("listOrganizationRolesOfUser", () => {
  let fdm: FdmServerType

  const createUser = async () => {
    const id = createId()
    await fdm.insert(authNSchema.user).values({
      id,
      // Not "user-…": lookupPrincipal tests search names for "User" with a limit
      name: `orgrole-${id}`,
      email: `${id.toLowerCase()}@example.com`,
    })
    return id
  }

  const createOrganization = async () => {
    const id = createId()
    await fdm.insert(authNSchema.organization).values({
      id,
      name: `Organization ${id}`,
      slug: `organization-${id.toLowerCase()}`,
      createdAt: new Date(),
    })
    return id
  }

  const addMember = async (organizationId: string, userId: string, role: string) => {
    await fdm.insert(authNSchema.member).values({
      id: createId(),
      organizationId,
      userId,
      role,
      createdAt: new Date(),
    })
  }

  beforeAll(() => {
    fdm = createFdmServer(
      inject("host"),
      inject("port"),
      inject("user"),
      inject("password"),
      inject("database"),
    )
  })

  it("returns the roles of the user per organization", async () => {
    const user = await createUser()
    const colleague = await createUser()
    const orgA = await createOrganization()
    const orgB = await createOrganization()
    const orgOther = await createOrganization()
    await addMember(orgA, user, "owner")
    await addMember(orgA, colleague, "member")
    await addMember(orgB, user, "member")
    await addMember(orgOther, colleague, "admin")

    const roles = await listOrganizationRolesOfUser(fdm, user, user)

    expect(Object.fromEntries(roles)).toEqual({ [orgA]: ["owner"], [orgB]: ["member"] })
  })

  it("returns an empty map for a user without organizations", async () => {
    const user = await createUser()
    expect((await listOrganizationRolesOfUser(fdm, user, user)).size).toBe(0)
  })

  it("rejects a principal that reads the memberships of another user", async () => {
    const user = await createUser()
    const other = await createUser()
    const org = await createOrganization()
    await addMember(org, user, "owner")

    await expect(listOrganizationRolesOfUser(fdm, other, user)).rejects.toThrow(
      "Principal does not have permission to perform this action",
    )
  })
})

describe("accepted farm roles of an organization", () => {
  let fdm: FdmServerType

  const createUser = async () => {
    const id = createId()
    await fdm.insert(authNSchema.user).values({
      id,
      // Not "user-…": lookupPrincipal tests search names for "User" with a limit
      name: `farmrole-${id}`,
      email: `${id.toLowerCase()}@example.com`,
      emailVerified: true,
    })
    return id
  }

  const createOrganization = async (acceptedFarmRoles: Role[] | null) => {
    const id = createId()
    const slug = `organization-${id.toLowerCase()}`
    await fdm.insert(authNSchema.organization).values({
      id,
      name: `Organization ${id}`,
      slug,
      createdAt: new Date(),
      acceptedFarmRoles,
    })
    return { id, slug }
  }

  const createFarmOfUser = async (userId: string) =>
    addFarm(fdm, userId, `Farm ${createId()}`, null, null, null)

  const addMember = async (organizationId: string, userId: string, role: string) => {
    await fdm.insert(authNSchema.member).values({
      id: createId(),
      organizationId,
      userId,
      role,
      createdAt: new Date(),
    })
  }

  // Organization admins change the setting through the auth library; the test writes it directly
  const setAcceptedFarmRoles = async (organizationId: string, acceptedFarmRoles: Role[]) => {
    await fdm
      .update(authNSchema.organization)
      .set({ acceptedFarmRoles })
      .where(eq(authNSchema.organization.id, organizationId))
  }

  /** Rejects when the error, or one of its causes, carries the given message. */
  const expectRejectionWith = async (promise: Promise<unknown>, message: string) => {
    const error = await promise.then(
      () => undefined,
      (err: unknown) => err,
    )
    const messages: string[] = []
    for (let e = error; e instanceof Error; e = e.cause) messages.push(e.message)
    expect(messages).toContain(message)
  }

  const NOT_ACCEPTED = "Organization does not accept this farm role"

  beforeAll(() => {
    fdm = createFdmServer(
      inject("host"),
      inject("port"),
      inject("user"),
      inject("password"),
      inject("database"),
    )
  })

  it("rejects inviting an organization with a farm role it does not accept", async () => {
    const owner = await createUser()
    const farm = await createFarmOfUser(owner)
    const organization = await createOrganization(["researcher"])

    await expectRejectionWith(
      grantRoleToFarm(fdm, owner, organization.slug, farm, "advisor"),
      NOT_ACCEPTED,
    )
  })

  it("invites an organization with a farm role it accepts", async () => {
    const owner = await createUser()
    const farm = await createFarmOfUser(owner)
    const organization = await createOrganization(["researcher"])

    await expect(
      grantRoleToFarm(fdm, owner, organization.slug, farm, "researcher"),
    ).resolves.toBeUndefined()
  })

  it("treats an organization without a setting as accepting every farm role", async () => {
    const owner = await createUser()
    const farm = await createFarmOfUser(owner)
    const organization = await createOrganization(null)

    await expect(
      grantRoleToFarm(fdm, owner, organization.slug, farm, "owner"),
    ).resolves.toBeUndefined()
  })

  it("rejects accepting an invitation for a farm role the organization no longer accepts", async () => {
    const owner = await createUser()
    const admin = await createUser()
    const farm = await createFarmOfUser(owner)
    const organization = await createOrganization(null)
    await addMember(organization.id, admin, "admin")
    await grantRoleToFarm(fdm, owner, organization.slug, farm, "advisor")
    await setAcceptedFarmRoles(organization.id, ["researcher"])

    const pending = (await listPrincipalsForFarm(fdm, owner, farm)).find(
      (p) => p.id === organization.id,
    )
    await expectRejectionWith(
      acceptInvitation(fdm, pending?.invitation_id ?? "", admin),
      NOT_ACCEPTED,
    )
  })

  it("rejects changing the farm role of an organization to one it does not accept", async () => {
    const owner = await createUser()
    const admin = await createUser()
    const farm = await createFarmOfUser(owner)
    const organization = await createOrganization(null)
    await addMember(organization.id, admin, "admin")
    await grantRoleToFarm(fdm, owner, organization.slug, farm, "advisor")
    const pending = (await listPrincipalsForFarm(fdm, owner, farm)).find(
      (p) => p.id === organization.id,
    )
    await acceptInvitation(fdm, pending?.invitation_id ?? "", admin)
    await setAcceptedFarmRoles(organization.id, ["advisor"])

    await expectRejectionWith(
      updateRoleOfPrincipalAtFarm(fdm, owner, organization.slug, farm, "owner"),
      NOT_ACCEPTED,
    )
    // The existing role stays in place when the setting is narrowed
    const active = (await listPrincipalsForFarm(fdm, owner, farm)).find(
      (p) => p.id === organization.id,
    )
    expect(active?.role).toBe("advisor")
  })

  it("gives every principal the farm roles it accepts", async () => {
    const user = await createUser()
    const everything = await createOrganization(null)
    const reportsOnly = await createOrganization([])
    const readOnly = await createOrganization(["researcher"])

    const principals = await getPrincipals(fdm, [user, everything.id, reportsOnly.id, readOnly.id])

    expect(principals.get(user)?.acceptedFarmRoles).toEqual(["owner", "advisor", "researcher"])
    expect(principals.get(everything.id)?.acceptedFarmRoles).toEqual([
      "owner",
      "advisor",
      "researcher",
    ])
    expect(principals.get(reportsOnly.id)?.acceptedFarmRoles).toEqual([])
    expect(principals.get(readOnly.id)?.acceptedFarmRoles).toEqual(["researcher"])
  })

  it("gives an organization the default farm role it chose, as long as it accepts that role", async () => {
    const user = await createUser()
    const withDefault = await createOrganization(null)
    const narrowedBelowDefault = await createOrganization(["researcher"])
    const withoutDefault = await createOrganization(null)
    await fdm
      .update(authNSchema.organization)
      .set({ defaultFarmRole: "researcher" })
      .where(eq(authNSchema.organization.id, withDefault.id))
    await fdm
      .update(authNSchema.organization)
      .set({ defaultFarmRole: "advisor" })
      .where(eq(authNSchema.organization.id, narrowedBelowDefault.id))

    const principals = await getPrincipals(fdm, [
      user,
      withDefault.id,
      narrowedBelowDefault.id,
      withoutDefault.id,
    ])

    expect(principals.get(withDefault.id)?.defaultFarmRole).toBe("researcher")
    expect(principals.get(narrowedBelowDefault.id)?.defaultFarmRole).toBeNull()
    expect(principals.get(withoutDefault.id)?.defaultFarmRole).toBeNull()
    expect(principals.get(user)?.defaultFarmRole).toBeNull()
  })

  it("lists the farms on which the organization holds a farm role it no longer accepts", async () => {
    const owner = await createUser()
    const admin = await createUser()
    const organization = await createOrganization(null)
    await addMember(organization.id, admin, "admin")
    const farmAdvisor = await createFarmOfUser(owner)
    const farmResearcher = await createFarmOfUser(owner)
    for (const [farm, role] of [
      [farmAdvisor, "advisor"],
      [farmResearcher, "researcher"],
    ] as const) {
      await grantRoleToFarm(fdm, owner, organization.slug, farm, role)
      const pending = (await listPrincipalsForFarm(fdm, owner, farm)).find(
        (p) => p.id === organization.id,
      )
      await acceptInvitation(fdm, pending?.invitation_id ?? "", admin)
    }
    await setAcceptedFarmRoles(organization.id, ["researcher"])

    const farms = await listFarmsWithUnacceptedRole(fdm, admin, organization.id)

    expect(farms.map((farm) => [farm.b_id_farm, farm.role])).toEqual([[farmAdvisor, "advisor"]])
  })

  /** Gives the organization an active farm role through an accepted invitation. */
  const giveOrganizationFarmRole = async (
    owner: string,
    admin: string,
    organization: { id: string; slug: string },
    farm: string,
    role: Role,
  ) => {
    await grantRoleToFarm(fdm, owner, organization.slug, farm, role)
    const pending = (await listPrincipalsForFarm(fdm, owner, farm)).find(
      (p) => p.id === organization.id,
    )
    await acceptInvitation(fdm, pending?.invitation_id ?? "", admin)
  }

  it("lets an organization admin give up the farm role of the organization", async () => {
    const owner = await createUser()
    const admin = await createUser()
    const organization = await createOrganization(null)
    await addMember(organization.id, admin, "admin")
    const farm = await createFarmOfUser(owner)
    await giveOrganizationFarmRole(owner, admin, organization, farm, "advisor")
    await setAcceptedFarmRoles(organization.id, ["researcher"])

    await revokeOrganizationFromFarm(fdm, admin, organization.id, farm)

    expect(await listFarmsWithUnacceptedRole(fdm, admin, organization.id)).toEqual([])
    const principals = await listPrincipalsForFarm(fdm, owner, farm)
    expect(principals.some((p) => p.id === organization.id)).toBe(false)
  })

  it("rejects giving up the farm role of the organization for a plain member", async () => {
    const owner = await createUser()
    const admin = await createUser()
    const member = await createUser()
    const organization = await createOrganization(null)
    await addMember(organization.id, admin, "admin")
    await addMember(organization.id, member, "member")
    const farm = await createFarmOfUser(owner)
    await giveOrganizationFarmRole(owner, admin, organization, farm, "advisor")

    await expectRejectionWith(
      revokeOrganizationFromFarm(fdm, member, organization.id, farm),
      "Principal does not have permission to perform this action",
    )
  })

  it("rejects giving up the farm role when the organization is the only owner of the farm", async () => {
    const owner = await createUser()
    const admin = await createUser()
    const organization = await createOrganization(null)
    await addMember(organization.id, admin, "admin")
    const farm = await createFarmOfUser(owner)
    await giveOrganizationFarmRole(owner, admin, organization, farm, "owner")
    await revokePrincipalFromFarm(fdm, owner, `${owner.toLowerCase()}@example.com`, farm)

    await expectRejectionWith(
      revokeOrganizationFromFarm(fdm, admin, organization.id, farm),
      "Farm should have at least 1 owner",
    )
  })

  it("lets a new organization accept advisor and researcher, not owner, by default", async () => {
    const fdmAuth = createFdmAuth(fdm, undefined, undefined, undefined, true)
    const creator = await createUser()
    const id = createId().toLowerCase()

    const organization = await fdmAuth.api.createOrganization({
      body: { name: `New organization ${id}`, slug: `new-organization-${id}`, userId: creator },
    })

    expect(
      (await getPrincipals(fdm, [organization.id])).get(organization.id)?.acceptedFarmRoles,
    ).toEqual(["advisor", "researcher"])
  })

  it("starts every new organization unverified, whatever it sends", async () => {
    const fdmAuth = createFdmAuth(fdm, undefined, undefined, undefined, true)
    const creator = await createUser()
    const id = createId().toLowerCase()

    const organization = await fdmAuth.api.createOrganization({
      body: {
        name: `Self verified ${id}`,
        slug: `self-verified-${id}`,
        userId: creator,
        isVerified: true,
        metadata: { isVerified: true },
      } as never,
    })

    expect((await getPrincipals(fdm, [organization.id])).get(organization.id)?.isVerified).toBe(
      false,
    )
  })

  it("keeps the farm roles a new organization chooses and rejects unknown roles", async () => {
    const fdmAuth = createFdmAuth(fdm, undefined, undefined, undefined, true)
    const creator = await createUser()
    const id = createId().toLowerCase()

    const organization = await fdmAuth.api.createOrganization({
      body: {
        name: `Chosen roles ${id}`,
        slug: `chosen-roles-${id}`,
        userId: creator,
        acceptedFarmRoles: ["owner"],
      },
    })
    expect(
      (await getPrincipals(fdm, [organization.id])).get(organization.id)?.acceptedFarmRoles,
    ).toEqual(["owner"])

    await expect(
      fdmAuth.api.createOrganization({
        body: {
          name: `Typo roles ${id}`,
          slug: `typo-roles-${id}`,
          userId: creator,
          acceptedFarmRoles: ["Advisor"],
        },
      }),
    ).rejects.toThrow("acceptedFarmRoles may only contain owner, advisor and researcher")
  })

  it("keeps the default farm role a new organization chooses and rejects one it does not accept", async () => {
    const fdmAuth = createFdmAuth(fdm, undefined, undefined, undefined, true)
    const creator = await createUser()
    const id = createId().toLowerCase()

    const organization = await fdmAuth.api.createOrganization({
      body: {
        name: `Default role ${id}`,
        slug: `default-role-${id}`,
        userId: creator,
        acceptedFarmRoles: ["advisor", "researcher"],
        defaultFarmRole: "researcher",
      },
    })
    expect(
      (await getPrincipals(fdm, [organization.id])).get(organization.id)?.defaultFarmRole,
    ).toBe("researcher")

    await expect(
      fdmAuth.api.createOrganization({
        body: {
          name: `Wrong default ${id}`,
          slug: `wrong-default-${id}`,
          userId: creator,
          acceptedFarmRoles: ["researcher"],
          defaultFarmRole: "owner",
        },
      }),
    ).rejects.toThrow("defaultFarmRole must be one of the accepted farm roles")
  })

  /** An organization created by a signed-up user, with a session cookie to delete it as that user. */
  const createDeletableOrganization = async () => {
    const fdmAuth = createFdmAuth(fdm, undefined, undefined, undefined, true)
    const id = createId().toLowerCase()
    const signUp = await fdmAuth.api.signUpEmail({
      body: {
        name: `Deleter ${id}`,
        email: `deleter-${id}@example.com`,
        password: `pw-${id}-test`,
      },
      returnHeaders: true,
    })
    const creator = signUp.response.user.id
    const organization = await fdmAuth.api.createOrganization({
      body: {
        name: `Deleted ${id}`,
        slug: `deleted-${id}`,
        userId: creator,
        acceptedFarmRoles: ["owner", "advisor", "researcher"],
      },
    })
    const cookie = (signUp.headers.get("set-cookie") ?? "").split(";")[0]
    const deleteIt = () =>
      fdmAuth.api.deleteOrganization({
        headers: new Headers({ cookie }),
        body: { organizationId: organization.id },
      })
    return { creator, organization, deleteIt }
  }

  it("refuses to delete an organization that is the only owner of a farm", async () => {
    const { organization, deleteIt } = await createDeletableOrganization()
    const owner = await createUser()
    const farm = await createFarmOfUser(owner)
    // The organization accepted an invitation as owner; then the user left the farm
    await grantRole(fdm, "farm", "owner", farm, organization.id)
    await revokePrincipal(fdm, "farm", farm, owner)

    await expect(deleteIt()).rejects.toThrow("The organization is the only owner of a farm")
    expect((await getPrincipals(fdm, [organization.id])).has(organization.id)).toBe(true)

    // With another owner, it can be deleted
    await grantRole(fdm, "farm", "owner", farm, owner)
    await expect(deleteIt()).resolves.toBeDefined()
  })

  it("revokes the roles of an organization when it is deleted", async () => {
    const { organization, deleteIt } = await createDeletableOrganization()
    const owner = await createUser()
    const farm = await createFarmOfUser(owner)
    // The organization accepted an invitation to the farm; the test grants the role directly
    await grantRole(fdm, "farm", "advisor", farm, organization.id)
    const reportType = `restricted_${createId()}`
    const b_id_granting = await grantReportType(fdm, reportType, organization.id)

    await deleteIt()

    // Revoked, not removed, so the history of who had access stays
    const roles = await fdm
      .select({ resource: authZSchema.role.resource, deleted: authZSchema.role.deleted })
      .from(authZSchema.role)
      .where(eq(authZSchema.role.principal_id, organization.id))
    expect(roles.map((role) => role.resource)).toEqual(["farm"])
    expect(roles[0]?.deleted).toBeInstanceOf(Date)
    // The grant of the report type stays, so the type does not open to every organization
    const revoking = await fdm
      .select()
      .from(fdmSchema.reportTypeRevoking)
      .where(eq(fdmSchema.reportTypeRevoking.b_id_granting, b_id_granting))
    expect(revoking).toEqual([])
    await expect(isReportTypeAvailableUnchecked(fdm, reportType, createId())).resolves.toBe(false)
  })

  it("rejects listing the farms with an unaccepted role for a non-member", async () => {
    const outsider = await createUser()
    const organization = await createOrganization(null)

    await expectRejectionWith(
      listFarmsWithUnacceptedRole(fdm, outsider, organization.id),
      "Principal does not have permission to perform this action",
    )
  })
})
