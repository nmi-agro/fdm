/**
 * Loader and action of the API keys page (`user.settings.api-keys`): the scope of each key in
 * the list, and creating a key or changing its name and scope. The test session has no auth cookie, so the
 * better-auth calls that read the session from the headers are replaced by spies.
 */
import { randomUUID } from "node:crypto"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { auth } from "~/lib/auth.server"
import { fdm } from "~/lib/fdm.server"
import { action, loader } from "~/routes/user.settings.api-keys"
import { seedOrganization } from "../../e2e/seed/organization"
import { actionArgs, loaderArgs, runRoute, type SeededUser, seedUserWithFarm } from "../helpers"
import { signInAs } from "../session"

type Organization = Awaited<ReturnType<typeof auth.api.listOrganizations>>[number]

const path = "/user/settings/api-keys"

let owner: SeededUser
let stranger: SeededUser
/** An organization of the owner, with one farm group. */
let orgId: string
let groupId: string

beforeAll(async () => {
  owner = await seedUserWithFarm("keyowner")
  stranger = await seedUserWithFarm("keystranger")
  const slug = `adviesbureau-${randomUUID().slice(0, 8)}`
  const organization = await seedOrganization(
    fdm as unknown as Parameters<typeof seedOrganization>[0],
    owner.user.id,
    owner.ids.farm,
    owner.ids.year,
    { name: slug, slug },
  )
  orgId = organization.id
  groupId = organization.group
  // Better Auth reads the organizations from the session cookie, which these tests do not have
  vi.spyOn(auth.api, "listOrganizations").mockImplementation((async () => [
    { id: orgId, name: "Adviesbureau", slug, createdAt: new Date() },
  ]) as unknown as typeof auth.api.listOrganizations)
})

/** The stored permissions of a key restricted to the given IDs of one kind. */
function restricted(
  actions: string[],
  ids: { farm?: string[]; farm_group?: string[]; organization?: string[] },
) {
  return { actions, farm: [], farm_group: [], organization: [], ...ids }
}

async function create(form: Record<string, string>) {
  signInAs(owner.user)
  return runRoute(() =>
    action(actionArgs(path, {}, { intent: "create", name: "Test", ...EMPTY_SELECTION, ...form })),
  )
}

/** All selections, as the form always sends them; the action uses the one for `resources`. */
const EMPTY_SELECTION = { farm_ids: "[]", farm_group_ids: "[]", organization_ids: "[]" }

/** The form field that holds the IDs of each kind. */
const ID_FIELDS: Record<string, string> = {
  farms: "farm_ids",
  farm_groups: "farm_group_ids",
  organizations: "organization_ids",
}

async function storedPermissions(rawKey: string) {
  const result = await auth.api.verifyApiKey({ body: { key: rawKey } })
  return result.key?.permissions ?? null
}

