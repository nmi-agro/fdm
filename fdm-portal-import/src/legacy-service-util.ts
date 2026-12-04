import { FdmType, getPrincipals } from "@nmi-agro/fdm-core"
import { makeError } from "./error"

// We use 400 so that we don't trigger a not found page.

/** Thrown when a principal_id is not known. */
export const PrincipalNotFoundError = makeError(400, "principal_not_found", "Principal not found.")

/** Thrown when the requesting principal is an organization. Organizations don't have email addresses. */
export const OrganizationNotAllowedError = makeError(
  400,
  "organization_not_allowed",
  "Organizations can't interact with legacy farms.",
)

/** Thrown when the email address of the principal has not been verified. */
export const EmailNotVerifiedError = makeError(
  400,
  "email_not_verified",
  "The email address of this user has not been verified.",
)

/** Thrown when the legacy farm is not found. */
export const LegacyFarmNotFoundError = makeError(
  400,
  "legacy_farm_not_found",
  "Legacy farm not found.",
)

/** Resolves the email address used to look up farms of the given user. */
export async function resolveUserEmailAddress(fdm: FdmType, principal_id: string) {
  const principals = await getPrincipals(fdm, [principal_id])

  const principal = principals.get(principal_id)

  if (!principal) {
    throw new PrincipalNotFoundError()
  }

  if (principal.type === "organization") {
    throw new OrganizationNotAllowedError()
  }

  if (principal.isVerified === false) {
    throw new EmailNotVerifiedError()
  }

  return principal.email as string
}
