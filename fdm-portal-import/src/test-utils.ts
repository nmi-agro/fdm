import {
  addFarm,
  createFdmAuth,
  createFdmServer,
  enableFertilizerCatalogue,
  type FdmType,
  syncCatalogues,
  syncMeasuresCatalogueArray,
} from "@nmi-agro/fdm-core"
import { inject } from "vitest"

/** Measures that are synced into the measure catalogue for the tests (synthetic). */
export const TEST_MEASURES = [
  {
    m_id: "bln_TEST1",
    m_source: "bln",
    m_name: "Test measure 1",
    m_description: null,
    m_summary: null,
    m_source_url: null,
    m_conflicts: ["bln_TEST2"],
  },
  {
    m_id: "bln_TEST2",
    m_source: "bln",
    m_name: "Test measure 2",
    m_description: null,
    m_summary: null,
    m_source_url: null,
    m_conflicts: ["bln_TEST1"],
    m_effect_size: [
      { comment: "Base effects", conditions: [], impacts: [{ key: "S_NUT_N", value: 1 }] },
    ],
  },
  {
    m_id: "bln_TEST3",
    m_source: "bln",
    m_name: "Test measure 3",
    m_description: null,
    m_summary: null,
    m_source_url: null,
    m_conflicts: null,
  },
  {
    m_id: "bln_TEST4",
    m_source: "bln",
    m_name: "Withdrawn test measure",
    m_description: null,
    m_summary: null,
    m_source_url: null,
    m_conflicts: null,
    m_available_start: "1970-01-01",
    m_available_end: "1970-01-02",
  },
]

/** Creates an fdm-core instance on the test database that `setup-test.ts` migrated. */
export function createTestFdm(): FdmType {
  return createFdmServer(
    inject("host"),
    inject("port"),
    inject("user"),
    inject("password"),
    inject("database"),
  )
}

/** Fills the catalogues of the test database (real catalogues of fdm-data, synthetic measures). */
export async function seedCatalogues(fdm: FdmType): Promise<void> {
  await syncCatalogues(fdm)
  await syncMeasuresCatalogueArray(fdm, TEST_MEASURES as never)
}

function createTestAuth(fdm: FdmType) {
  return createFdmAuth(
    fdm,
    { clientId: "id", clientSecret: "secret" },
    { clientId: "id", tenantId: "common", privateKey: "key", certThumbprint: "thumbprint" },
    undefined,
    true,
  )
}

/**
 * Creates a user with a unique email address, and returns its id and email address. The email
 * address is verified unless `verified` is `false`.
 */
export async function createTestUser(
  fdm: FdmType,
  { verified = true }: { verified?: boolean } = {},
): Promise<{ principal_id: string; email: string }> {
  const auth = createTestAuth(fdm)
  const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 12)
  const email = `import-${suffix}@example.com`
  const { user } = await auth.api.signUpEmail({
    headers: undefined,
    body: {
      email,
      name: "Test User",
      firstname: "Test",
      surname: "User",
      username: `import${suffix}`,
      password: "password",
    } as never,
  })
  if (verified) {
    await (await auth.$context).internalAdapter.updateUser(user.id, { emailVerified: true })
  }
  return { principal_id: user.id, email }
}

/** Creates an organization, owned by a new user, and returns its id. */
export async function createTestOrganization(fdm: FdmType): Promise<string> {
  const auth = createTestAuth(fdm)
  const { principal_id } = await createTestUser(fdm)
  const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 12)
  const organization = await auth.api.createOrganization({
    body: { name: `Org ${suffix}`, slug: `org-${suffix}`, userId: principal_id },
  })
  if (!organization) throw new Error("The test organization was not created.")
  return organization.id
}

/**
 * Creates a farm of the principal with the fertilizer catalogue `baat` enabled, so the
 * principal can see the fertilizers of that catalogue.
 */
export async function createFarmWithFertilizers(
  fdm: FdmType,
  principal_id: string,
): Promise<string> {
  const b_id_farm = await addFarm(fdm, principal_id, "Existing farm", null, null, null)
  await enableFertilizerCatalogue(fdm, principal_id, b_id_farm, "baat")
  return b_id_farm
}
