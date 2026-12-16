import { eq } from "drizzle-orm"
import { beforeAll, describe, expect, inject, it } from "vitest"
import type { FdmAuth } from "./authentication"
import type { FdmServerType } from "./fdm-server.types"
import { createFdmAuth } from "./authentication"
import { grantRole } from "./authorization"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import { addFarm, removeFarm } from "./farm"
import {
  addFarmToGroup,
  createFarmGroup,
  getFarmGroup,
  getFarmIdsOfOrganization,
  listFarmGroups,
  listFarmGroupsOfOrganizations,
  removeFarmFromGroup,
  removeFarmGroup,
  removeFarmGroupMembership,
  renameFarmGroup,
  updateFarmGroupMembership,
} from "./farm-group"
import { createFdmServer } from "./fdm-server"
import { createId } from "./id"
import { addReport } from "./report"
import { shareReport, withdrawReport } from "./report-sharing"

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

describe("Farm group functions", () => {
  let fdm: FdmServerType
  let fdmAuth: FdmAuth
  let member_id: string
  let outsider_id: string
  let b_id_organization: string
  let b_id_farm_a: string
  let b_id_farm_b: string
  let b_id_farm_other: string

  const createUser = async (name: string) => {
    const result = await fdmAuth.api.signUpEmail({
      headers: undefined,
      body: {
        email: `${name}@example.com`,
        name,
        username: name,
        password: "password",
      } as any,
    })
    return result.user.id
  }

  beforeAll(async () => {
    fdm = createFdmServer(
      inject("host"),
      inject("port"),
      inject("user"),
      inject("password"),
      inject("database"),
    )
    fdmAuth = createFdmAuth(
      fdm,
      { clientId: "mock_google_client_id", clientSecret: "mock_google_client_secret" },
      {
        clientId: "mock_ms_client_id",
        tenantId: "common",
        privateKey: "mock_ms_private_key",
        certThumbprint: "mock_ms_thumbprint",
      },
      undefined,
      true,
    )

    member_id = await createUser("farmgroupmember")
    outsider_id = await createUser("farmgroupoutsider")

    b_id_organization = createId()
    await fdm.insert(authNSchema.organization).values({
      id: b_id_organization,
      name: "Farm Group Org",
      slug: `farm-group-org-${b_id_organization.toLowerCase()}`,
      createdAt: new Date(),
    })
    await fdm.insert(authNSchema.member).values({
      id: createId(),
      organizationId: b_id_organization,
      userId: member_id,
      role: "owner",
      createdAt: new Date(),
    })

    // Two farms of the organization, one farm that is not
    b_id_farm_a = await addFarm(fdm, member_id, "Farm A", null, null, null)
    b_id_farm_b = await addFarm(fdm, member_id, "Farm B", null, null, null)
    b_id_farm_other = await addFarm(fdm, member_id, "Farm other", null, null, null)
    await grantRole(fdm, "farm", "owner", b_id_farm_a, b_id_organization)
    await grantRole(fdm, "farm", "owner", b_id_farm_b, b_id_organization)
  })

  describe("createFarmGroup", () => {
    it("should create a group and trim the name", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "  Project A ")
      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.b_name_group).toBe("Project A")
      expect(group.b_id_organization).toBe(b_id_organization)
      expect(group.b_id_farms).toEqual([])
    })

    it("should reject principals that are not a member of the organization", async () => {
      await expect(createFarmGroup(fdm, outsider_id, b_id_organization, "Nope")).rejects.toThrow(
        DENIED,
      )
    })

    it("should reject empty names and duplicate names in the same organization", async () => {
      await expectCause(
        createFarmGroup(fdm, member_id, b_id_organization, "   "),
        "Name of the farm group is required",
      )
      await createFarmGroup(fdm, member_id, b_id_organization, "Duplicate")
      await expectCause(
        createFarmGroup(fdm, member_id, b_id_organization, "duplicate"),
        "already exists",
      )
    })
  })

  describe("getFarmGroup / listFarmGroups", () => {
    it("should deny access to principals without a role on the group", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Private")
      await expect(getFarmGroup(fdm, outsider_id, b_id_group)).rejects.toThrow(DENIED)
      await expect(getFarmGroup(fdm, member_id, createId())).rejects.toThrow()
    })

    it("should list groups of an organization ordered by name", async () => {
      const orgId = createId()
      await fdm.insert(authNSchema.organization).values({
        id: orgId,
        name: "List Org",
        slug: `list-org-${orgId.toLowerCase()}`,
        createdAt: new Date(),
      })
      await fdm.insert(authNSchema.member).values({
        id: createId(),
        organizationId: orgId,
        userId: member_id,
        role: "owner",
        createdAt: new Date(),
      })
      expect(await listFarmGroups(fdm, member_id, orgId)).toEqual([])

      await createFarmGroup(fdm, member_id, orgId, "Melkvee")
      await createFarmGroup(fdm, member_id, orgId, "Akkerbouw")
      const groups = await listFarmGroups(fdm, member_id, orgId)
      expect(groups.map((g) => g.b_name_group)).toEqual(["Akkerbouw", "Melkvee"])
      await expect(listFarmGroups(fdm, outsider_id, orgId)).rejects.toThrow(DENIED)
    })
  })

  describe("listFarmGroupsOfOrganizations", () => {
    const createOrganization = async (members: string[]) => {
      const orgId = createId()
      await fdm.insert(authNSchema.organization).values({
        id: orgId,
        name: `Batch Org ${orgId}`,
        slug: `batch-org-${orgId.toLowerCase()}`,
        createdAt: new Date(),
      })
      for (const userId of members) {
        await fdm.insert(authNSchema.member).values({
          id: createId(),
          organizationId: orgId,
          userId,
          role: "member",
          createdAt: new Date(),
        })
      }
      return orgId
    }

    it("should return the same groups per organization as listFarmGroups", async () => {
      const orgA = await createOrganization([member_id])
      const orgB = await createOrganization([member_id])
      const orgEmpty = await createOrganization([member_id])
      const groupA2 = await createFarmGroup(fdm, member_id, orgA, "Zuid")
      await createFarmGroup(fdm, member_id, orgA, "Noord")
      await createFarmGroup(fdm, member_id, orgB, "Melkvee")
      await grantRole(fdm, "farm", "owner", b_id_farm_a, orgA)
      await addFarmToGroup(fdm, member_id, groupA2, b_id_farm_a)

      const groups = await listFarmGroupsOfOrganizations(fdm, member_id, [orgA, orgB, orgEmpty])

      expect([...groups.keys()].sort()).toEqual([orgA, orgB, orgEmpty].sort())
      for (const orgId of [orgA, orgB, orgEmpty]) {
        expect(groups.get(orgId)).toEqual(await listFarmGroups(fdm, member_id, orgId))
      }
      expect(groups.get(orgA)?.map((g) => g.b_name_group)).toEqual(["Noord", "Zuid"])
      expect(groups.get(orgA)?.[1].b_id_farms).toEqual([b_id_farm_a])
    })

    it("should return an empty map without organizations", async () => {
      expect((await listFarmGroupsOfOrganizations(fdm, member_id, [])).size).toBe(0)
    })

    it("should reject a principal that is not a member of one of the organizations", async () => {
      const orgMember = await createOrganization([member_id])
      const orgOther = await createOrganization([outsider_id])
      await expect(
        listFarmGroupsOfOrganizations(fdm, member_id, [orgMember, orgOther]),
      ).rejects.toThrow(DENIED)
    })
  })

  describe("renameFarmGroup", () => {
    it("should rename a group and reject names that are in use", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Old name")
      await createFarmGroup(fdm, member_id, b_id_organization, "Taken name")
      await renameFarmGroup(fdm, member_id, b_id_group, "New name")
      expect((await getFarmGroup(fdm, member_id, b_id_group)).b_name_group).toBe("New name")

      await expectCause(renameFarmGroup(fdm, member_id, b_id_group, "taken name"), "already exists")
      await expect(renameFarmGroup(fdm, outsider_id, b_id_group, "Hacked")).rejects.toThrow(DENIED)
    })
  })

  describe("membership", () => {
    it("should add a farm to multiple groups and derive membership", async () => {
      const group1 = await createFarmGroup(fdm, member_id, b_id_organization, "Member group 1")
      const group2 = await createFarmGroup(fdm, member_id, b_id_organization, "Member group 2")

      await addFarmToGroup(fdm, member_id, group1, b_id_farm_a)
      await addFarmToGroup(fdm, member_id, group2, b_id_farm_a)
      await addFarmToGroup(fdm, member_id, group1, b_id_farm_b)
      // Adding an active member again is a no-op
      await addFarmToGroup(fdm, member_id, group1, b_id_farm_a)

      expect((await getFarmGroup(fdm, member_id, group1)).b_id_farms.sort()).toEqual(
        [b_id_farm_a, b_id_farm_b].sort(),
      )
      expect((await getFarmGroup(fdm, member_id, group2)).b_id_farms).toEqual([b_id_farm_a])
    })

    it("should record a leaving event instead of deleting the joining", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Leaving group")
      await addFarmToGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        new Date("2020-01-01T00:00:00Z"),
      )
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a)
      // Removing a non-member is a no-op
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a)

      expect((await getFarmGroup(fdm, member_id, b_id_group)).b_id_farms).toEqual([])
      const joinings = await fdm
        .select()
        .from(schema.farmGroupJoining)
        .where(eq(schema.farmGroupJoining.b_id_group, b_id_group))
      const leavings = await fdm
        .select()
        .from(schema.farmGroupLeaving)
        .where(eq(schema.farmGroupLeaving.b_id_group, b_id_group))
      expect(joinings).toHaveLength(1)
      expect(leavings).toHaveLength(1)
    })

    it("should cancel a membership that starts today when no date is given", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Cancel group")
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a)
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a)

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.b_id_farms).toEqual([])
      expect(group.memberships).toEqual([])
      const joinings = await fdm
        .select()
        .from(schema.farmGroupJoining)
        .where(eq(schema.farmGroupJoining.b_id_group, b_id_group))
      const leavings = await fdm
        .select()
        .from(schema.farmGroupLeaving)
        .where(eq(schema.farmGroupLeaving.b_id_group, b_id_group))
      expect(joinings).toHaveLength(0)
      expect(leavings).toHaveLength(0)
    })

    it("should allow a farm to rejoin after leaving, repeatedly", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Rejoin group")
      for (let i = 0; i < 3; i++) {
        await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_b)
        expect((await getFarmGroup(fdm, member_id, b_id_group)).b_id_farms).toEqual([b_id_farm_b])
        await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_b)
        expect((await getFarmGroup(fdm, member_id, b_id_group)).b_id_farms).toEqual([])
      }
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_b)
      expect((await getFarmGroup(fdm, member_id, b_id_group)).b_id_farms).toEqual([b_id_farm_b])
    })

    it("should reject farms that do not belong to the organization", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Foreign group")
      await expectCause(
        addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_other),
        "does not belong to the organization",
      )
    })

    it("should reject principals without permission", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Guarded group")
      await expect(addFarmToGroup(fdm, outsider_id, b_id_group, b_id_farm_a)).rejects.toThrow(
        DENIED,
      )
      await expect(removeFarmFromGroup(fdm, outsider_id, b_id_group, b_id_farm_a)).rejects.toThrow(
        DENIED,
      )
    })
  })

  describe("membership dates", () => {
    const day = 24 * 60 * 60 * 1000

    it("should use the dates chosen by the user, not the moment of recording", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Dated group")
      const from = new Date("2020-03-01T00:00:00Z")
      const until = new Date("2021-03-01T00:00:00Z")
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, from)
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a, until)

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      // The period lies in the past, so the farm is not part of the group now
      expect(group.b_id_farms).toEqual([])
      expect(group.memberships).toEqual([
        { b_id_farm: b_id_farm_a, b_group_joined: from, b_group_leaved: until },
      ])
    })

    it("should treat a start date in the future as not yet part of the group", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Future group")
      const from = new Date(Date.now() + 30 * day)
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, from)

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.b_id_farms).toEqual([])
      expect(group.memberships[0].b_group_joined).toEqual(from)
      expect(group.memberships[0].b_group_leaved).toBeNull()
    })

    it("should keep the farm in the group until an end date in the future", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Ending group")
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, new Date(Date.now() - 30 * day))
      const until = new Date(Date.now() + 30 * day)
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a, until)

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.b_id_farms).toEqual([b_id_farm_a])
      expect(group.memberships[0].b_group_leaved).toEqual(until)
    })

    it("should support several periods of the same farm", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Periods group")
      const t = (iso: string) => new Date(iso)
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_b, t("2019-01-01T00:00:00Z"))
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_b, t("2019-06-01T00:00:00Z"))
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_b, t("2020-01-01T00:00:00Z"))

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([
        {
          b_id_farm: b_id_farm_b,
          b_group_joined: t("2019-01-01T00:00:00Z"),
          b_group_leaved: t("2019-06-01T00:00:00Z"),
        },
        { b_id_farm: b_id_farm_b, b_group_joined: t("2020-01-01T00:00:00Z"), b_group_leaved: null },
      ])
      expect(group.b_id_farms).toEqual([b_id_farm_b])
    })

    it("should reject an end date that is not after the start date", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Order group")
      const from = new Date("2020-03-01T00:00:00Z")
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, from)
      await expectCause(
        removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a, from),
        "must be after",
      )
    })

    it("should move a later end date forward and reject an earlier start date", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Conflict group")
      await addFarmToGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        new Date("2020-03-01T00:00:00Z"),
      )
      await removeFarmFromGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        new Date("2025-01-01T00:00:00Z"),
      )
      // Ending earlier than the planned end date moves the end date forward
      await removeFarmFromGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        new Date("2024-01-01T00:00:00Z"),
      )
      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([
        {
          b_id_farm: b_id_farm_a,
          b_group_joined: new Date("2020-03-01T00:00:00Z"),
          b_group_leaved: new Date("2024-01-01T00:00:00Z"),
        },
      ])
      const leavings = await fdm
        .select()
        .from(schema.farmGroupLeaving)
        .where(eq(schema.farmGroupLeaving.b_id_group, b_id_group))
      expect(leavings).toHaveLength(1)

      await expectCause(
        addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, new Date("2019-01-01T00:00:00Z")),
        "later date",
      )
    })

    it("should allow a closed period before a later period, but not an overlapping one", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Earlier group")
      const t = (iso: string) => new Date(iso)
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2024-01-01T00:00:00Z"))

      await expectCause(
        addFarmToGroup(
          fdm,
          member_id,
          b_id_group,
          b_id_farm_a,
          t("2020-01-01T00:00:00Z"),
          t("2025-01-01T00:00:00Z"),
        ),
        "overlaps",
      )
      await addFarmToGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        t("2020-01-01T00:00:00Z"),
        t("2021-01-01T00:00:00Z"),
      )

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([
        {
          b_id_farm: b_id_farm_a,
          b_group_joined: t("2020-01-01T00:00:00Z"),
          b_group_leaved: t("2021-01-01T00:00:00Z"),
        },
        { b_id_farm: b_id_farm_a, b_group_joined: t("2024-01-01T00:00:00Z"), b_group_leaved: null },
      ])
    })

    it("should move a planned end date to today when removing without a date", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Earlier end")
      const from = new Date("2020-01-01T00:00:00Z")
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, from)
      await removeFarmFromGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      )
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a)

      const now = new Date()
      const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([
        { b_id_farm: b_id_farm_a, b_group_joined: from, b_group_leaved: midnight },
      ])
      const leavings = await fdm
        .select()
        .from(schema.farmGroupLeaving)
        .where(eq(schema.farmGroupLeaving.b_id_group, b_id_group))
      expect(leavings).toHaveLength(1)
    })

    it("should cancel a membership that starts today including its end date", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Cancel ended")
      await addFarmToGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        undefined,
        new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      )
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a)

      const joinings = await fdm
        .select()
        .from(schema.farmGroupJoining)
        .where(eq(schema.farmGroupJoining.b_id_group, b_id_group))
      const leavings = await fdm
        .select()
        .from(schema.farmGroupLeaving)
        .where(eq(schema.farmGroupLeaving.b_id_group, b_id_group))
      expect(joinings).toHaveLength(0)
      expect(leavings).toHaveLength(0)
    })

    it("should reject an end date before the start of the open period", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Before group")
      await addFarmToGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        new Date("2020-03-01T00:00:00Z"),
      )
      await expectCause(
        removeFarmFromGroup(
          fdm,
          member_id,
          b_id_group,
          b_id_farm_a,
          new Date("2019-01-01T00:00:00Z"),
        ),
        "must be after",
      )
    })

    it("should update the dates of an existing period", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Update group")
      const t = (iso: string) => new Date(iso)
      const update = (joined: string, changes: Parameters<typeof updateFarmGroupMembership>[5]) =>
        updateFarmGroupMembership(fdm, member_id, b_id_group, b_id_farm_a, t(joined), changes)
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2020-03-01T00:00:00Z"))
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2021-03-01T00:00:00Z"))
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2022-01-01T00:00:00Z"))

      // Move the start and the end
      await update("2020-03-01T00:00:00Z", {
        b_group_joined: t("2020-01-01T00:00:00Z"),
        b_group_leaved: t("2021-06-01T00:00:00Z"),
      })
      // Set an end date on the open period, then remove it again
      await update("2022-01-01T00:00:00Z", { b_group_leaved: t("2023-01-01T00:00:00Z") })
      await update("2022-01-01T00:00:00Z", { b_group_leaved: null })

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([
        {
          b_id_farm: b_id_farm_a,
          b_group_joined: t("2020-01-01T00:00:00Z"),
          b_group_leaved: t("2021-06-01T00:00:00Z"),
        },
        { b_id_farm: b_id_farm_a, b_group_joined: t("2022-01-01T00:00:00Z"), b_group_leaved: null },
      ])
    })

    it("should reject an invalid update", async () => {
      const b_id_group = await createFarmGroup(
        fdm,
        member_id,
        b_id_organization,
        "Update bad group",
      )
      const t = (iso: string) => new Date(iso)
      const update = (
        principal: string,
        joined: string,
        changes: Parameters<typeof updateFarmGroupMembership>[5],
      ) => updateFarmGroupMembership(fdm, principal, b_id_group, b_id_farm_a, t(joined), changes)
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2020-01-01T00:00:00Z"))
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2021-01-01T00:00:00Z"))
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2022-01-01T00:00:00Z"))

      await expectCause(
        update(member_id, "2022-01-01T00:00:00Z", { b_group_leaved: t("2021-12-01T00:00:00Z") }),
        "must be after",
      )
      await expectCause(
        update(member_id, "2022-01-01T00:00:00Z", { b_group_joined: t("2020-06-01T00:00:00Z") }),
        "overlaps",
      )
      await expectCause(
        update(member_id, "2018-01-01T00:00:00Z", { b_group_leaved: t("2019-01-01T00:00:00Z") }),
        "not found",
      )
      await expectCause(
        update(outsider_id, "2022-01-01T00:00:00Z", { b_group_leaved: t("2023-01-01T00:00:00Z") }),
        DENIED,
      )
    })

    it("should delete a period as if the farm never was part of the group then", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Delete period")
      const t = (iso: string) => new Date(iso)
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2020-01-01T00:00:00Z"))
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2021-01-01T00:00:00Z"))
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2022-01-01T00:00:00Z"))

      await expectCause(
        removeFarmGroupMembership(
          fdm,
          outsider_id,
          b_id_group,
          b_id_farm_a,
          t("2020-01-01T00:00:00Z"),
        ),
        DENIED,
      )
      await removeFarmGroupMembership(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        t("2020-01-01T00:00:00Z"),
      )
      await expectCause(
        removeFarmGroupMembership(
          fdm,
          member_id,
          b_id_group,
          b_id_farm_a,
          t("2020-01-01T00:00:00Z"),
        ),
        "not found",
      )

      // Only the other period remains, without any trace of the deleted one
      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([
        { b_id_farm: b_id_farm_a, b_group_joined: t("2022-01-01T00:00:00Z"), b_group_leaved: null },
      ])
      const leavings = await fdm
        .select()
        .from(schema.farmGroupLeaving)
        .where(eq(schema.farmGroupLeaving.b_id_group, b_id_group))
      expect(leavings).toHaveLength(0)

      // Deleting the open period too leaves the farm with no history in the group
      await removeFarmGroupMembership(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        t("2022-01-01T00:00:00Z"),
      )
      expect((await getFarmGroup(fdm, member_id, b_id_group)).memberships).toEqual([])
    })

    it("should store the start and end date of a period in one step", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Atomic group")
      const t = (iso: string) => new Date(iso)
      await addFarmToGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm_a,
        t("2020-01-01T00:00:00Z"),
        t("2021-01-01T00:00:00Z"),
      )
      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([
        {
          b_id_farm: b_id_farm_a,
          b_group_joined: t("2020-01-01T00:00:00Z"),
          b_group_leaved: t("2021-01-01T00:00:00Z"),
        },
      ])
    })

    it("should not store anything when the end date cannot be recorded", async () => {
      const b_id_group = await createFarmGroup(
        fdm,
        member_id,
        b_id_organization,
        "Atomic bad group",
      )
      const t = (iso: string) => new Date(iso)
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, t("2020-01-01T00:00:00Z"))
      // Already a member on that date: the end date is not silently put on the existing period
      await expectCause(
        addFarmToGroup(
          fdm,
          member_id,
          b_id_group,
          b_id_farm_a,
          t("2020-06-01T00:00:00Z"),
          t("2021-01-01T00:00:00Z"),
        ),
        "already is part of the group on that date",
      )
      // An end date that is not after the start date leaves nothing behind
      await expectCause(
        addFarmToGroup(
          fdm,
          member_id,
          b_id_group,
          b_id_farm_b,
          t("2020-06-01T00:00:00Z"),
          t("2020-06-01T00:00:00Z"),
        ),
        "must be after",
      )
      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([
        { b_id_farm: b_id_farm_a, b_group_joined: t("2020-01-01T00:00:00Z"), b_group_leaved: null },
      ])
    })

    it("should default the start date to the start of today (UTC)", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Default group")
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a)
      const group = await getFarmGroup(fdm, member_id, b_id_group)
      const now = new Date()
      const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
      expect(group.memberships[0].b_group_joined).toEqual(midnight)
    })

    it("should reject ending a membership that has not started yet without a date", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Planned group")
      const from = new Date(Date.now() + 30 * day)
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, from)
      await expectCause(
        removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a),
        "has not started yet",
      )
      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([
        { b_id_farm: b_id_farm_a, b_group_joined: from, b_group_leaved: null },
      ])
    })

    it("should reject invalid dates", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Invalid group")
      await expectCause(
        addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a, new Date("nope")),
        "not a valid date",
      )
    })
  })

  describe("removal", () => {
    it("should remove a group with its membership events", async () => {
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Doomed group")
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a)
      await removeFarmFromGroup(fdm, member_id, b_id_group, b_id_farm_a)
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm_a)

      await expect(removeFarmGroup(fdm, outsider_id, b_id_group)).rejects.toThrow(DENIED)
      await removeFarmGroup(fdm, member_id, b_id_group)

      await expect(getFarmGroup(fdm, member_id, b_id_group)).rejects.toThrow()
      const groups = await listFarmGroups(fdm, member_id, b_id_organization)
      expect(groups.find((g) => g.b_id_group === b_id_group)).toBeUndefined()
      const joinings = await fdm
        .select()
        .from(schema.farmGroupJoining)
        .where(eq(schema.farmGroupJoining.b_id_group, b_id_group))
      expect(joinings).toHaveLength(0)
    })

    it("should drop group memberships when a farm is removed", async () => {
      const b_id_farm = await addFarm(fdm, member_id, "Temporary farm", null, null, null)
      await grantRole(fdm, "farm", "owner", b_id_farm, b_id_organization)
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Farm removal")
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm)

      await removeFarm(fdm, member_id, b_id_farm)

      expect((await getFarmGroup(fdm, member_id, b_id_group)).b_id_farms).toEqual([])
    })
  })

  describe("getFarmIdsOfOrganization", () => {
    it("returns the farms of the organization to a member", async () => {
      const farmIds = await getFarmIdsOfOrganization(fdm, member_id, b_id_organization)
      expect(farmIds.sort()).toEqual([b_id_farm_a, b_id_farm_b].sort())
    })

    it("rejects a user who is not a member", async () => {
      await expect(getFarmIdsOfOrganization(fdm, outsider_id, b_id_organization)).rejects.toThrow()
    })
  })

  describe("farms the organization only holds a report of", () => {
    /**
     * A farm of another owner that submitted a report for a data request of the organization and
     * left the request since, so only the report links it to the organization.
     */
    async function farmWithSharedReport() {
      const farm_owner = createId()
      const b_id_farm = await addFarm(fdm, farm_owner, "Farm with report", null, null, null)
      const b_id_report = await addReport(fdm, farm_owner, b_id_farm, {
        b_report_type: "fertilizer_plan",
        b_report_year: 2030,
        b_report_parameters: {},
        b_report_hash: "hash",
        b_report_input: null,
        b_report_output: {},
        b_report_schema_version: "1.0.0",
        b_report_file_path: "reports/test.pdf",
      })
      const b_id_request = createId()
      await fdm.insert(schema.dataRequests).values({
        b_id_request,
        b_id_organization,
        b_request_title: "Test request",
        b_request_purpose: "Testing",
        b_report_type: "fertilizer_plan",
        b_request_years: [2030],
        b_created_by: member_id,
      })
      await fdm
        .insert(schema.dataRequestApproving)
        .values({ b_id_request, b_approved_by: "operator" })
      await fdm
        .insert(schema.dataRequestJoining)
        .values({ b_id_request, b_id_farm, b_joined_by: farm_owner })
      await shareReport(fdm, farm_owner, b_id_report, b_id_organization, b_id_request)
      await fdm
        .insert(schema.dataRequestLeaving)
        .values({ b_id_request, b_id_farm, b_leaved_by: farm_owner })
      return { farm_owner, b_id_farm, b_id_report }
    }

    it("can be put in a group of the organization", async () => {
      const { b_id_farm } = await farmWithSharedReport()
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Reports only")

      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm)

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.b_id_farms).toEqual([b_id_farm])
      // The group grants nothing on the farm
      await expect(
        getFarmIdsOfOrganization(fdm, member_id, b_id_organization),
      ).resolves.not.toContain(b_id_farm)
    })

    it("are refused once the report is withdrawn", async () => {
      const { farm_owner, b_id_farm, b_id_report } = await farmWithSharedReport()
      await withdrawReport(fdm, farm_owner, b_id_report, b_id_organization)
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Withdrawn")

      await expectCause(
        addFarmToGroup(fdm, member_id, b_id_group, b_id_farm),
        "does not belong to the organization",
      )
    })

    it("cannot be made part of a group again by changing a past period", async () => {
      const { farm_owner, b_id_farm, b_id_report } = await farmWithSharedReport()
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Reopened")
      const t = (iso: string) => new Date(iso)
      const update = (changes: Parameters<typeof updateFarmGroupMembership>[5]) =>
        updateFarmGroupMembership(
          fdm,
          member_id,
          b_id_group,
          b_id_farm,
          t("2020-01-01T00:00:00Z"),
          changes,
        )
      await addFarmToGroup(
        fdm,
        member_id,
        b_id_group,
        b_id_farm,
        t("2020-01-01T00:00:00Z"),
        t("2021-01-01T00:00:00Z"),
      )
      await withdrawReport(fdm, farm_owner, b_id_report, b_id_organization)

      // Removing the end date, moving it past today or moving the period into the future
      await expectCause(update({ b_group_leaved: null }), "does not belong to the organization")
      await expectCause(
        update({ b_group_leaved: t("2999-01-01T00:00:00Z") }),
        "does not belong to the organization",
      )
      await expectCause(
        update({
          b_group_joined: t("2998-01-01T00:00:00Z"),
          b_group_leaved: t("2999-01-01T00:00:00Z"),
        }),
        "does not belong to the organization",
      )
      // A change that stays in the past is still possible
      await update({ b_group_leaved: t("2020-06-01T00:00:00Z") })
      expect((await getFarmGroup(fdm, member_id, b_id_group)).memberships).toEqual([
        {
          b_id_farm,
          b_group_joined: t("2020-01-01T00:00:00Z"),
          b_group_leaved: t("2020-06-01T00:00:00Z"),
        },
      ])
    })

    it("leave the groups of the organization when the last report is withdrawn", async () => {
      const { farm_owner, b_id_farm, b_id_report } = await farmWithSharedReport()
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Leaving")
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm)

      await withdrawReport(fdm, farm_owner, b_id_report, b_id_organization)

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.b_id_farms).toEqual([])
      expect(group.memberships).toEqual([
        expect.objectContaining({ b_id_farm, b_group_leaved: expect.any(Date) }),
      ])
    })

    it("lose a planned membership when the last report is withdrawn", async () => {
      const { farm_owner, b_id_farm, b_id_report } = await farmWithSharedReport()
      const b_id_group = await createFarmGroup(fdm, member_id, b_id_organization, "Planned")
      const nextYear = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 0, 1))
      await addFarmToGroup(fdm, member_id, b_id_group, b_id_farm, nextYear)

      await withdrawReport(fdm, farm_owner, b_id_report, b_id_organization)

      const group = await getFarmGroup(fdm, member_id, b_id_group)
      expect(group.memberships).toEqual([])
    })
  })
})
