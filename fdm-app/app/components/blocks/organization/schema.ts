import z from "zod"

function isValidSlug(slug: string): boolean {
  // Slug must be lowercase
  if (slug.toLowerCase() !== slug) {
    return false
  }

  // Slug must be at least 3 characters long
  if (slug.length < 3) {
    return false
  }

  // Slug should only contain lowercase letters, numbers, and hyphens
  // Must start and end with alphanumeric, no consecutive hyphens
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
}

export const OrganizationInfoFields = {
  name: z
    .string({
      error: (issue) =>
        issue.input === undefined ? "Naam van de organisatie is verplicht" : undefined,
    })
    .trim()
    .min(3, {
      error: "Naam van de organisatie moet minimaal 3 karakters bevatten",
    }),
  slug: z
    .string({
      error: (issue) =>
        issue.input === undefined ? "ID van de organisatie is verplicht" : undefined,
    })
    .trim()
    .refine(isValidSlug, {
      error: "ID moet minimaal 3 karakters bevatten, enkel kleine letters, cijfers of '-'",
    }),
  description: z.string({}).optional(),
}

export const OrganizationInfoSchema = z.object(OrganizationInfoFields)

/**
 * The fields of `AcceptedFarmRolesFields`: a checked box is submitted as "on", and the default
 * role as a role value or an empty string for none.
 */
export const AcceptedFarmRolesFormFields = {
  role_owner: z.literal("on").optional(),
  role_advisor: z.literal("on").optional(),
  role_researcher: z.literal("on").optional(),
  default_farm_role: z.enum(["owner", "advisor", "researcher", ""]).optional(),
}

/**
 * Turns the submitted default role of `AcceptedFarmRolesFields` into the stored value: a role, or
 * an empty string for no default (the auth library's text fields do not take `null`).
 */
export function parseDefaultFarmRole(values: { default_farm_role?: string }): string {
  return values.default_farm_role ?? ""
}

/**
 * Turns the submitted checkboxes of `AcceptedFarmRolesFields` into the list of farm roles the
 * organization accepts. No checked box gives an empty list: the organization accepts no role.
 */
export function parseAcceptedFarmRoles(values: {
  role_owner?: "on"
  role_advisor?: "on"
  role_researcher?: "on"
}): string[] {
  return [
    values.role_owner ? "owner" : null,
    values.role_advisor ? "advisor" : null,
    values.role_researcher ? "researcher" : null,
  ].filter((role): role is string => role !== null)
}
