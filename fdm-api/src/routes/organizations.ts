import type { OpenAPIHono, RouteHandler } from "@hono/zod-openapi"
import type { FdmType } from "@nmi-agro/fdm-core"
import { createRoute, type z } from "@hono/zod-openapi"
import type { ApiEnv } from "../types"
import {
  listOrganizations,
  OrganizationSchema,
  type OrganizationServices,
} from "../operations/organizations"
import { rateLimitMiddleware } from "../rate-limit"
import {
  commonErrorResponses,
  PaginationQuerySchema,
  paginatedResponse,
  paginatedSchema,
} from "../schemas"
import { operationContext } from "./operation-context"

export type { OrganizationServices } from "../operations/organizations"

const listOrganizationsRoute = createRoute({
  operationId: listOrganizations.name,
  method: "get",
  path: "/organizations",
  tags: ["Organizations"],
  summary: "List organizations",
  description:
    "Returns the organizations the API key's owner is a member of, ordered by name. A key restricted to a selection of organizations gets only those; a key restricted to farms or farm groups gets none.",
  security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }],
  "x-badges": [{ name: "New", color: "#16a34a" }],
  request: { query: PaginationQuerySchema },
  responses: {
    200: {
      description: "A paginated list of organizations.",
      content: { "application/json": { schema: paginatedSchema(OrganizationSchema) } },
    },
    ...commonErrorResponses,
  },
})

/**
 * Registers the organization routes on the API application.
 *
 * @param app - OpenAPI-enabled Hono application that receives the route registrations.
 * @param fdm - Database and service context used by route handlers and rate limiting.
 * @param services - Organization service implementations invoked by the registered handlers.
 * @returns Nothing.
 * @example
 * ```ts
 * registerOrganizationRoutes(app, fdm, services)
 * ```
 */
export function registerOrganizationRoutes(
  app: OpenAPIHono<ApiEnv>,
  fdm: FdmType,
  services: OrganizationServices,
): void {
  app.use("/organizations", rateLimitMiddleware(fdm, "general"))

  const listOrganizationsHandler: RouteHandler<typeof listOrganizationsRoute> = async (c) => {
    // @ts-expect-error: @hono/zod-openapi type inference is broken with TypeScript 6 + Zod v4
    const { limit, offset } = c.req.valid("query") as z.infer<typeof PaginationQuerySchema>
    const organizations = await listOrganizations.run(operationContext(c, fdm, services), {})
    return c.json(paginatedResponse(organizations, limit, offset), 200)
  }

  app.openapi(listOrganizationsRoute, listOrganizationsHandler)
}