describe("action", () => {
  it("creates a read-only key for selected farms", async () => {
    const { data } = await create({
      access: "read",
      resources: "farms",
      farm_ids: JSON.stringify([owner.ids.farm]),
      // The other selection is ignored
      organization_ids: JSON.stringify([orgId]),
    })
    const key = (data as { key: string }).key
    expect(key).toEqual(expect.any(String))
    expect(await storedPermissions(key)).toEqual(restricted(["read"], { farm: [owner.ids.farm] }))
  })

  it("creates a read and write key for an organization of the user", async () => {
    const { data } = await create({
      access: "read_write",
      resources: "organizations",
      organization_ids: JSON.stringify([orgId]),
    })
    expect(await storedPermissions((data as { key: string }).key)).toEqual(
      restricted(["read", "write"], { organization: [orgId] }),
    )
  })

  it("creates a key for a farm group of an organization of the user", async () => {
    const { data } = await create({
      access: "read",
      resources: "farm_groups",
      farm_group_ids: JSON.stringify([groupId]),
    })
    expect(await storedPermissions((data as { key: string }).key)).toEqual(
      restricted(["read"], { farm_group: [groupId] }),
    )
  })

  it.each(["O'Brien", 'Dashboard "test"', "true", "null"])(
    "keeps the name %s as typed",
    async (name) => {
      const { data } = await create({ name, access: "read", resources: "all" })
      const key = (data as { key: string }).key
      expect((await auth.api.verifyApiKey({ body: { key } })).key?.name).toBe(name)
    },
  )

  it("creates a key for all farms without resource restrictions", async () => {
    const { data } = await create({ access: "read", resources: "all" })
    expect(await storedPermissions((data as { key: string }).key)).toEqual({ actions: ["read"] })
  })

  it.each([
    ["a farm of another user", "farms", () => [stranger.ids.farm]],
    ["an organization the user is not a member of", "organizations", () => ["other-org"]],
    ["a farm group outside the user's organizations", "farm_groups", () => ["other-group"]],
    ["an empty selection", "farms", () => []],
  ])("refuses %s", async (_, resources, ids) => {
    const { data } = await create({
      access: "read",
      resources,
      [ID_FIELDS[resources]]: JSON.stringify(ids()),
    })
    expect(data).not.toHaveProperty("key")
  })
})

describe("action: update", () => {
  /** Permissions of the keys made in these tests, as `getApiKey` would return them to the owner. */
  const ownKeys = new Map<string, Record<string, string[]> | null>()

  beforeAll(() => {
    // getApiKey reads the session from the headers; outside the owner's keys it is not found
    vi.spyOn(auth.api, "getApiKey").mockImplementation((async ({
      query,
    }: {
      query: { id: string }
    }) => {
      if (!ownKeys.has(query.id)) throw new Error("Key not found")
      return { id: query.id, permissions: ownKeys.get(query.id) }
    }) as unknown as typeof auth.api.getApiKey)
  })

  async function makeKey(
    userId: string,
    permissions?: Record<string, string[]>,
  ): Promise<{ id: string; key: string }> {
    const created = await auth.api.createApiKey({ body: { userId, name: "Bestaand", permissions } })
    if (userId === owner.user.id) ownKeys.set(created.id, permissions ?? null)
    return { id: created.id, key: created.key }
  }

  async function update(keyId: string, form: Record<string, string>) {
    signInAs(owner.user)
    return runRoute(() =>
      action(
        actionArgs(
          path,
          {},
          { intent: "update", keyId, name: "Nieuw", ...EMPTY_SELECTION, ...form },
        ),
      ),
    )
  }

  it("narrows a key to read-only for selected farms", async () => {
    const { id, key } = await makeKey(owner.user.id, { actions: ["read", "write"] })
    const { data } = await update(id, {
      access: "read",
      resources: "farms",
      farm_ids: JSON.stringify([owner.ids.farm]),
    })
    expect(data).toMatchObject({ updated: id })
    expect(await storedPermissions(key)).toEqual(restricted(["read"], { farm: [owner.ids.farm] }))
    expect((await auth.api.verifyApiKey({ body: { key } })).key?.name).toBe("Nieuw")
  })

  it("restricts a key with full access to an organization", async () => {
    const { id, key } = await makeKey(owner.user.id)
    await update(id, {
      access: "read_write",
      resources: "organizations",
      organization_ids: JSON.stringify([orgId]),
    })
    expect(await storedPermissions(key)).toEqual(
      restricted(["read", "write"], { organization: [orgId] }),
    )
  })

  it("leaves the permissions alone when only the name changes", async () => {
    const { id, key } = await makeKey(owner.user.id)
    const { data } = await update(id, { access: "read_write", resources: "all" })
    expect(data).toMatchObject({ updated: id })
    expect(await storedPermissions(key)).toBeNull()
  })

  it("saves a key whose stored scope has no actions", async () => {
    const { id, key } = await makeKey(owner.user.id, { actions: ["read"] })
    // As read back from a key whose stored permissions cannot be parsed
    ownKeys.set(id, { actions: [] })
    const { data } = await update(id, { access: "read_write", resources: "all" })
    expect(data).toMatchObject({ updated: id })
    expect(await storedPermissions(key)).toEqual({ actions: ["read", "write"] })
  })

  it("refuses a farm the user cannot access", async () => {
    const { id, key } = await makeKey(owner.user.id, { actions: ["read"] })
    const { data } = await update(id, {
      access: "read",
      resources: "farms",
      farm_ids: JSON.stringify([stranger.ids.farm]),
    })
    expect(data).not.toHaveProperty("updated")
    expect(await storedPermissions(key)).toEqual({ actions: ["read"] })
  })

  it("refuses the key of another user", async () => {
    const { id, key } = await makeKey(stranger.user.id, { actions: ["read"] })
    // Let the read through, so the update itself has to refuse the key
    ownKeys.set(id, { actions: ["read"] })
    const { data } = await update(id, { access: "read_write", resources: "all" })
    expect(data).not.toHaveProperty("updated")
    expect(await storedPermissions(key)).toEqual({ actions: ["read"] })
  })
})

