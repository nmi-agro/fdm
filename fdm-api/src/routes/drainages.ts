import type { OpenAPIHono, RouteHandler } from "@hono/zod-openapi"
import type { FdmType } from "@nmi-agro/fdm-core"
import { createRoute, z } from "@hono/zod-openapi"
import type { ApiEnv } from "../types"
import {
  CreateDrainageBodySchema,
  CreateDrainageFlushingBodySchema,
  CreateDrainageLevelBodySchema,
  CreateSubpolderStatusBodySchema,
  createDrainage,
  createDrainageFlushing,
  createDrainageLevel,
  createSubpolderStatus,
  DrainageFarmParamsSchema,
  DrainageFieldParamsSchema,
  DrainageFlushingParamsSchema,
  DrainageFlushingSchema,
  DrainageLevelParamsSchema,
  DrainageLevelSchema,
  DrainageParamsSchema,
  DrainageSchema,
  type DrainageServices,
  deleteDrainage,
  deleteDrainageFlushing,
  deleteDrainageLevel,
  deleteSubpolderStatus,
  getDrainage,
  listDrainageFlushings,
  listDrainageLevels,
  listFarmDrainages,
  listFieldDrainages,
  listSubpolderStatuses,
  ReplaceDrainageBodySchema,
  replaceDrainage,
  SubpolderStatusParamsSchema,
  SubpolderStatusSchema,
  UpdateDrainageBodySchema,
  UpdateDrainageFlushingBodySchema,
  UpdateDrainageLevelBodySchema,
  UpdateSubpolderStatusBodySchema,
  updateDrainage,
  updateDrainageFlushing,
  updateDrainageLevel,
  updateSubpolderStatus,
} from "../operations/drainages"
import { rateLimitMiddleware } from "../rate-limit"
import {
  commonErrorResponses,
  PaginationQuerySchema,
  PaginationTimeframeQuerySchema,
  paginatedResponse,
  paginatedSchema,
  writeErrorResponses,
} from "../schemas"
import { operationContext } from "./operation-context"

export type { DrainageServices } from "../operations/drainages"

const WRITE_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"])
const TAGS = ["Drainage"]
const SECURITY: Record<string, string[]>[] = [{ ApiKeyHeader: [] }, { BearerAuth: [] }]
const NEW_BADGE = [{ name: "New", color: "#16a34a" }]

/** The 422 a write answers when it breaks a rule of the drainage data model. */
const RULE_DESCRIPTION =
  "Returns 422 when the change breaks a rule of the data model, for example a second drainage on the field in the same period."

function jsonBody<T extends z.ZodType>(schema: T) {
  return { content: { "application/json": { schema } }, required: true }
}

function jsonResponse<T extends z.ZodType>(description: string, schema: T) {
  return { description, content: { "application/json": { schema } } }
}

// ─── Drainages ────────────────────────────────────────────────────────────────

const listFieldDrainagesRoute = createRoute({
  operationId: listFieldDrainages.name,
  method: "get",
  path: "/fields/{b_id}/drainages",
  tags: TAGS,
  summary: "List the drainages of a field",
  description:
    "Returns the drainages of the field, newest first. An empty list means it is not known whether the field is drained; type `none` records that it is not. Use `from` and `to` to limit the period: each drainage then has the level settings within it plus the last one before its start.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageFieldParamsSchema, query: PaginationTimeframeQuerySchema },
  responses: {
    200: jsonResponse("A paginated list of drainages.", paginatedSchema(DrainageSchema)),
    ...commonErrorResponses,
  },
})

const createDrainageRoute = createRoute({
  operationId: createDrainage.name,
  method: "post",
  path: "/fields/{b_id}/drainages",
  tags: TAGS,
  summary: "Add a drainage to a field",
  description: `Records the drainage of a field, or with type \`none\` that the field has no drainage. ${RULE_DESCRIPTION}`,
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageFieldParamsSchema, body: jsonBody(CreateDrainageBodySchema) },
  responses: {
    201: jsonResponse("Drainage added.", DrainageSchema),
    ...writeErrorResponses,
  },
})

