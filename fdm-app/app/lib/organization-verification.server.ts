import { getPrincipals } from "@nmi-agro/fdm-core"
import { fdm } from "~/lib/fdm.server"

/**
 * Adds to each item whether its organization is verified by the platform operator, so the app can
 * show the verified sign after the name, for items that only carry the organization ID (such as
 * invitations).
 */
export async function withOrganizationVerification<T extends { organizationId: string }>(
  items: T[],
): Promise<(T & { organizationIsVerified: boolean })[]> {
  if (items.length === 0) return []
  const organizations = await getPrincipals(
    fdm,
    items.map((item) => item.organizationId),
  )
  return items.map((item) => ({
    ...item,
    organizationIsVerified: organizations.get(item.organizationId)?.isVerified ?? false,
  }))
}
