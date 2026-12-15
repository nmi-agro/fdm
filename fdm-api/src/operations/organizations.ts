import type * as core from "@nmi-agro/fdm-core"
import { z } from "@hono/zod-openapi"
import { OrganizationIdSchema } from "../fields"
import { defineOperation, type OperationContext } from "./types"

/**
 * Defines the organization data access functions required by the organization operations.
 */
export interface OrganizationServices {
  /** Returns the organizations the principal is a member of, with its roles in each. */
  getOrganizations: typeof core.getOrganizations
}

/** An organization the API key's owner is a member of. */
export const OrganizationSchema = z
  .object({
    organization_id: OrganizationIdSchema,
    name: z.string().describe("Name of the organization."),
    slug: z.string().describe("Unique, URL-friendly name of the organization."),
    roles: z
      .array(z.string())
      .describe(
        "Roles of the API key's owner in the organization: `owner`, `admin` or `member`. Organization data such as farm groups can be read with any role.",
      ),
  })
  .openapi("Organization")

/**
 * Lists the organizations the principal is a member of, ordered by name. An API key gets only the
 * organizations within its scope.
 */
export const listOrganizations = defineOperation({
  name: "listOrganizations",
  kind: "read",
  bucket: "general",
  input: z.object({}),
  output: z.array(OrganizationSchema),
  run: async ({ fdm, services, principal }: OperationContext<OrganizationServices>) => {
    const organizations = await services.getOrganizations(fdm, principal.effectivePrincipalId)
    return organizations.map(({ organization_id, name, slug, roles }) => ({
      organization_id,
      name,
      slug,
      roles: [...roles],
    }))
  },
})