describe("loader", () => {
  it("returns the scope of each key and the farms, farm groups and organizations to choose from", async () => {
    vi.spyOn(auth.api, "listApiKeys").mockImplementationOnce((async () => ({
      apiKeys: [
        {
          id: "key-1",
          name: "Dashboard",
          start: "abcd",
          prefix: "fdm",
          enabled: true,
          createdAt: new Date(),
          expiresAt: null,
          lastRequest: null,
          permissions: { actions: ["read"], farm: ["deleted-farm", owner.ids.farm] },
        },
        {
          id: "key-2",
          name: "Oud",
          start: "efgh",
          prefix: "fdm",
          enabled: true,
          createdAt: new Date(),
          expiresAt: null,
          lastRequest: null,
          permissions: null,
        },
      ],
      total: 2,
    })) as unknown as typeof auth.api.listApiKeys)

    signInAs(owner.user)
    const { status, data } = await runRoute(() => loader(loaderArgs(path, {})))
    expect(status).toBe(200)
    expect(data).toMatchObject({
      keys: [
        {
          id: "key-1",
          scope: {
            write: false,
            resources: {
              farm_ids: ["deleted-farm", owner.ids.farm],
              farm_group_ids: [],
              organization_ids: [],
            },
          },
          // Names resolved in the loader; an unavailable farm has no name and comes last
          targets: {
            kind: "farms",
            items: [
              { id: owner.ids.farm, name: expect.any(String) },
              { id: "deleted-farm", name: null },
            ],
          },
        },
        {
          id: "key-2",
          scope: { write: true, resources: null },
          targets: null,
        },
      ],
      farms: [{ id: owner.ids.farm, name: expect.any(String) }],
      farmGroups: [{ id: groupId, name: "Demo groep (Adviesbureau)" }],
      organizations: [{ id: orgId, name: "Adviesbureau" } satisfies Partial<Organization>],
    })
  })

  it("shows a key whose stored scope cannot be read as reaching nothing", async () => {
    vi.spyOn(auth.api, "listApiKeys").mockImplementationOnce((async () => ({
      apiKeys: [
        {
          id: "key-bad",
          name: "Kapot",
          start: "ijkl",
          prefix: "fdm",
          enabled: true,
          createdAt: new Date(),
          expiresAt: null,
          lastRequest: null,
          permissions: { farm: "not-a-list" },
        },
      ],
      total: 1,
    })) as unknown as typeof auth.api.listApiKeys)

    signInAs(owner.user)
    const { status, data } = await runRoute(() => loader(loaderArgs(path, {})))
    expect(status).toBe(200)
    expect(data).toMatchObject({
      keys: [
        {
          id: "key-bad",
          scope: {
            write: false,
            resources: { farm_ids: [], farm_group_ids: [], organization_ids: [] },
          },
        },
      ],
    })
  })
})
