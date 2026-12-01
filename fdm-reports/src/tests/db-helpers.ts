import type { FdmType } from "@nmi-agro/fdm-core"
import type { MultiPolygon, Polygon } from "geojson"
import { addFarm, addField, createFdmAuth, createFdmServer, createId } from "@nmi-agro/fdm-core"
import { sql } from "drizzle-orm"
import { inject } from "vitest"

/** A connection to the test database of the `db` project. */
export function createTestFdm(): FdmType {
  return createFdmServer(
    inject("host"),
    inject("port"),
    inject("user"),
    inject("password"),
    inject("database"),
  )
}

/** A square polygon of 0.01 degree with its south-west corner at the given point (WGS84). */
export function square(lon: number, lat: number): Polygon {
  return {
    type: "Polygon",
    coordinates: [
      [
        [lon, lat],
        [lon + 0.01, lat],
        [lon + 0.01, lat + 0.01],
        [lon, lat + 0.01],
        [lon, lat],
      ],
    ],
  }
}

/** A multipolygon of a single square, see {@link square}. */
export function region(lon: number, lat: number, size = 0.05): MultiPolygon {
  return {
    type: "MultiPolygon",
    coordinates: [
      [
        [
          [lon, lat],
          [lon + size, lat],
          [lon + size, lat + size],
          [lon, lat + size],
          [lon, lat],
        ],
      ],
    ],
  }
}

/** Seeds users and organizations through the auth library, as the app does. */
export function createSeeder(fdm: FdmType) {
  const auth = createFdmAuth(fdm, undefined, undefined, undefined, true)

  async function createUser(label = "user"): Promise<string> {
    const id = createId().toLowerCase()
    const { user } = await auth.api.signUpEmail({
      body: {
        email: `${label}-${id}@example.com`,
        name: `${label} ${id}`,
        username: `${label}_${id}`,
        password: "password-for-tests",
      } as never,
    })
    return user.id
  }

  /** Creates an organization whose owner is `owner`; verified when asked. */
  async function createOrganization(owner: string, verified = true): Promise<string> {
    const id = createId().toLowerCase()
    const organization = await auth.api.createOrganization({
      body: { name: `Test organization ${id}`, slug: `test-organization-${id}`, userId: owner },
    })
    if (!organization) throw new Error("The organization could not be created")
    if (verified) {
      // Only the platform operator verifies organizations, directly in the database
      await fdm.execute(
        sql`update "fdm-authn"."organization" set is_verified = true where id = ${organization.id}`,
      )
    }
    return organization.id
  }

  async function addMember(
    b_id_organization: string,
    userId: string,
    role: "admin" | "member",
  ): Promise<void> {
    await auth.api.addMember({ body: { userId, organizationId: b_id_organization, role } })
  }

  /** A farm of `owner` with one field per given polygon, acquired on 1 January 2026. */
  async function createFarm(
    owner: string,
    fields: Polygon[] = [],
    b_businessid_farm: string | null = null,
  ): Promise<{ b_id_farm: string; b_ids: string[] }> {
    const b_id_farm = await addFarm(fdm, owner, "Test farm", b_businessid_farm, null, null)
    const b_ids: string[] = []
    for (const [index, geometry] of fields.entries()) {
      b_ids.push(
        await addField(
          fdm,
          owner,
          b_id_farm,
          `Field ${index + 1}`,
          null,
          geometry,
          new Date("2026-01-01"),
          "nl_01",
        ),
      )
    }
    return { b_id_farm, b_ids }
  }

  return { createUser, createOrganization, addMember, createFarm }
}
