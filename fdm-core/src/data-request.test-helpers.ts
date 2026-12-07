/**
 * Helpers for the tests of data requests: a connection to the test database, synthetic
 * geometries, and users, organizations and farms seeded as the app does.
 */
import type { MultiPolygon, Polygon } from "geojson"
import { sql } from "drizzle-orm"
import { expect, inject } from "vitest"
import type { FdmType } from "./fdm.types"
import { createFdmAuth } from "./authentication"
import * as fdmSchema from "./db/schema"
import { addFarm } from "./farm"
import { createFdmServer } from "./fdm-server"
import { addField } from "./field"
import { createId } from "./id"

/** Expects a rejection whose message, or the message of one of its causes, contains `text`. */
export async function expectMessage(promise: Promise<unknown>, text: string): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: Error) => e,
  )
  expect(error).toBeDefined()
  const messages: string[] = []
  let current: unknown = error
  while (current instanceof Error) {
    messages.push(current.message)
    current = current.cause
  }
  expect(messages.join(" | ")).toContain(text)
}

/** A connection to the test database. */
export function createTestFdm(): FdmType {
  return createFdmServer(
    inject("host"),
    inject("port"),
    inject("user"),
    inject("password"),
    inject("database"),
  )
}

/**
 * Grants a report type to an organization, as the platform operator does in the database, and
 * returns the id of the grant. The grant limits the type for every test in the database, so
 * tests grant a type of their own.
 */
export async function grantReportType(
  fdm: FdmType,
  b_report_type: string,
  b_id_organization: string,
): Promise<string> {
  const b_id_granting = createId()
  await fdm.insert(fdmSchema.reportTypeGranting).values({
    b_id_granting,
    b_report_type,
    b_id_organization,
    b_granted_by: "operator",
  })
  return b_id_granting
}

/** Approves a pending data request, as the platform operator does in the database. */
export async function approveDataRequest(fdm: FdmType, b_id_request: string): Promise<void> {
  await fdm.execute(
    sql`update fdm.data_requests set b_request_status = 'approved' where b_id_request = ${b_id_request} and b_request_status = 'pending'`,
  )
}

/** Rejects a pending data request with a reason, as the platform operator does in the database. */
export async function rejectDataRequest(
  fdm: FdmType,
  b_id_request: string,
  reason: string,
): Promise<void> {
  await fdm.execute(
    sql`update fdm.data_requests set b_request_status = 'rejected', b_request_rejecting_reason = ${reason} where b_id_request = ${b_id_request} and b_request_status = 'pending'`,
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

/** A square region as a MultiPolygon, with its south-west corner at the given point (WGS84). */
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

/** Seeds users, organizations and farms. */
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