const listFarmDrainagesRoute = createRoute({
  operationId: listFarmDrainages.name,
  method: "get",
  path: "/farms/{b_id_farm}/drainages",
  tags: TAGS,
  summary: "List the drainages of a farm",
  description:
    "Returns the drainages of all fields of the farm, sorted by field and start date. Each item has the `b_id` of its field. Use `from` and `to` to limit the period.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageFarmParamsSchema, query: PaginationTimeframeQuerySchema },
  responses: {
    200: jsonResponse("A paginated list of drainages.", paginatedSchema(DrainageSchema)),
    ...commonErrorResponses,
  },
})

const getDrainageRoute = createRoute({
  operationId: getDrainage.name,
  method: "get",
  path: "/drainages/{b_id_drainage}",
  tags: TAGS,
  summary: "Get a drainage",
  description: "Returns a single drainage with all its level settings and flushings.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageParamsSchema },
  responses: {
    200: jsonResponse("The requested drainage.", DrainageSchema),
    ...commonErrorResponses,
  },
})

const updateDrainageRoute = createRoute({
  operationId: updateDrainage.name,
  method: "patch",
  path: "/drainages/{b_id_drainage}",
  tags: TAGS,
  summary: "Correct a drainage",
  description: `Corrects a drainage, or sets or clears its end date. Only supplied fields are changed; \`null\` clears a value. To record a change of system, replace the drainage instead. ${RULE_DESCRIPTION}`,
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageParamsSchema, body: jsonBody(UpdateDrainageBodySchema) },
  responses: {
    200: jsonResponse("Drainage updated.", DrainageSchema),
    ...writeErrorResponses,
  },
})

const replaceDrainageRoute = createRoute({
  operationId: replaceDrainage.name,
  method: "post",
  path: "/drainages/{b_id_drainage}/replace",
  tags: TAGS,
  summary: "Replace a drainage",
  description: `Records a change of system, for example from no drainage to conventional drainage: the drainage ends the day before the new one starts, and the new drainage is added. Returns the new drainage. ${RULE_DESCRIPTION}`,
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageParamsSchema, body: jsonBody(ReplaceDrainageBodySchema) },
  responses: {
    201: jsonResponse("Drainage replaced; the body is the new drainage.", DrainageSchema),
    ...writeErrorResponses,
  },
})

const deleteDrainageRoute = createRoute({
  operationId: deleteDrainage.name,
  method: "delete",
  path: "/drainages/{b_id_drainage}",
  tags: TAGS,
  summary: "Delete a drainage",
  description:
    "Permanently deletes a drainage that was recorded by mistake, with its level settings and flushings. To record that a drainage was removed, set its end date instead.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageParamsSchema },
  responses: {
    204: { description: "Drainage deleted." },
    ...commonErrorResponses,
  },
})

// ─── Level settings ───────────────────────────────────────────────────────────

const listDrainageLevelsRoute = createRoute({
  operationId: listDrainageLevels.name,
  method: "get",
  path: "/drainages/{b_id_drainage}/levels",
  tags: TAGS,
  summary: "List the level settings of a drainage",
  description:
    "Returns all level settings of controlled drainage, oldest first. A setting holds until the next setting or the end of the drainage.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageParamsSchema, query: PaginationQuerySchema },
  responses: {
    200: jsonResponse("A paginated list of level settings.", paginatedSchema(DrainageLevelSchema)),
    ...commonErrorResponses,
  },
})

const createDrainageLevelRoute = createRoute({
  operationId: createDrainageLevel.name,
  method: "post",
  path: "/drainages/{b_id_drainage}/levels",
  tags: TAGS,
  summary: "Add a level setting",
  description: `Sets the outlet level of controlled drainage from a date on. Only for the types \`controlled\` and \`controlled_subirrigation\`. ${RULE_DESCRIPTION}`,
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageParamsSchema, body: jsonBody(CreateDrainageLevelBodySchema) },
  responses: {
    201: jsonResponse("Level setting added.", DrainageLevelSchema),
    ...writeErrorResponses,
  },
})

