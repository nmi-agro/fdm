import type { Polygon } from "geojson"
import { getAnimalCategoriesCatalogue, getFeedCatalogue } from "@nmi-agro/fdm-data"
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm"
import { beforeAll, beforeEach, describe, expect, inject, it } from "vitest"
import type { FdmServerType } from "./fdm-server.types"
import { addAnimal } from "./animal"
import { parseApiKeyScope, resolveApiKeyScope } from "./api-key-scope"
import { type BetterAuth, createFdmAuth } from "./authentication"
import {
  actions,
  checkPermission,
  getRolesOfPrincipalForResource,
  getRolesOfPrincipalForResources,
  grantRole,
  listPrincipalsForResource,
  listResources,
  recordScopeDenial,
  resources,
  revokePrincipal,
  roles,
  updateRole,
  withAuditContext,
  withScopeDenialAudit,
} from "./authorization"
import { addBarn } from "./barn"
import {
  enableAnimalCategoryCatalogue,
  syncAnimalCategoryCatalogueArray,
  syncFeedCatalogueArray,
} from "./catalogues"
import * as schema from "./db/schema"
import * as authNSchema from "./db/schema-authn"
import * as authZSchema from "./db/schema-authz"
import { addFarm, getFarms } from "./farm"
import {
  addFarmToGroup,
  createFarmGroup,
  getFarmGroup,
  getFarmGroups,
  getFarmIdsOfOrganization,
  listFarmGroups,
  removeFarmGroup,
  renameFarmGroup,
  updateFarmGroupMembership,
} from "./farm-group"
import { createFdmServer } from "./fdm-server"
import { addFeedBatch, addFeedingAnimal, addFeedingHerd } from "./feed"
import { addField } from "./field"
import { addHerd } from "./herd"
import { createId } from "./id"
import { acceptInvitation } from "./invitation"
import { addExcreting, addManureDisposing, addManurePit } from "./manure"
import { addMilkDelivery, addMilkingAnimal, addMilkingHerd, addMilkTank } from "./milk"
import { getOrganizations } from "./organization"

