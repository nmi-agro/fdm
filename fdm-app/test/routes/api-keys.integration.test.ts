/**
 * Loader and action of the API keys page (`user.settings.api-keys`): the scope of each key in
 * the list, and creating a key with a scope. The test session has no auth cookie, so the
 * better-auth calls that read the session from the headers are replaced by spies.
 */
import { beforeAll, describe, expect, it, vi } from "vitest"
import { auth } from "~/lib/auth.server"
import { action, loader } from "~/routes/user.settings.api-keys"
import { actionArgs, loaderArgs, runRoute, type SeededUser, seedUserWithFarm } from "../helpers"
import { signInAs } from "../session"

type Organization = Awaited<ReturnType<typeof auth.api.listOrganizations>>[number]

const path = "/user/settings/api-keys"
const ORG_ID = "org-of-owner"

let owner: SeededUser
let stranger: SeededUser

beforeAll(async () => {
  owner = await seedUserWithFarm("keyowner")
  stranger = await seedUserWithFarm("keystranger")
  vi.spyOn(auth.api, "listOrganizations").mockImplementation((async () => [
    { id: ORG_ID, name: "Adviesbureau", slug: "adviesbureau", createdAt: new Date() },
  ]) as unknown as typeof auth.api.listOrganizations)
})

async function create(form: Record<string, string>) {
  signInAs(owner.user)
  return runRoute(() => action(actionArgs(path, {}, { intent: "create", name: "Test", ...form })))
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
      ids: JSON.stringify([owner.ids.farm]),
    })
    const key = (data as { key: string }).key
    expect(key).toEqual(expect.any(String))
    expect(await storedPermissions(key)).toEqual({
      actions: ["read"],
      farm: [owner.ids.farm],
    })
  })

  it("creates a read and write key for an organization of the user", async () => {
    const { data } = await create({
      access: "read_write",
      resources: "organizations",
      ids: JSON.stringify([ORG_ID]),
    })
    expect(await storedPermissions((data as { key: string }).key)).toEqual({
      actions: ["read", "write"],
      organization: [ORG_ID],
    })
  })

  it("creates a key for all farms without resource restrictions", async () => {
    const { data } = await create({ access: "read", resources: "all", ids: "[]" })
    expect(await storedPermissions((data as { key: string }).key)).toEqual({ actions: ["read"] })
  })

  it.each([
    ["a farm of another user", "farms", () => [stranger.ids.farm]],
    ["an organization the user is not a member of", "organizations", () => ["other-org"]],
    ["an empty selection", "farms", () => []],
  ])("refuses %s", async (_, resources, ids) => {
    const { data } = await create({
      access: "read",
      resources,
      ids: JSON.stringify(ids()),
    })
    expect(data).not.toHaveProperty("key")
  })
})

describe("loader", () => {
  it("returns the scope of each key and the farms and organizations to choose from", async () => {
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
          permissions: { actions: ["read"], farm: [owner.ids.farm] },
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
        { id: "key-1", scope: { actions: ["read"], farm_ids: [owner.ids.farm] } },
        {
          id: "key-2",
          scope: { actions: ["read", "write", "share"], farm_ids: null, organization_ids: null },
        },
      ],
      farms: [{ id: owner.ids.farm, name: expect.any(String) }],
      organizations: [{ id: ORG_ID, name: "Adviesbureau" } satisfies Partial<Organization>],
    })
  })
})