const updateDrainageLevelRoute = createRoute({
  operationId: updateDrainageLevel.name,
  method: "patch",
  path: "/drainage-levels/{b_id_drainage_level}",
  tags: TAGS,
  summary: "Correct a level setting",
  description: `Corrects the date or level of a level setting. Only supplied fields are changed. ${RULE_DESCRIPTION}`,
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: {
    params: DrainageLevelParamsSchema,
    body: jsonBody(UpdateDrainageLevelBodySchema),
  },
  responses: {
    200: jsonResponse("Level setting updated.", DrainageLevelSchema),
    ...writeErrorResponses,
  },
})

const deleteDrainageLevelRoute = createRoute({
  operationId: deleteDrainageLevel.name,
  method: "delete",
  path: "/drainage-levels/{b_id_drainage_level}",
  tags: TAGS,
  summary: "Delete a level setting",
  description: "Permanently deletes a level setting.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageLevelParamsSchema },
  responses: {
    204: { description: "Level setting deleted." },
    ...commonErrorResponses,
  },
})

// ─── Flushings ────────────────────────────────────────────────────────────────

const listDrainageFlushingsRoute = createRoute({
  operationId: listDrainageFlushings.name,
  method: "get",
  path: "/drainages/{b_id_drainage}/flushings",
  tags: TAGS,
  summary: "List the flushings of a drainage",
  description: "Returns all flushings of the drains, newest first.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageParamsSchema, query: PaginationQuerySchema },
  responses: {
    200: jsonResponse("A paginated list of flushings.", paginatedSchema(DrainageFlushingSchema)),
    ...commonErrorResponses,
  },
})

const createDrainageFlushingRoute = createRoute({
  operationId: createDrainageFlushing.name,
  method: "post",
  path: "/drainages/{b_id_drainage}/flushings",
  tags: TAGS,
  summary: "Record a flushing",
  description: `Records that the drains were flushed, to remove silt and iron ochre. Not for type \`none\`. ${RULE_DESCRIPTION}`,
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageParamsSchema, body: jsonBody(CreateDrainageFlushingBodySchema) },
  responses: {
    201: jsonResponse("Flushing recorded.", DrainageFlushingSchema),
    ...writeErrorResponses,
  },
})

const updateDrainageFlushingRoute = createRoute({
  operationId: updateDrainageFlushing.name,
  method: "patch",
  path: "/drainage-flushings/{b_id_drainage_flushing}",
  tags: TAGS,
  summary: "Correct a flushing",
  description: `Corrects the date of a flushing. ${RULE_DESCRIPTION}`,
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: {
    params: DrainageFlushingParamsSchema,
    body: jsonBody(UpdateDrainageFlushingBodySchema),
  },
  responses: {
    200: jsonResponse("Flushing updated.", DrainageFlushingSchema),
    ...writeErrorResponses,
  },
})

const deleteDrainageFlushingRoute = createRoute({
  operationId: deleteDrainageFlushing.name,
  method: "delete",
  path: "/drainage-flushings/{b_id_drainage_flushing}",
  tags: TAGS,
  summary: "Delete a flushing",
  description: "Permanently deletes a flushing.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageFlushingParamsSchema },
  responses: {
    204: { description: "Flushing deleted." },
    ...commonErrorResponses,
  },
})

// ─── Onderbemaling ────────────────────────────────────────────────────────────

const listSubpolderStatusesRoute = createRoute({
  operationId: listSubpolderStatuses.name,
  method: "get",
  path: "/fields/{b_id}/subpolder-statuses",
  tags: TAGS,
  summary: "List the onderbemaling statuses of a field",
  description:
    "Returns the onderbemaling statuses of the field, oldest first. A status holds from its date until the next status; before the first status it is unknown. Use `from` and `to` to limit the period: the list then has the statuses within it plus the last one before its start.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageFieldParamsSchema, query: PaginationTimeframeQuerySchema },
  responses: {
    200: jsonResponse("A paginated list of statuses.", paginatedSchema(SubpolderStatusSchema)),
    ...commonErrorResponses,
  },
})