describe("Authorization Functions", () => {
  let fdm: FdmServerType
  let fdmAuth: BetterAuth
  let principal_id: string
  let farm_id: string
  let organization_id: string
  let organization_owner_id: string
  let organization_member_email: string
  let organization_member_id: string
  let host: string
  let port: number
  let user: string
  let password: string
  let database: string

  beforeAll(async () => {
    host = inject("host")
    port = inject("port")
    user = inject("user")
    password = inject("password")
    database = inject("database")
    // Mock environment variables
    const googleAuth = {
      clientId: "mock_google_client_id",
      clientSecret: "mock_google_client_secret",
    }
    const microsoftAuth = {
      clientId: "mock_ms_client_id",
      tenantId: "common",
      privateKey: "mock_ms_private_key",
      certThumbprint: "mock_ms_thumbprint",
    }

    fdm = createFdmServer(host, port, user, password, database, 10) // allow some connections
    fdmAuth = createFdmAuth(fdm, googleAuth, microsoftAuth, undefined, true)
    principal_id = createId()
  })

  beforeEach(async () => {
    farm_id = createId()
    // Create a test farm
    const farmName = "Test Farm"
    const farmBusinessId = "123456"
    const farmAddress = "123 Farm Lane"
    const farmPostalCode = "12345"
    await addFarm(fdm, farmName, farmBusinessId, farmAddress, farmPostalCode, principal_id)
    const organization_owner_username = `orgowner${createId(8).toLowerCase()}`
    const organization_owner: any = await fdmAuth.api.signUpEmail({
      headers: undefined,
      body: {
        email: `${organization_owner_username}@example.com`,
        name: "Organization Owner",
        firstname: "Organization",
        surname: "Owner",
        username: organization_owner_username,
        password: "password",
      } as any,
    })
    organization_owner_id = organization_owner.user.id

    organization_id = createId()
    await fdm.insert(authNSchema.organization).values({
      id: organization_id,
      name: "Test Organization",
      slug: `test-org-${createId(8).toLowerCase()}`,
      createdAt: new Date(),
      metadata: JSON.stringify({ description: "Test organization" }),
    })

    // Make the owner a member
    await fdm.insert(authNSchema.member).values({
      id: createId(),
      organizationId: organization_id,
      userId: organization_owner_id,
      role: "owner",
      createdAt: new Date(),
    })

    // Set up member details for tests
    organization_member_email = `member${createId(8).toLowerCase()}@example.com`
    const member_user: any = await fdmAuth.api.signUpEmail({
      headers: undefined,
      body: {
        email: organization_member_email,
        name: "Organization Member",
        firstname: "Organization",
        surname: "Member",
        username: `member${createId(8).toLowerCase()}`,
        password: "password",
      } as any,
    })
    organization_member_id = member_user.user.id

    // Manually add member to organization
    await fdm.insert(authNSchema.member).values({
      id: createId(),
      organizationId: organization_id,
      userId: organization_member_id,
      role: "member",
      createdAt: new Date(),
    })
  })

  describe("checkPermission", () => {
    beforeAll(async () => {
      // addAnimal derives its category from the herd, and addFeedBatch looks up its feed type,
      // so both catalogues must exist, also when this file runs on its own
      await syncAnimalCategoryCatalogueArray(fdm, await getAnimalCategoriesCatalogue("rvo"))
      await syncFeedCatalogueArray(fdm, await getFeedCatalogue("nmi"))
    })

    it("should allow access if principal has the required role", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)
      await checkPermission(fdm, "farm", "read", farm_id, principal_id, "test")
    })

    it("should throw an error if principal does not have the required role", async () => {
      await expect(
        checkPermission(fdm, "farm", "read", farm_id, createId(), "test"),
      ).rejects.toThrowError("Principal does not have permission to perform this action")
    })

    it("should not throw an error in non-strict mode if principal does not have the required role", async () => {
      await expect(
        checkPermission(fdm, "farm", "read", farm_id, createId(), "test", false),
      ).resolves.toBe(false)
    })

    it("should grant access through the organization", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, organization_id)

      await checkPermission(fdm, "farm", "write", farm_id, organization_member_id, "test")
    })

    it("should not grant access through an organization not invited to a farm", async () => {
      await expect(
        checkPermission(fdm, "farm", "write", farm_id, organization_id, "test"),
      ).rejects.toThrow("Principal does not have permission to perform this action")
    })

    it("should not grant permissions higher than the organization permissions", async () => {
      await grantRole(fdm, "farm", "researcher", farm_id, organization_id)

      await expect(
        checkPermission(fdm, "farm", "write", farm_id, organization_member_id, "test"),
      ).rejects.toThrow("Principal does not have permission to perform this action")
    })

    it("should throw an error for unknown resource", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)
      await expect(
        checkPermission(fdm, "unknown_resource" as any, "read", farm_id, principal_id, "test"),
      ).rejects.toThrowError("Exception for checkPermission")
    })

    it("should resolve resource chains for barn, herd, and animal resources, including not-found cases", async () => {
      const real_farm_id = await addFarm(
        fdm,
        principal_id,
        "Livestock Test Farm",
        "123456",
        "Farm Lane 1",
        "1234AB",
      )
      await enableAnimalCategoryCatalogue(fdm, principal_id, real_farm_id, "rvo")

      const b_id_barn = await addBarn(fdm, principal_id, real_farm_id)
      await checkPermission(fdm, "barn", "read", b_id_barn, principal_id, "test")

      const l_id_herd = await addHerd(fdm, principal_id, real_farm_id, {
        l_id_category: "rvo_100",
      })
      await checkPermission(fdm, "herd", "read", l_id_herd, principal_id, "test")

      const l_id_animal = await addAnimal(fdm, principal_id, real_farm_id, l_id_herd)
      await checkPermission(fdm, "animal", "read", l_id_animal, principal_id, "test")

      await expect(
        checkPermission(fdm, "barn", "read", "non_existent_barn", principal_id, "test"),
      ).rejects.toThrowError("Principal does not have permission to perform this action")

      await expect(
        checkPermission(fdm, "herd", "read", "non_existent_herd", principal_id, "test"),
      ).rejects.toThrowError("Principal does not have permission to perform this action")

      await expect(
        checkPermission(fdm, "animal", "read", "non_existent_animal", principal_id, "test"),
      ).rejects.toThrowError("Principal does not have permission to perform this action")
    })

    it("should resolve the milk resource chain via tank, herd milking, delivery, and animal milking records", async () => {
      const real_farm_id = await addFarm(
        fdm,
        principal_id,
        "Milk Test Farm",
        "123456",
        "Farm Lane 1",
        "1234AB",
      )
      await enableAnimalCategoryCatalogue(fdm, principal_id, real_farm_id, "rvo")

      // Branch 1: resource_id matches a milk tank directly
      const l_id_milktank = await addMilkTank(fdm, principal_id, real_farm_id)
      await checkPermission(fdm, "milk", "read", l_id_milktank, principal_id, "test")

      // Branch 2: resource_id matches a herd-level milking record (l_id_herd)
      const l_id_herd = await addHerd(fdm, principal_id, real_farm_id, {
        l_id_category: "rvo_100",
      })
      await addMilkingHerd(fdm, principal_id, l_id_herd, l_id_milktank, new Date())
      await checkPermission(fdm, "milk", "read", l_id_herd, principal_id, "test")

      // Branch 3: resource_id matches a milk delivering record (l_id_milkdelivery)
      await addMilkDelivery(fdm, principal_id, l_id_milktank, new Date(), 100)
      const [delivering] = await fdm
        .select({ l_id_milkdelivery: schema.milkDelivering.l_id_milkdelivery })
        .from(schema.milkDelivering)
        .where(eq(schema.milkDelivering.l_id_milktank, l_id_milktank))
        .limit(1)
      await checkPermission(fdm, "milk", "read", delivering.l_id_milkdelivery, principal_id, "test")

      // Branch 4: resource_id matches an animal-level milking record (l_id_animal)
      const l_id_animal = await addAnimal(fdm, principal_id, real_farm_id, l_id_herd)
      await addMilkingAnimal(fdm, principal_id, l_id_animal, l_id_milktank, new Date())
      await checkPermission(fdm, "milk", "read", l_id_animal, principal_id, "test")

      // No branch matches: chain is empty, permission denied
      await expect(
        checkPermission(fdm, "milk", "read", "non_existent_milk_resource", principal_id, "test"),
      ).rejects.toThrowError("Principal does not have permission to perform this action")
    })

    it("should resolve the feed resource chain via batch, herd feeding, and animal feeding records", async () => {
      const real_farm_id = await addFarm(
        fdm,
        principal_id,
        "Feed Test Farm",
        "123456",
        "Farm Lane 1",
        "1234AB",
      )
      await enableAnimalCategoryCatalogue(fdm, principal_id, real_farm_id, "rvo")

      // Branch 1: resource_id matches a feed batch directly
      const f_id_batch = await addFeedBatch(
        fdm,
        principal_id,
        real_farm_id,
        "gras_kuil",
        "own_land",
      )
      await checkPermission(fdm, "feed", "read", f_id_batch, principal_id, "test")

      // Branch 2: resource_id matches a herd feeding record (l_id_herd)
      const l_id_herd = await addHerd(fdm, principal_id, real_farm_id, {
        l_id_category: "rvo_100",
      })
      await addFeedingHerd(fdm, principal_id, f_id_batch, l_id_herd, new Date())
      await checkPermission(fdm, "feed", "read", l_id_herd, principal_id, "test")

      // Branch 3: resource_id matches an animal feeding record (l_id_animal)
      const l_id_animal = await addAnimal(fdm, principal_id, real_farm_id, l_id_herd)
      await addFeedingAnimal(fdm, principal_id, f_id_batch, l_id_animal, new Date())
      await checkPermission(fdm, "feed", "read", l_id_animal, principal_id, "test")

      // No branch matches: chain is empty, permission denied
      await expect(
        checkPermission(fdm, "feed", "read", "non_existent_feed_resource", principal_id, "test"),
      ).rejects.toThrowError("Principal does not have permission to perform this action")
    })

    it("should resolve the manure resource chain via pit, excreting, and disposing records", async () => {
      const real_farm_id = await addFarm(
        fdm,
        principal_id,
        "Manure Test Farm",
        "123456",
        "Farm Lane 1",
        "1234AB",
      )
      await enableAnimalCategoryCatalogue(fdm, principal_id, real_farm_id, "rvo")

      // Branch 1: resource_id matches a manure pit directly
      const b_id_manurepit = await addManurePit(fdm, principal_id, real_farm_id)
      await checkPermission(fdm, "manure", "read", b_id_manurepit, principal_id, "test")

      // Branch 2: resource_id matches an excreting record (l_id_excreting)
      const l_id_herd = await addHerd(fdm, principal_id, real_farm_id, {
        l_id_category: "rvo_100",
      })
      const l_id_excreting = await addExcreting(fdm, principal_id, l_id_herd, b_id_manurepit)
      await checkPermission(fdm, "manure", "read", l_id_excreting, principal_id, "test")

      // Branch 3: resource_id matches a manure disposing record (p_id_disposing)
      await addManureDisposing(fdm, principal_id, b_id_manurepit, new Date(), 1000)
      const [disposing] = await fdm
        .select({ p_id_disposing: schema.manureDisposing.p_id_delivery })
        .from(schema.manureDisposing)
        .where(eq(schema.manureDisposing.b_id_manurepit, b_id_manurepit))
        .limit(1)
      await checkPermission(fdm, "manure", "read", disposing.p_id_disposing, principal_id, "test")

      // No branch matches: chain is empty, permission denied
      await expect(
        checkPermission(
          fdm,
          "manure",
          "read",
          "non_existent_manure_resource",
          principal_id,
          "test",
        ),
      ).rejects.toThrowError("Principal does not have permission to perform this action")
    })

    it("should store the audit log when a permission check is performed and allowed", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)
      await checkPermission(fdm, "farm", "read", farm_id, principal_id, "test")

      const auditLogs = await fdm
        .select()
        .from(authZSchema.audit)
        .where(eq(authZSchema.audit.principal_id, principal_id))
        .orderBy(desc(authZSchema.audit.audit_timestamp))
      expect(auditLogs.length).toBeGreaterThanOrEqual(1)
      expect(auditLogs[0].target_resource).toBe("farm")
      expect(auditLogs[0].target_resource_id).toBe(farm_id)
      expect(auditLogs[0].action).toBe("read")
      expect(auditLogs[0].allowed).toBe(true)
    })

    it("should store the audit log when a permission check is performed and not allowed", async () => {
      const principal_id_new = createId()

      await expect(
        checkPermission(fdm, "farm", "read", farm_id, principal_id_new, "test"),
      ).rejects.toThrowError("Principal does not have permission to perform this action")

      const auditLogs = await fdm
        .select()
        .from(authZSchema.audit)
        .where(eq(authZSchema.audit.principal_id, principal_id_new))
        .orderBy(desc(authZSchema.audit.audit_timestamp))
      expect(auditLogs.length).toBeGreaterThanOrEqual(1)
      expect(auditLogs[0].target_resource).toBe("farm")
      expect(auditLogs[0].target_resource_id).toBe(farm_id)
      expect(auditLogs[0].action).toBe("read")
      expect(auditLogs[0].allowed).toBe(false)
    })

    it.each(["app", "api", "mcp"] as const)(
      "should store the audit channel and credential when the channel is %s",
      async (channel) => {
        const principal_id_new = createId()
        const credential_id = createId()

        await withAuditContext({ channel, credential_id }, () =>
          expect(
            checkPermission(fdm, "farm", "read", farm_id, principal_id_new, "test"),
          ).rejects.toThrowError("Principal does not have permission to perform this action"),
        )

        const auditLogs = await fdm
          .select()
          .from(authZSchema.audit)
          .where(eq(authZSchema.audit.principal_id, principal_id_new))
        expect(auditLogs).toHaveLength(1)
        expect(auditLogs[0].audit_channel).toBe(channel)
        expect(auditLogs[0].credential_id).toBe(credential_id)
      },
    )

    it("should store channel app without a credential outside an audit context", async () => {
      const principal_id_new = createId()

      await expect(
        checkPermission(fdm, "farm", "read", farm_id, principal_id_new, "test"),
      ).rejects.toThrowError("Principal does not have permission to perform this action")

      const auditLogs = await fdm
        .select()
        .from(authZSchema.audit)
        .where(eq(authZSchema.audit.principal_id, principal_id_new))
      expect(auditLogs).toHaveLength(1)
      expect(auditLogs[0].audit_channel).toBe("app")
      expect(auditLogs[0].credential_id).toBeNull()
    })

    it("should not store the audit log if non-strict", async () => {
      const principal_id_new = createId()

      await expect(
        checkPermission(fdm, "farm", "read", farm_id, principal_id_new, "test", false),
      ).resolves.toBe(false)

      const auditLogs = await fdm
        .select()
        .from(authZSchema.audit)
        .where(eq(authZSchema.audit.principal_id, principal_id_new))
        .orderBy(desc(authZSchema.audit.audit_timestamp))
      expect(auditLogs).toHaveLength(0)
    })
  })

  describe("checkPermission with several resources", () => {
    const auditRows = (origin: string) =>
      fdm
        .select()
        .from(authZSchema.audit)
        .where(eq(authZSchema.audit.audit_origin, origin))
        .orderBy(authZSchema.audit.target_resource_id)

    it("should allow access when the principal may read every farm, directly or through an organization", async () => {
      const own_farm = createId()
      const org_farm = createId()
      await grantRole(fdm, "farm", "owner", own_farm, organization_member_id)
      await grantRole(fdm, "farm", "advisor", org_farm, organization_id)
      const origin = `test-${createId()}`

      expect(
        await checkPermission(
          fdm,
          "farm",
          "read",
          [own_farm, org_farm, own_farm],
          organization_member_id,
          origin,
        ),
      ).toBe(true)

      // One audit entry per farm, as checkPermission records for each farm
      const audits = await auditRows(origin)
      expect(audits.map((a) => a.target_resource_id).sort()).toEqual([own_farm, org_farm].sort())
      for (const audit of audits) {
        expect(audit.allowed).toBe(true)
        expect(audit.target_resource).toBe("farm")
        expect(audit.granting_resource).toBe("farm")
        expect(audit.granting_resource_id).toBe(audit.target_resource_id)
        expect(audit.principal_id).toBe(organization_member_id)
      }
    })

    it("should deny access when the principal may not read one of the farms", async () => {
      const readable = createId()
      const other = createId()
      await grantRole(fdm, "farm", "owner", readable, principal_id)
      const origin = `test-${createId()}`

      await expect(
        checkPermission(fdm, "farm", "read", [readable, other], principal_id, origin),
      ).rejects.toThrow("Principal does not have permission to perform this action")

      const audits = await auditRows(origin)
      expect(Object.fromEntries(audits.map((a) => [a.target_resource_id, a.allowed]))).toEqual({
        [readable]: true,
        [other]: false,
      })
    })

    it("should return false without an audit entry when not strict", async () => {
      const readable = createId()
      await grantRole(fdm, "farm", "owner", readable, principal_id)
      const origin = `test-${createId()}`

      expect(
        await checkPermission(
          fdm,
          "farm",
          "read",
          [readable, createId()],
          principal_id,
          origin,
          false,
        ),
      ).toBe(false)
      expect(await auditRows(origin)).toHaveLength(0)
    })

    it("should apply the roles of the action", async () => {
      const farm = createId()
      await grantRole(fdm, "farm", "researcher", farm, organization_id)

      await checkPermission(fdm, "farm", "read", [farm], organization_member_id, "test")
      await expect(
        checkPermission(fdm, "farm", "write", [farm], organization_member_id, "test"),
      ).rejects.toThrow("Principal does not have permission to perform this action")
      // An organization that has no role on the farm grants nothing
      await expect(
        checkPermission(fdm, "farm", "read", [farm_id], organization_member_id, "test"),
      ).rejects.toThrow("Principal does not have permission to perform this action")
    })

    it("should ignore revoked roles", async () => {
      const farm = createId()
      await grantRole(fdm, "farm", "owner", farm, principal_id)
      await revokePrincipal(fdm, "farm", farm, principal_id)

      await expect(
        checkPermission(fdm, "farm", "read", [farm], principal_id, "test"),
      ).rejects.toThrow("Principal does not have permission to perform this action")
    })

    it("should grant fields through the farm of each field", async () => {
      const square = (x: number): Polygon => ({
        type: "Polygon",
        coordinates: [
          [
            [x, 52],
            [x + 0.002, 52],
            [x + 0.002, 52.002],
            [x, 52.002],
            [x, 52],
          ],
        ],
      })
      const shared_farm = await addFarm(fdm, principal_id, "Shared", createId(), "Street", "1234AB")
      const other_farm = await addFarm(fdm, principal_id, "Other", createId(), "Street", "1234AB")
      const addTestField = (b_id_farm: string, x: number) =>
        addField(
          fdm,
          principal_id,
          b_id_farm,
          "Field",
          createId(),
          square(x),
          new Date("2024-01-01"),
          "nl_01",
        )
      const field_a = await addTestField(shared_farm, 5.1)
      const field_b = await addTestField(shared_farm, 5.11)
      const field_c = await addTestField(other_farm, 5.12)
      await grantRole(fdm, "farm", "advisor", shared_farm, organization_member_id)
      const origin = `test-${createId()}`

      expect(
        await checkPermission(
          fdm,
          "field",
          "read",
          [field_a, field_b],
          organization_member_id,
          origin,
        ),
      ).toBe(true)
      for (const audit of await auditRows(origin)) {
        expect(audit.granting_resource).toBe("farm")
        expect(audit.granting_resource_id).toBe(shared_farm)
        expect(audit.principal_id).toBe(organization_member_id)
      }

      await expect(
        checkPermission(fdm, "field", "read", [field_a, field_c], organization_member_id, "test"),
      ).rejects.toThrow("Principal does not have permission to perform this action")
    })

    it("should record an audit entry for each of many resources", async () => {
      const origin = `test-${createId()}`
      const farms = Array.from({ length: 2500 }, () => createId())

      await expect(
        checkPermission(fdm, "farm", "read", farms, principal_id, origin),
      ).rejects.toThrow("Principal does not have permission to perform this action")
      expect(await auditRows(origin)).toHaveLength(2500)
    })

    it("should check nothing for an empty list", async () => {
      const origin = `test-${createId()}`
      expect(await checkPermission(fdm, "farm", "read", [], principal_id, origin)).toBe(true)
      expect(await auditRows(origin)).toHaveLength(0)
    })
  })

  describe("grantRole", () => {
    it("should grant a role to a principal for a resource", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)

      const roles = await fdm
        .select()
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, "farm"),
            eq(authZSchema.role.resource_id, farm_id),
            eq(authZSchema.role.principal_id, principal_id),
            eq(authZSchema.role.role, "owner"),
            isNull(authZSchema.role.deleted),
          ),
        )
      expect(roles.length).toBe(1)
    })

    it("should throw an error for invalid resource", async () => {
      await expect(
        grantRole(fdm, "unknown_resource" as any, "owner", farm_id, principal_id),
      ).rejects.toThrowError()
    })

    it("should throw an error for invalid role", async () => {
      await expect(
        grantRole(fdm, "farm", "unknown_role" as any, farm_id, principal_id),
      ).rejects.toThrowError()
    })

    it("should throw an error for invalid principal_id", async () => {
      await expect(grantRole(fdm, "farm", "owner", farm_id, null as any)).rejects.toThrowError()
    })

    it("should only grant the recipient role on a report", async () => {
      for (const resource of ["farm", "field", "farm_group"] as const) {
        const error = await grantRole(fdm, resource, "recipient", farm_id, principal_id).catch(
          (e: Error) => e,
        )
        expect((error?.cause as Error | undefined)?.message).toBe(
          "The recipient role can only be granted on a report",
        )
      }
    })

    it("should throw an error if the principal already has a non-deleted role", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)

      await expect(grantRole(fdm, "farm", "advisor", farm_id, principal_id)).rejects.toThrowError(
        "Exception for grantRole",
      )
    })
  })

  describe("revokePrincipal", () => {
    it("should revoke a role from a principal for a resource", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)
      await revokePrincipal(fdm, "farm", farm_id, principal_id)

      const roles = await fdm
        .select()
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, "farm"),
            eq(authZSchema.role.resource_id, farm_id),
            eq(authZSchema.role.principal_id, principal_id),
            eq(authZSchema.role.role, "owner"),
            isNotNull(authZSchema.role.deleted),
          ),
        )
      expect(roles.length).toBe(1)
    })

    it("should not throw an error when revoking a non-existing role", async () => {
      await revokePrincipal(fdm, "farm", farm_id, principal_id)
      const roles = await fdm
        .select()
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, "farm"),
            eq(authZSchema.role.resource_id, farm_id),
            eq(authZSchema.role.principal_id, principal_id),
            eq(authZSchema.role.role, "owner"),
            isNotNull(authZSchema.role.deleted),
          ),
        )
      expect(roles.length).toBe(0)
    })

    it("should throw an error for invalid resource", async () => {
      await expect(
        revokePrincipal(fdm, "unknown_resource" as any, farm_id, principal_id),
      ).rejects.toThrowError()
    })
  })

  describe("updateRole", () => {
    it("should update the role of a principal for a resource", async () => {
      // Grant initial role
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)

      // Update the role
      await updateRole(fdm, "farm", "advisor", farm_id, principal_id)

      // Verify the new role
      const newRole = await fdm
        .select()
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, "farm"),
            eq(authZSchema.role.resource_id, farm_id),
            eq(authZSchema.role.principal_id, principal_id),
            eq(authZSchema.role.role, "advisor"),
            isNull(authZSchema.role.deleted),
          ),
        )
      expect(newRole.length).toBe(1)

      // Verify the old role is revoked
      const oldRole = await fdm
        .select()
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, "farm"),
            eq(authZSchema.role.resource_id, farm_id),
            eq(authZSchema.role.principal_id, principal_id),
            eq(authZSchema.role.role, "owner"),
          ),
        )
      expect(oldRole.length).toBe(1)
      expect(oldRole[0].deleted).not.toBeNull()
    })

    it("should throw an error for invalid resource", async () => {
      await expect(
        updateRole(fdm, "unknown_resource" as any, "advisor", farm_id, principal_id),
      ).rejects.toThrowError("Exception for updateRole")
    })

    it("should throw an error for invalid role", async () => {
      await expect(
        updateRole(fdm, "farm", "unknown_role" as any, farm_id, principal_id),
      ).rejects.toThrowError("Exception for updateRole")
    })

    it("should throw an error if the database transaction fails", async () => {
      // Mock the transaction function to throw an error
      const mockTx = async (_txCallback: unknown) => {
        throw new Error("Database transaction failed")
      }
      const fdmMock = {
        ...fdm,
        transaction: mockTx,
      } as unknown as typeof fdm
      // Act & Assert
      await expect(
        updateRole(fdmMock, "farm", "advisor", farm_id, principal_id),
      ).rejects.toThrowError("Exception for updateRole")
    })

    it("should handle case when no old role to revoke", async () => {
      // Update the role
      await updateRole(fdm, "farm", "advisor", farm_id, principal_id)

      // Verify the new role
      const newRole = await fdm
        .select()
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, "farm"),
            eq(authZSchema.role.resource_id, farm_id),
            eq(authZSchema.role.principal_id, principal_id),
            eq(authZSchema.role.role, "advisor"),
            isNull(authZSchema.role.deleted),
          ),
        )
      expect(newRole.length).toBe(1)

      // Verify no old role is revoked
      const oldRole = await fdm
        .select()
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, "farm"),
            eq(authZSchema.role.resource_id, farm_id),
            eq(authZSchema.role.principal_id, principal_id),
            eq(authZSchema.role.role, "owner"),
          ),
        )
      expect(oldRole.length).toBe(0)
    })
    it("should handle updating the role to a non existing role", async () => {
      // Grant initial role
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)

      // Update the role
      await updateRole(fdm, "farm", "researcher", farm_id, principal_id)

      // Verify the new role
      const newRole = await fdm
        .select()
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, "farm"),
            eq(authZSchema.role.resource_id, farm_id),
            eq(authZSchema.role.principal_id, principal_id),
            eq(authZSchema.role.role, "researcher"),
            isNull(authZSchema.role.deleted),
          ),
        )
      expect(newRole.length).toBe(1)

      // Verify the old role is revoked
      const oldRole = await fdm
        .select()
        .from(authZSchema.role)
        .where(
          and(
            eq(authZSchema.role.resource, "farm"),
            eq(authZSchema.role.resource_id, farm_id),
            eq(authZSchema.role.principal_id, principal_id),
            eq(authZSchema.role.role, "owner"),
          ),
        )
      expect(oldRole.length).toBe(1)
      expect(oldRole[0].deleted).not.toBeNull()
    })
  })

  describe("listResources", () => {
    it("should list resources a principal has access to", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)

      const accessibleResources = await listResources(fdm, "farm", "read", principal_id)
      expect(accessibleResources).toContain(farm_id)
    })

    it("should handle multiple roles", async () => {
      const principal_id_new = createId()
      const farm_id2 = createId()
      await grantRole(fdm, "farm", "owner", farm_id, principal_id_new)
      await grantRole(fdm, "farm", "advisor", farm_id2, principal_id_new)

      const accessibleResources = await listResources(fdm, "farm", "read", principal_id_new)
      expect(accessibleResources.length).toBe(2)
      expect(accessibleResources).toContain(farm_id)
      expect(accessibleResources).toContain(farm_id2)
    })

    it("should list resources that the user's organization has access to", async () => {
      const farm_id2 = createId()
      await grantRole(fdm, "farm", "owner", farm_id, organization_id)
      await grantRole(fdm, "farm", "advisor", farm_id2, organization_id)

      const accessibleResources = await listResources(fdm, "farm", "read", organization_member_id)
      expect(accessibleResources.length).toBe(2)
      expect(accessibleResources).toContain(farm_id)
      expect(accessibleResources).toContain(farm_id2)
    })

    it("should not list duplicates", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, organization_member_id)
      await grantRole(fdm, "farm", "advisor", farm_id, organization_id)

      const accessibleResources = await listResources(fdm, "farm", "read", organization_member_id)
      expect(accessibleResources).toEqual([farm_id])
    })

    it("should handle empty list", async () => {
      const principal_id_new = createId()
      const accessibleResources = await listResources(fdm, "farm", "read", principal_id_new)
      expect(accessibleResources.length).toBe(0)
    })
    it("should handle invalid resource", async () => {
      await expect(
        listResources(fdm, "unknown_resource" as any, "read", principal_id),
      ).rejects.toThrowError()
    })
    it("should handle invalid action", async () => {
      await expect(
        listResources(fdm, "farm", "unknown_action" as any, principal_id),
      ).rejects.toThrowError()
    })
  })

  describe("getRolesOfPrincipalForResource", () => {
    it("should get direct roles", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)

      const roles = await getRolesOfPrincipalForResource(fdm, "farm", farm_id, principal_id)
      expect(roles).toEqual([
        {
          principal_id: principal_id,
          role: "owner",
          principal_type: "user",
        },
      ])
    })

    // it("should get inherited roles", async () => {
    //     const field_id = await addField(
    //         fdm,
    //         principal_id,
    //         farm_id,
    //         "Test Field",
    //         "test source",
    //         {
    //             type: "Polygon",
    //             coordinates: [
    //                 [
    //                     [30, 10],
    //                     [40, 40],
    //                     [20, 40],
    //                     [10, 20],
    //                     [30, 10],
    //                 ],
    //             ],
    //         },
    //         new Date("2023-01-01"),
    //         "owner",
    //         new Date("2024-01-01"),
    //     )
    //     await grantRole(fdm, "farm", "owner", farm_id, principal_id)
    //     await grantRole(fdm, "field", "advisor", field_id, principal_id)

    //     const roles = await getRolesOfPrincipalForResource(
    //         fdm,
    //         "field",
    //         field_id,
    //         principal_id,
    //     )
    //     expect(roles).toEqual(["advisor", "owner"])
    // })

    // it("should get direct roles without inherited roles", async () => {
    //     const field_id = await addField(
    //         fdm,
    //         principal_id,
    //         farm_id,
    //         "Test Field",
    //         "test source",
    //         {
    //             type: "Polygon",
    //             coordinates: [
    //                 [
    //                     [30, 10],
    //                     [40, 40],
    //                     [20, 40],
    //                     [10, 20],
    //                     [30, 10],
    //                 ],
    //             ],
    //         },
    //         new Date("2023-01-01"),
    //         "owner",
    //         new Date("2024-01-01"),
    //     )

    //     await grantRole(fdm, "farm", "advisor", farm_id, principal_id)
    //     await grantRole(fdm, "field", "advisor", field_id, principal_id)

    //     const roles = await getRolesOfPrincipalForResource(
    //         fdm,
    //         "field",
    //         field_id,
    //         principal_id,
    //     )
    //     expect(roles).toEqual(["advisor"])
    // })

    it("should return an empty array if the principal has no roles for the resource", async () => {
      const other_principal_id = createId()

      const roles = await getRolesOfPrincipalForResource(fdm, "farm", farm_id, other_principal_id)
      expect(roles).toEqual([])
    })

    it("should get roles derived from an organization", async () => {
      await grantRole(fdm, "farm", "researcher", farm_id, organization_id)

      const roles = await getRolesOfPrincipalForResource(
        fdm,
        "farm",
        farm_id,
        organization_member_id,
      )
      expect(roles).toEqual([
        {
          principal_id: organization_id,
          principal_type: "organization",
          role: "researcher",
        },
      ])
    })

    it("should get all roles", async () => {
      await grantRole(fdm, "farm", "researcher", farm_id, organization_member_id)
      await grantRole(fdm, "farm", "owner", farm_id, organization_id)

      const roles = await getRolesOfPrincipalForResource(
        fdm,
        "farm",
        farm_id,
        organization_member_id,
      )
      expect(roles.length).toBe(2)
      expect(roles).toContainEqual({
        principal_id: organization_id,
        principal_type: "organization",
        role: "owner",
      })
      expect(roles).toContainEqual({
        principal_id: organization_member_id,
        principal_type: "user",
        role: "researcher",
      })
    })

    it("should get organization's roles as organization roles", async () => {
      await grantRole(fdm, "farm", "researcher", farm_id, organization_id)

      const roles = await getRolesOfPrincipalForResource(fdm, "farm", farm_id, organization_id)
      expect(roles).toEqual([
        {
          principal_id: organization_id,
          principal_type: "organization",
          role: "researcher",
        },
      ])
    })

    it("should get role principal type properly for organization with no members", async () => {
      // Create an organization without any members
      const orgId = createId()
      await fdm.insert(authNSchema.organization).values({
        id: orgId,
        name: "Test Organization No Members",
        slug: `test-org-no-member-${createId(8).toLowerCase()}`,
        createdAt: new Date(),
      })

      // Grant the organization a role on the farm
      await grantRole(fdm, "farm", "advisor", farm_id, orgId)

      // Get roles for the organization
      const roles = await getRolesOfPrincipalForResource(fdm, "farm", farm_id, orgId)

      // Should return one role with principal_type "organization"
      expect(roles).toHaveLength(1)
      expect(roles[0]).toEqual({
        principal_id: orgId,
        role: "advisor",
        principal_type: "organization",
      })
    })

    it("should throw error with invalid resource", async () => {
      await expect(
        getRolesOfPrincipalForResource(fdm, "unknown_resource" as any, farm_id, principal_id),
      ).rejects.toThrowError("Exception for getRolesOfPrincipalForResource")
    })

    it("should throw an error if the database transaction fails", async () => {
      // Mock the transaction function to throw an error
      const mockTx = async (_txCallback: unknown) => {
        throw new Error("Database transaction failed")
      }
      const fdmMock = {
        ...fdm,
        transaction: mockTx,
      } as unknown as typeof fdm
      // Act & Assert
      await expect(
        getRolesOfPrincipalForResource(fdmMock, "farm", farm_id, principal_id),
      ).rejects.toThrowError("Exception for getRolesOfPrincipalForResource")
    })
  })

  describe("getRolesOfPrincipalForResources", () => {
    it("should get the roles per resource, including organization roles", async () => {
      const other_farm_id = createId()
      const farm_without_roles_id = createId()
      await grantRole(fdm, "farm", "owner", farm_id, organization_member_id)
      await grantRole(fdm, "farm", "advisor", other_farm_id, organization_id)

      const rolesByFarm = await getRolesOfPrincipalForResources(
        fdm,
        "farm",
        [farm_id, other_farm_id, farm_without_roles_id],
        organization_member_id,
      )

      expect(rolesByFarm.get(farm_id)).toEqual([
        { principal_id: organization_member_id, principal_type: "user", role: "owner" },
      ])
      expect(rolesByFarm.get(other_farm_id)).toEqual([
        { principal_id: organization_id, principal_type: "organization", role: "advisor" },
      ])
      expect(rolesByFarm.has(farm_without_roles_id)).toBe(false)
    })

    it("should return the same roles as getRolesOfPrincipalForResource", async () => {
      await grantRole(fdm, "farm", "researcher", farm_id, organization_member_id)
      await grantRole(fdm, "farm", "owner", farm_id, organization_id)

      const single = await getRolesOfPrincipalForResource(
        fdm,
        "farm",
        farm_id,
        organization_member_id,
      )
      const batched = await getRolesOfPrincipalForResources(
        fdm,
        "farm",
        [farm_id],
        organization_member_id,
      )
      expect(batched.get(farm_id)).toHaveLength(single.length)
      for (const role of single) {
        expect(batched.get(farm_id)).toContainEqual(role)
      }
    })

    it("should return an empty map for an empty list of resources", async () => {
      const rolesByFarm = await getRolesOfPrincipalForResources(fdm, "farm", [], principal_id)
      expect(rolesByFarm.size).toBe(0)
    })

    it("should throw error with invalid resource", async () => {
      await expect(
        getRolesOfPrincipalForResources(fdm, "unknown_resource" as any, [farm_id], principal_id),
      ).rejects.toThrowError("Exception for getRolesOfPrincipalForResources")
    })
  })

  describe("listPrincipalsForResource", () => {
    let principal_id2: string

    beforeEach(async () => {
      principal_id2 = createId()
    })

    it("should list principals associated with a resource", async () => {
      // Grant roles to two principals
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)
      await grantRole(fdm, "farm", "advisor", farm_id, principal_id2)

      const principals = await listPrincipalsForResource(fdm, "farm", farm_id)

      expect(principals.length).toBe(2)
      expect(principals).toContainEqual({
        principal_id: principal_id,
        role: "owner",
      })
      expect(principals).toContainEqual({
        principal_id: principal_id2,
        role: "advisor",
      })
    })

    it("should return an empty array if no principals are associated with the resource", async () => {
      const principals = await listPrincipalsForResource(fdm, "farm", farm_id)
      expect(principals).toEqual([])
    })

    it("should throw an error for an invalid resource type", async () => {
      await expect(
        listPrincipalsForResource(fdm, "invalid_resource" as any, farm_id),
      ).rejects.toThrowError("Exception for listPrincipalsForResource")
    })

    it("should handle revoked principals correctly", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)
      await revokePrincipal(fdm, "farm", farm_id, principal_id)

      const principals = await listPrincipalsForResource(fdm, "farm", farm_id)
      expect(principals).toEqual([])
    })

    it("should not list revoked roles", async () => {
      // Grant and then revoke the role
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)
      await revokePrincipal(fdm, "farm", farm_id, principal_id)

      // Now check if the role is present in the list
      const result = await listPrincipalsForResource(fdm, "farm", farm_id)
      expect(result.length).toBe(0)
    })

    it("should throw an error if the database transaction fails", async () => {
      // Mock the transaction function to throw an error
      const mockTx = async (_txCallback: unknown) => {
        throw new Error("Database transaction failed")
      }
      const fdmMock = {
        ...fdm,
        transaction: mockTx,
      } as unknown as typeof fdm
      // Act & Assert
      await expect(listPrincipalsForResource(fdmMock, "farm", farm_id)).rejects.toThrowError(
        "Exception for listPrincipalsForResource",
      )
    })

    it("should handle different resources", async () => {
      for (const resource of resources) {
        if (resource === "user" || resource === "organization") continue // these resources are not added by the code
        const testResourceId = createId()
        await grantRole(fdm, resource, "owner", testResourceId, principal_id)
        const principals = await listPrincipalsForResource(fdm, resource, testResourceId)

        expect(principals.length).toBe(1)
        expect(principals).toContainEqual({
          principal_id: principal_id,
          role: "owner",
        })
      }
    })

    it("should have the correct properties on the result object", async () => {
      await grantRole(fdm, "farm", "owner", farm_id, principal_id)
      const result = await listPrincipalsForResource(fdm, "farm", farm_id)

      expect(result.length).toBe(1)
      expect(result[0]).toHaveProperty("principal_id")
      expect(result[0]).toHaveProperty("role")
      expect(typeof result[0].principal_id).toBe("string")
      expect(typeof result[0].role).toBe("string")
    })
  })
  describe("Authorization Constants", () => {
    it("should have the correct resources", () => {
      expect(resources).toEqual([
        "user",
        "organization",
        "farm",
        "field",
        "cultivation",
        "fertilizer_application",
        "report",
        "soil_analysis",
        "soil_image",
        "harvesting",
        "farm_group",
        "barn",
        "herd",
        "animal",
        "milk",
        "feed",
        "manure",
      ])
    })

    it("should have the correct roles", () => {
      expect(roles).toEqual(["owner", "advisor", "researcher"])
    })

    it("should have the correct actions", () => {
      expect(actions).toEqual(["read", "write", "list", "share"])
    })
  })
})

describe("API key scopes", () => {
  const DENIED = "Principal does not have permission to perform this action"
  let fdm: FdmServerType
  let fdmAuth: BetterAuth
  let userId: string
  let otherUserId: string
  let orgId: string
  let ownFarmA: string // owned by the user, organization is researcher
  let ownFarmB: string // owned by the user
  let orgFarm: string // owned by another user, organization is advisor
  let sharedFarm: string // owned by another user, shared directly with the user
  let fieldA: string
  let fieldB: string
  let groupOfOrg: string

  async function signUp(): Promise<string> {
    const username = `scope${createId(8).toLowerCase()}`
    const result: any = await fdmAuth.api.signUpEmail({
      headers: undefined,
      body: {
        email: `${username}@example.com`,
        name: "Scope Tester",
        firstname: "Scope",
        surname: "Tester",
        username,
        password: "password",
      } as any,
    })
    return result.user.id
  }

  async function addOrganization(members: string[]): Promise<string> {
    const id = createId()
    await fdm.insert(authNSchema.organization).values({
      id,
      name: "Scope Organization",
      slug: `scope-org-${createId(8).toLowerCase()}`,
      createdAt: new Date(),
    })
    for (const member of members) {
      await fdm.insert(authNSchema.member).values({
        id: createId(),
        organizationId: id,
        userId: member,
        role: "member",
        createdAt: new Date(),
      })
    }
    return id
  }

  function newFarm(owner: string): Promise<string> {
    return addFarm(fdm, owner, "Scope Farm", "000000", "Farm Lane 1", "1234 AB")
  }

  function newField(b_id_farm: string): Promise<string> {
    return addField(
      fdm,
      userId,
      b_id_farm,
      "Scope Field",
      createId(),
      {
        type: "Polygon",
        coordinates: [
          [
            [5, 52],
            [5, 52.001],
            [5.001, 52.001],
            [5.001, 52],
            [5, 52],
          ],
        ],
      },
      new Date("2025-01-01"),
      "nl_01",
    )
  }

  /**
   * Runs `fn` as one request made with an API key that has the given stored permissions, the way
   * fdm-api does: the scope is resolved at the start of the request.
   */
  async function asKey<T>(
    permissions: Record<string, string[]> | null,
    fn: () => Promise<T>,
    credential_id = createId(),
  ): Promise<T> {
    const scope = await resolveApiKeyScope(fdm, userId, parseApiKeyScope({ permissions }))
    return withAuditContext({ channel: "api", credential_id, scope }, fn)
  }

  beforeAll(async () => {
    fdm = createFdmServer(
      inject("host"),
      inject("port"),
      inject("user"),
      inject("password"),
      inject("database"),
      10,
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

    userId = await signUp()
    otherUserId = await signUp()
    orgId = await addOrganization([userId])

    ownFarmA = await newFarm(userId)
    ownFarmB = await newFarm(userId)
    orgFarm = await newFarm(otherUserId)
    sharedFarm = await newFarm(otherUserId)
    await grantRole(fdm, "farm", "researcher", ownFarmA, orgId)
    await grantRole(fdm, "farm", "advisor", orgFarm, orgId)
    await grantRole(fdm, "farm", "advisor", sharedFarm, userId)

    fieldA = await newField(ownFarmA)
    fieldB = await newField(ownFarmB)
    groupOfOrg = await createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`)
    await addFarmToGroup(fdm, userId, groupOfOrg, orgFarm)
  })

  describe("keys without a stored scope", () => {
    it("should keep full access", async () => {
      await asKey(null, async () => {
        await expect(checkPermission(fdm, "farm", "write", ownFarmA, userId, "test")).resolves.toBe(
          true,
        )
        await expect(checkPermission(fdm, "farm", "share", ownFarmA, userId, "test")).resolves.toBe(
          true,
        )
        const farms = await getFarms(fdm, userId)
        expect(farms.map((f) => f.b_id_farm)).toEqual(
          expect.arrayContaining([ownFarmA, ownFarmB, orgFarm, sharedFarm]),
        )
      })
    })
  })

  describe("read-only keys", () => {
    it("should allow reading and deny writing and sharing", async () => {
      await asKey({ actions: ["read"] }, async () => {
        await expect(checkPermission(fdm, "field", "read", fieldA, userId, "test")).resolves.toBe(
          true,
        )
        await expect(checkPermission(fdm, "farm", "list", ownFarmA, userId, "test")).resolves.toBe(
          true,
        )
        await expect(
          checkPermission(fdm, "field", "write", fieldA, userId, "test"),
        ).rejects.toThrowError(DENIED)
        await expect(
          checkPermission(fdm, "farm", "share", ownFarmA, userId, "test"),
        ).rejects.toThrowError(DENIED)
        await expect(newFarm(userId)).rejects.toThrowError(DENIED)
        await expect(acceptInvitation(fdm, createId(), userId)).rejects.toThrowError(DENIED)
        await expect(
          createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`),
        ).rejects.toThrowError(DENIED)
        // Reading an organization is fine for a key that reaches all farms
        await expect(listFarmGroups(fdm, userId, orgId)).resolves.toBeDefined()
      })
    })

    it("should record in the audit log whether the scope or the role denied it", async () => {
      const credential_id = createId()
      await asKey(
        { actions: ["read"] },
        async () => {
          // The user owns this farm, so only the scope denies the write
          await expect(
            checkPermission(fdm, "farm", "write", ownFarmB, userId, "scopeAuditTest"),
          ).rejects.toThrowError(DENIED)
          // The user has no role on an unknown farm
          await expect(
            checkPermission(fdm, "farm", "write", createId(), userId, "scopeAuditTest"),
          ).rejects.toThrowError(DENIED)
        },
        credential_id,
      )
      const rows = await fdm
        .select()
        .from(authZSchema.audit)
        .where(eq(authZSchema.audit.credential_id, credential_id))
      expect(rows.map((row) => [row.target_resource_id, row.allowed, row.denied_by])).toEqual(
        expect.arrayContaining([
          [ownFarmB, false, "scope"],
          [expect.any(String), false, null],
        ]),
      )
      expect(rows).toHaveLength(2)
    })
  })

  describe("audit of scope denials", () => {
    /** Runs `fn` as a request with a key, the way fdm-api does, and returns its audit entries. */
    async function auditOf(
      permissions: Record<string, string[]>,
      fn: () => Promise<unknown>,
    ): Promise<{ origin: string; allowed: boolean; denied_by: string | null }[]> {
      const credential_id = createId()
      await asKey(permissions, () => withScopeDenialAudit(fdm, fn), credential_id)
      const rows = await fdm
        .select()
        .from(authZSchema.audit)
        .where(eq(authZSchema.audit.credential_id, credential_id))
      return rows.map((row) => ({
        origin: row.audit_origin,
        allowed: row.allowed,
        denied_by: row.denied_by,
      }))
    }

    it("should keep a denial by the scope that rolled back a transaction", async () => {
      const group = await createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`)
      const rows = await auditOf({ actions: ["read", "write"], farm_group: [group] }, async () => {
        // Refused inside the transaction of createFarmGroup
        await expect(
          createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`),
        ).rejects.toThrowError(DENIED)
        // Refused by checkPermission inside the transaction of addFarmToGroup
        await expect(addFarmToGroup(fdm, userId, group, ownFarmA)).rejects.toThrowError(DENIED)
      })
      expect(rows).toEqual(
        expect.arrayContaining([
          { origin: "assertOrganizationMember", allowed: false, denied_by: "scope" },
          { origin: "addFarmToGroup", allowed: false, denied_by: "scope" },
        ]),
      )
      expect(rows.filter((row) => !row.allowed)).toHaveLength(2)
    })

    it("should record the refusal to create a farm and to use invitations", async () => {
      const rows = await auditOf({ actions: ["read", "write"], farm: [ownFarmA] }, async () => {
        await expect(newFarm(userId)).rejects.toThrowError(DENIED)
        await expect(acceptInvitation(fdm, createId(), userId)).rejects.toThrowError(DENIED)
      })
      expect(rows).toEqual(
        expect.arrayContaining([
          { origin: "addFarm", allowed: false, denied_by: "scope" },
          { origin: "acceptInvitation", allowed: false, denied_by: "scope" },
        ]),
      )
      expect(rows).toHaveLength(2)
    })

    it("should report a failed write of the denials instead of failing the request", async () => {
      const failure = new Error("audit table unavailable")
      const failingFdm = {
        insert: () => ({ values: () => Promise.reject(failure) }),
      } as unknown as FdmServerType
      const reported: unknown[] = []
      const record = () =>
        recordScopeDenial(failingFdm, {
          origin: "test",
          principal_id: userId,
          target_resource: "farm",
          target_resource_id: ownFarmB,
          action: "read",
        })

      // A request that succeeded keeps its result
      await expect(
        withScopeDenialAudit(
          failingFdm,
          async () => {
            await record()
            return "done"
          },
          (err) => reported.push(err),
        ),
      ).resolves.toBe("done")
      // A request that failed keeps its own error
      await expect(
        withScopeDenialAudit(
          failingFdm,
          async () => {
            await record()
            throw new Error(DENIED)
          },
          (err) => reported.push(err),
        ),
      ).rejects.toThrowError(DENIED)
      expect(reported).toEqual([failure, failure])

      // Outside withScopeDenialAudit a failed write fails the refusal, which stays a refusal
      await expect(record()).rejects.toThrowError(failure)
    })

    it("should not count a principal who is not a member as a denial by the scope", async () => {
      const otherOrg = await addOrganization([otherUserId])
      const rows = await auditOf({ actions: ["read"], organization: [orgId] }, async () => {
        await expect(getFarmIdsOfOrganization(fdm, userId, otherOrg)).rejects.toThrowError(DENIED)
      })
      expect(rows.filter((row) => row.denied_by === "scope")).toEqual([])
    })
  })

  describe("farm-restricted keys", () => {
    it("should reach the listed farms and their nested resources only", async () => {
      await asKey({ actions: ["read", "write"], farm: [ownFarmA] }, async () => {
        await expect(checkPermission(fdm, "farm", "write", ownFarmA, userId, "test")).resolves.toBe(
          true,
        )
        await expect(checkPermission(fdm, "field", "write", fieldA, userId, "test")).resolves.toBe(
          true,
        )
        await expect(
          checkPermission(fdm, "farm", "read", ownFarmB, userId, "test"),
        ).rejects.toThrowError(DENIED)
        await expect(
          checkPermission(fdm, "field", "read", fieldB, userId, "test"),
        ).rejects.toThrowError(DENIED)
        await expect(
          checkPermission(fdm, "farm", "read", createId(), userId, "test"),
        ).rejects.toThrowError(DENIED)

        const farms = await getFarms(fdm, userId)
        expect(farms.map((f) => f.b_id_farm)).toEqual([ownFarmA])
      })
    })

    it("should not create farms or reach organizations and invitations", async () => {
      await asKey({ actions: ["read", "write"], farm: [ownFarmA] }, async () => {
        await expect(newFarm(userId)).rejects.toThrowError(DENIED)
        await expect(
          checkPermission(fdm, "farm_group", "read", groupOfOrg, userId, "test"),
        ).rejects.toThrowError(DENIED)
        await expect(
          createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`),
        ).rejects.toThrowError(DENIED)
        await expect(getFarmIdsOfOrganization(fdm, userId, orgId)).rejects.toThrowError(DENIED)
        await expect(acceptInvitation(fdm, createId(), userId)).rejects.toThrowError(DENIED)
        // Lists return only what is in scope instead of failing
        expect(await listFarmGroups(fdm, userId, orgId)).toEqual([])
        expect(await getFarmGroups(fdm, userId)).toEqual([])
        expect(await getOrganizations(fdm, userId)).toEqual([])
      })
    })

    it("should grant nothing for a farm that no longer exists", async () => {
      await asKey({ actions: ["read"], farm: [createId()] }, async () => {
        expect(await getFarms(fdm, userId)).toEqual([])
        await expect(
          checkPermission(fdm, "farm", "read", ownFarmA, userId, "test"),
        ).rejects.toThrowError(DENIED)
      })
    })

    it("should lose access when the user loses the role on a listed farm", async () => {
      const farm = await newFarm(otherUserId)
      await grantRole(fdm, "farm", "advisor", farm, userId)
      const permissions = { actions: ["read"], farm: [farm] }
      await asKey(permissions, () =>
        expect(checkPermission(fdm, "farm", "read", farm, userId, "test")).resolves.toBe(true),
      )

      await revokePrincipal(fdm, "farm", farm, userId)
      await asKey(permissions, async () => {
        await expect(
          checkPermission(fdm, "farm", "read", farm, userId, "test"),
        ).rejects.toThrowError(DENIED)
        expect(await getFarms(fdm, userId)).toEqual([])
      })
    })
  })

  describe("farm-group-restricted keys", () => {
    it("should reach the farms that are part of the group now", async () => {
      await asKey({ actions: ["read"], farm_group: [groupOfOrg] }, async () => {
        await expect(checkPermission(fdm, "farm", "read", orgFarm, userId, "test")).resolves.toBe(
          true,
        )
        await expect(
          checkPermission(fdm, "farm", "read", ownFarmA, userId, "test"),
        ).rejects.toThrowError(DENIED)
        const farms = await getFarms(fdm, userId)
        expect(farms.map((f) => f.b_id_farm)).toEqual([orgFarm])
      })
    })

    it("should resolve the group in full inside the scope of another key", async () => {
      const outer = await resolveApiKeyScope(
        fdm,
        userId,
        parseApiKeyScope({ permissions: { actions: ["read"], farm: [ownFarmA] } }),
      )
      const scope = await withAuditContext({ channel: "api", scope: outer }, () =>
        resolveApiKeyScope(
          fdm,
          userId,
          parseApiKeyScope({ permissions: { actions: ["read"], farm_group: [groupOfOrg] } }),
        ),
      )
      expect(scope).toEqual({
        write: false,
        farm_ids: [orgFarm],
        farm_group_ids: [groupOfOrg],
        organization_ids: [],
      })
    })

    it("should reach the listed group itself, but not other groups or its organization", async () => {
      const otherGroup = await createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`)
      await asKey({ actions: ["read", "write"], farm_group: [groupOfOrg] }, async () => {
        expect((await getFarmGroup(fdm, userId, groupOfOrg)).b_id_farms).toEqual([orgFarm])
        await expect(getFarmGroup(fdm, userId, otherGroup)).rejects.toThrowError(DENIED)
        await expect(
          createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`),
        ).rejects.toThrowError(DENIED)

        expect((await listFarmGroups(fdm, userId, orgId)).map((g) => g.b_id_group)).toEqual([
          groupOfOrg,
        ])
        expect((await getFarmGroups(fdm, userId)).map((g) => g.b_id_group)).toEqual([groupOfOrg])
        expect(await getOrganizations(fdm, userId)).toEqual([])
        // The farms of the organization, narrowed to the farms of the group, for aggregations
        expect(await getFarmIdsOfOrganization(fdm, userId, orgId)).toEqual([orgFarm])
      })
    })

    it("should not rename or remove the listed group, which needs its organization", async () => {
      const group = await createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`)
      await asKey({ actions: ["read", "write"], farm_group: [group] }, async () => {
        await expect(
          renameFarmGroup(fdm, userId, group, `Group ${createId(6)}`),
        ).rejects.toThrowError(DENIED)
        await expect(removeFarmGroup(fdm, userId, group)).rejects.toThrowError(DENIED)
      })
      await asKey({ actions: ["read", "write"], organization: [orgId] }, async () => {
        await expect(
          renameFarmGroup(fdm, userId, group, `Group ${createId(6)}`),
        ).resolves.toBeUndefined()
        await expect(removeFarmGroup(fdm, userId, group)).resolves.toBeUndefined()
      })
    })

    it("should not make a farm out of scope part of the group by changing a period", async () => {
      // A farm the user owns and the organization holds a role on, once part of the group
      const org = await addOrganization([userId])
      const farm = await newFarm(userId)
      await grantRole(fdm, "farm", "researcher", farm, org)
      const group = await createFarmGroup(fdm, userId, org, `Group ${createId(6)}`)
      const joined = new Date("2020-01-01T00:00:00Z")
      await addFarmToGroup(fdm, userId, group, farm, joined, new Date("2021-01-01T00:00:00Z"))
      const permissions = { actions: ["read", "write"], farm_group: [group] }

      await asKey(permissions, async () => {
        await expect(
          updateFarmGroupMembership(fdm, userId, group, farm, joined, { b_group_leaved: null }),
        ).rejects.toThrowError(DENIED)
        // A change that stays in the past adds no reach
        await expect(
          updateFarmGroupMembership(fdm, userId, group, farm, joined, {
            b_group_leaved: new Date("2020-06-01T00:00:00Z"),
          }),
        ).resolves.toBeUndefined()
      })
      await asKey(permissions, () =>
        expect(checkPermission(fdm, "farm", "read", farm, userId, "test")).rejects.toThrowError(
          DENIED,
        ),
      )

      // A key that already reaches the farm may make it part of the group again
      await asKey({ ...permissions, farm: [farm] }, () =>
        expect(
          updateFarmGroupMembership(fdm, userId, group, farm, joined, { b_group_leaved: null }),
        ).resolves.toBeUndefined(),
      )
    })

    it("should not change the listed group with a read-only key", async () => {
      await asKey({ actions: ["read"], farm_group: [groupOfOrg] }, async () => {
        await expect(
          renameFarmGroup(fdm, userId, groupOfOrg, `Group ${createId(6)}`),
        ).rejects.toThrowError(DENIED)
      })
    })

    it("should include a farm that joins the group later", async () => {
      const group = await createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`)
      const permissions = { actions: ["read"], farm_group: [group] }
      await asKey(permissions, async () => {
        expect(await getFarms(fdm, userId)).toEqual([])
      })

      await addFarmToGroup(fdm, userId, group, ownFarmA)
      await asKey(permissions, async () => {
        await expect(checkPermission(fdm, "field", "read", fieldA, userId, "test")).resolves.toBe(
          true,
        )
      })
    })

    it("should grant nothing for a group the user cannot read", async () => {
      // A group of an organization the user is not a member of, with a farm the user can read
      const otherOrg = await addOrganization([otherUserId])
      await grantRole(fdm, "farm", "advisor", sharedFarm, otherOrg)
      const group = await createFarmGroup(fdm, otherUserId, otherOrg, `Group ${createId(6)}`)
      await addFarmToGroup(fdm, otherUserId, group, sharedFarm)
      await asKey({ actions: ["read"], farm_group: [group, createId()] }, async () => {
        expect(await getFarms(fdm, userId)).toEqual([])
        await expect(
          checkPermission(fdm, "farm", "read", sharedFarm, userId, "test"),
        ).rejects.toThrowError(DENIED)
      })
    })
  })

  describe("adding a farm linked to the organization only by a data request", () => {
    /** A farm of the user, without a role of the organization, that takes part in its request. */
    async function participatingFarm(): Promise<string> {
      const b_id_farm = await newFarm(userId)
      const b_id_request = createId()
      await fdm.insert(schema.dataRequests).values({
        b_id_request,
        b_id_organization: orgId,
        b_request_title: "Test request",
        b_request_purpose: "Testing",
        b_report_type: "fertilizer_plan",
        b_request_years: [2030],
        b_created_by: userId,
      })
      await fdm
        .insert(schema.dataRequestJoining)
        .values({ b_id_request, b_id_farm, b_joined_by: userId })
      return b_id_farm
    }

    it("should be refused to a group-restricted key that does not reach the farm", async () => {
      const b_id_farm = await participatingFarm()
      const group = await createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`)
      await asKey({ actions: ["read", "write"], farm_group: [group] }, async () => {
        await expect(addFarmToGroup(fdm, userId, group, b_id_farm)).rejects.toThrowError(DENIED)
      })
      const memberships = await fdm
        .select()
        .from(schema.farmGroupJoining)
        .where(eq(schema.farmGroupJoining.b_id_farm, b_id_farm))
      expect(memberships).toEqual([])
    })

    it("should be allowed to a key that reaches the organization", async () => {
      const b_id_farm = await participatingFarm()
      const group = await createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`)
      await asKey({ actions: ["read", "write"], organization: [orgId] }, async () => {
        await addFarmToGroup(fdm, userId, group, b_id_farm)
      })
      expect((await getFarmGroup(fdm, userId, group)).b_id_farms).toEqual([b_id_farm])
    })
  })

  describe("organization-restricted keys", () => {
    it("should reach only the farms of the listed organizations", async () => {
      await asKey({ actions: ["read", "write"], organization: [orgId] }, async () => {
        await expect(checkPermission(fdm, "farm", "write", orgFarm, userId, "test")).resolves.toBe(
          true,
        )
        // Shared directly with the user, not through the organization
        await expect(
          checkPermission(fdm, "farm", "read", sharedFarm, userId, "test"),
        ).rejects.toThrowError(DENIED)
        await expect(
          checkPermission(fdm, "farm", "read", ownFarmB, userId, "test"),
        ).rejects.toThrowError(DENIED)

        const farms = await getFarms(fdm, userId)
        expect(farms.map((f) => f.b_id_farm).sort()).toEqual([ownFarmA, orgFarm].sort())
      })
    })

    it("should act with the user's own role on the farms of the organization", async () => {
      await asKey({ actions: ["read", "write"], organization: [orgId] }, async () => {
        // The organization is only researcher, but the user owns this farm
        await expect(checkPermission(fdm, "field", "write", fieldA, userId, "test")).resolves.toBe(
          true,
        )
      })
    })

    it("should include farms shared with the organization later", async () => {
      const permissions = { actions: ["read"], organization: [orgId] }
      const laterFarm = await newFarm(otherUserId)
      await grantRole(fdm, "farm", "advisor", laterFarm, orgId)
      await asKey(permissions, async () => {
        await expect(checkPermission(fdm, "farm", "read", laterFarm, userId, "test")).resolves.toBe(
          true,
        )
        const farms = await getFarms(fdm, userId)
        expect(farms.map((f) => f.b_id_farm)).toContain(laterFarm)
      })
    })

    it("should reach the organization itself and its farm groups", async () => {
      await asKey({ actions: ["read", "write"], organization: [orgId] }, async () => {
        const created = await createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`)
        const groups = (await listFarmGroups(fdm, userId, orgId)).map((g) => g.b_id_group)
        expect(groups).toEqual(expect.arrayContaining([groupOfOrg, created]))
        expect((await getFarmGroups(fdm, userId)).map((g) => g.b_id_group).sort()).toEqual(
          groups.sort(),
        )
        await expect(getFarmGroup(fdm, userId, groupOfOrg)).resolves.toBeDefined()
        // A group created during the request is in scope for the rest of it
        await expect(getFarmGroup(fdm, userId, created)).resolves.toBeDefined()
        expect((await getOrganizations(fdm, userId)).map((o) => o.organization_id)).toEqual([orgId])
        expect(await getFarmIdsOfOrganization(fdm, userId, orgId)).toEqual(
          expect.arrayContaining([ownFarmA, orgFarm]),
        )
      })
    })

    it("should not reach other organizations, create farms or use invitations", async () => {
      const otherOrg = await addOrganization([userId])
      const groupOfOtherOrg = await createFarmGroup(fdm, userId, otherOrg, `Group ${createId(6)}`)
      await asKey({ actions: ["read", "write"], organization: [orgId] }, async () => {
        await expect(getFarmIdsOfOrganization(fdm, userId, otherOrg)).rejects.toThrowError(DENIED)
        await expect(getFarmGroup(fdm, userId, groupOfOtherOrg)).rejects.toThrowError(DENIED)
        expect(await listFarmGroups(fdm, userId, otherOrg)).toEqual([])
        await expect(newFarm(userId)).rejects.toThrowError(DENIED)
        await expect(acceptInvitation(fdm, createId(), userId)).rejects.toThrowError(DENIED)
      })
    })

    it("should not change the organization with a read-only key", async () => {
      await asKey({ actions: ["read"], organization: [orgId] }, async () => {
        await expect(listFarmGroups(fdm, userId, orgId)).resolves.toBeDefined()
        await expect(
          createFarmGroup(fdm, userId, orgId, `Group ${createId(6)}`),
        ).rejects.toThrowError(DENIED)
      })
    })

    it("should lose access when the user leaves the organization", async () => {
      const org = await addOrganization([userId])
      const farm = await newFarm(otherUserId)
      await grantRole(fdm, "farm", "advisor", farm, org)
      const permissions = { actions: ["read"], organization: [org] }
      await asKey(permissions, () =>
        expect(checkPermission(fdm, "farm", "read", farm, userId, "test")).resolves.toBe(true),
      )

      await fdm
        .delete(authNSchema.member)
        .where(
          and(eq(authNSchema.member.organizationId, org), eq(authNSchema.member.userId, userId)),
        )
      await asKey(permissions, async () => {
        await expect(
          checkPermission(fdm, "farm", "read", farm, userId, "test"),
        ).rejects.toThrowError(DENIED)
        expect(await getFarms(fdm, userId)).toEqual([])
      })
    })

    it("should grant nothing for an organization that no longer exists", async () => {
      await asKey({ actions: ["read"], organization: [createId()] }, async () => {
        expect(await getFarms(fdm, userId)).toEqual([])
        await expect(
          checkPermission(fdm, "farm", "read", orgFarm, userId, "test"),
        ).rejects.toThrowError(DENIED)
      })
    })
  })
})