const createSubpolderStatusRoute = createRoute({
  operationId: createSubpolderStatus.name,
  method: "post",
  path: "/fields/{b_id}/subpolder-statuses",
  tags: TAGS,
  summary: "Record an onderbemaling status",
  description: `Records whether the field lies in an area with onderbemaling from a date on. ${RULE_DESCRIPTION}`,
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: DrainageFieldParamsSchema, body: jsonBody(CreateSubpolderStatusBodySchema) },
  responses: {
    201: jsonResponse("Status recorded.", SubpolderStatusSchema),
    ...writeErrorResponses,
  },
})

const updateSubpolderStatusRoute = createRoute({
  operationId: updateSubpolderStatus.name,
  method: "patch",
  path: "/subpolder-statuses/{b_id_subpolder}",
  tags: TAGS,
  summary: "Correct an onderbemaling status",
  description: `Corrects an onderbemaling status. Only supplied fields are changed. ${RULE_DESCRIPTION}`,
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: {
    params: SubpolderStatusParamsSchema,
    body: jsonBody(UpdateSubpolderStatusBodySchema),
  },
  responses: {
    200: jsonResponse("Status updated.", SubpolderStatusSchema),
    ...writeErrorResponses,
  },
})

const deleteSubpolderStatusRoute = createRoute({
  operationId: deleteSubpolderStatus.name,
  method: "delete",
  path: "/subpolder-statuses/{b_id_subpolder}",
  tags: TAGS,
  summary: "Delete an onderbemaling status",
  description: "Permanently deletes an onderbemaling status.",
  security: SECURITY,
  "x-badges": NEW_BADGE,
  request: { params: SubpolderStatusParamsSchema },
  responses: {
    204: { description: "Status deleted." },
    ...commonErrorResponses,
  },
})

/**
 * Registers the drainage, level setting, flushing and onderbemaling routes on the API application.
 *
 * @param app - OpenAPI-enabled Hono application that receives the route registrations.
 * @param fdm - Database and service context used by route handlers and rate limiting.
 * @param services - Drainage service implementations invoked by the registered handlers.
 * @returns Nothing.
 * @example
 * ```ts
 * registerDrainageRoutes(app, fdm, services)
 * ```
 */
export function registerDrainageRoutes(
  app: OpenAPIHono<ApiEnv>,
  fdm: FdmType,
  services: DrainageServices,
): void {
  // /fields/* and /farms/* are covered by the middleware in fields.ts and farms.ts
  for (const path of [
    "/drainages/*",
    "/drainage-levels/*",
    "/drainage-flushings/*",
    "/subpolder-statuses/*",
  ]) {
    app.use(path, (c, next) =>
      rateLimitMiddleware(fdm, WRITE_METHODS.has(c.req.method) ? "write" : "general")(c, next),
    )
  }

  const listFieldDrainagesHandler: RouteHandler<typeof listFieldDrainagesRoute, ApiEnv> = async (
    c,
  ) => {
    const params = c.req.valid("param")
    const { limit, offset, ...timeframe } = c.req.valid("query")
    const drainages = await listFieldDrainages.run(operationContext(c, fdm, services), {
      ...params,
      ...timeframe,
    })
    return c.json(paginatedResponse(drainages, limit, offset), 200)
  }

  const createDrainageHandler: RouteHandler<typeof createDrainageRoute, ApiEnv> = async (c) => {
    const params = c.req.valid("param")
    const body = c.req.valid("json")
    const drainage = await createDrainage.run(operationContext(c, fdm, services), {
      ...params,
      ...body,
    })
    // Keep the base path the API is mounted under
    const createdUrl = new URL(c.req.url)
    const basePath = createdUrl.pathname.replace(/\/+fields\/.*$/, "")
    c.header("Location", `${createdUrl.origin}${basePath}/drainages/${drainage.b_id_drainage}`)
    return c.json(drainage, 201)
  }

  const listFarmDrainagesHandler: RouteHandler<typeof listFarmDrainagesRoute, ApiEnv> = async (
    c,
  ) => {
    const params = c.req.valid("param")
    const { limit, offset, ...timeframe } = c.req.valid("query")
    const drainages = await listFarmDrainages.run(operationContext(c, fdm, services), {
      ...params,
      ...timeframe,
    })
    return c.json(paginatedResponse(drainages, limit, offset), 200)
  }

  const getDrainageHandler: RouteHandler<typeof getDrainageRoute, ApiEnv> = async (c) => {
    const params = c.req.valid("param")
    return c.json(await getDrainage.run(operationContext(c, fdm, services), params), 200)
  }

  const updateDrainageHandler: RouteHandler<typeof updateDrainageRoute, ApiEnv> = async (c) => {
    const params = c.req.valid("param")
    const body = c.req.valid("json")
    const drainage = await updateDrainage.run(operationContext(c, fdm, services), {
      ...params,
      ...body,
    })
    return c.json(drainage, 200)
  }

  const replaceDrainageHandler: RouteHandler<typeof replaceDrainageRoute, ApiEnv> = async (c) => {
    const params = c.req.valid("param")
    const body = c.req.valid("json")
    const drainage = await replaceDrainage.run(operationContext(c, fdm, services), {
      ...params,
      ...body,
    })
    // Keep the base path the API is mounted under
    const createdUrl = new URL(c.req.url)
    const basePath = createdUrl.pathname.replace(/\/+drainages\/.*$/, "")
    c.header("Location", `${createdUrl.origin}${basePath}/drainages/${drainage.b_id_drainage}`)
    return c.json(drainage, 201)
  }

  const deleteDrainageHandler: RouteHandler<typeof deleteDrainageRoute, ApiEnv> = async (c) => {
    const params = c.req.valid("param")
    await deleteDrainage.run(operationContext(c, fdm, services), params)
    return c.newResponse(null, 204)
  }

  const listDrainageLevelsHandler: RouteHandler<typeof listDrainageLevelsRoute, ApiEnv> = async (
    c,
  ) => {
    const params = c.req.valid("param")
    const { limit, offset } = c.req.valid("query")
    const levels = await listDrainageLevels.run(operationContext(c, fdm, services), params)
    return c.json(paginatedResponse(levels, limit, offset), 200)
  }

  const createDrainageLevelHandler: RouteHandler<typeof createDrainageLevelRoute, ApiEnv> = async (
    c,
  ) => {
    const params = c.req.valid("param")
    const body = c.req.valid("json")
    const level = await createDrainageLevel.run(operationContext(c, fdm, services), {
      ...params,
      ...body,
    })
    return c.json(level, 201)
  }

  const updateDrainageLevelHandler: RouteHandler<typeof updateDrainageLevelRoute, ApiEnv> = async (
    c,
  ) => {
    const params = c.req.valid("param")
    const body = c.req.valid("json")
    const level = await updateDrainageLevel.run(operationContext(c, fdm, services), {
      ...params,
      ...body,
    })
    return c.json(level, 200)
  }

  const deleteDrainageLevelHandler: RouteHandler<typeof deleteDrainageLevelRoute, ApiEnv> = async (
    c,
  ) => {
    const params = c.req.valid("param")
    await deleteDrainageLevel.run(operationContext(c, fdm, services), params)
    return c.newResponse(null, 204)
  }

  const listDrainageFlushingsHandler: RouteHandler<
    typeof listDrainageFlushingsRoute,
    ApiEnv
  > = async (c) => {
    const params = c.req.valid("param")
    const { limit, offset } = c.req.valid("query")
    const flushings = await listDrainageFlushings.run(operationContext(c, fdm, services), params)
    return c.json(paginatedResponse(flushings, limit, offset), 200)
  }

  const createDrainageFlushingHandler: RouteHandler<
    typeof createDrainageFlushingRoute,
    ApiEnv
  > = async (c) => {
    const params = c.req.valid("param")
    const body = c.req.valid("json")
    const flushing = await createDrainageFlushing.run(operationContext(c, fdm, services), {
      ...params,
      ...body,
    })
    return c.json(flushing, 201)
  }

  const updateDrainageFlushingHandler: RouteHandler<
    typeof updateDrainageFlushingRoute,
    ApiEnv
  > = async (c) => {
    const params = c.req.valid("param")
    const body = c.req.valid("json")
    const flushing = await updateDrainageFlushing.run(operationContext(c, fdm, services), {
      ...params,
      ...body,
    })
    return c.json(flushing, 200)
  }

  const deleteDrainageFlushingHandler: RouteHandler<
    typeof deleteDrainageFlushingRoute,
    ApiEnv
  > = async (c) => {
    const params = c.req.valid("param")
    await deleteDrainageFlushing.run(operationContext(c, fdm, services), params)
    return c.newResponse(null, 204)
  }

  const listSubpolderStatusesHandler: RouteHandler<
    typeof listSubpolderStatusesRoute,
    ApiEnv
  > = async (c) => {
    const params = c.req.valid("param")
    const { limit, offset, ...timeframe } = c.req.valid("query")
    const statuses = await listSubpolderStatuses.run(operationContext(c, fdm, services), {
      ...params,
      ...timeframe,
    })
    return c.json(paginatedResponse(statuses, limit, offset), 200)
  }

  const createSubpolderStatusHandler: RouteHandler<
    typeof createSubpolderStatusRoute,
    ApiEnv
  > = async (c) => {
    const params = c.req.valid("param")
    const body = c.req.valid("json")
    const status = await createSubpolderStatus.run(operationContext(c, fdm, services), {
      ...params,
      ...body,
    })
    return c.json(status, 201)
  }

  const updateSubpolderStatusHandler: RouteHandler<
    typeof updateSubpolderStatusRoute,
    ApiEnv
  > = async (c) => {
    const params = c.req.valid("param")
    const body = c.req.valid("json")
    const status = await updateSubpolderStatus.run(operationContext(c, fdm, services), {
      ...params,
      ...body,
    })
    return c.json(status, 200)
  }

  const deleteSubpolderStatusHandler: RouteHandler<
    typeof deleteSubpolderStatusRoute,
    ApiEnv
  > = async (c) => {
    const params = c.req.valid("param")
    await deleteSubpolderStatus.run(operationContext(c, fdm, services), params)
    return c.newResponse(null, 204)
  }

  app.openapi(listFieldDrainagesRoute, listFieldDrainagesHandler)
  app.openapi(createDrainageRoute, createDrainageHandler)
  app.openapi(listFarmDrainagesRoute, listFarmDrainagesHandler)
  app.openapi(getDrainageRoute, getDrainageHandler)
  app.openapi(updateDrainageRoute, updateDrainageHandler)
  app.openapi(replaceDrainageRoute, replaceDrainageHandler)
  app.openapi(deleteDrainageRoute, deleteDrainageHandler)
  app.openapi(listDrainageLevelsRoute, listDrainageLevelsHandler)
  app.openapi(createDrainageLevelRoute, createDrainageLevelHandler)
  app.openapi(updateDrainageLevelRoute, updateDrainageLevelHandler)
  app.openapi(deleteDrainageLevelRoute, deleteDrainageLevelHandler)
  app.openapi(listDrainageFlushingsRoute, listDrainageFlushingsHandler)
  app.openapi(createDrainageFlushingRoute, createDrainageFlushingHandler)
  app.openapi(updateDrainageFlushingRoute, updateDrainageFlushingHandler)
  app.openapi(deleteDrainageFlushingRoute, deleteDrainageFlushingHandler)
  app.openapi(listSubpolderStatusesRoute, listSubpolderStatusesHandler)
  app.openapi(createSubpolderStatusRoute, createSubpolderStatusHandler)
  app.openapi(updateSubpolderStatusRoute, updateSubpolderStatusHandler)
  app.openapi(deleteSubpolderStatusRoute, deleteSubpolderStatusHandler)
}
