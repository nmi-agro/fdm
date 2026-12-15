import type { FdmAuth, FdmType } from "@nmi-agro/fdm-core"
import { OpenAPIHono } from "@hono/zod-openapi"
import { Scalar } from "@scalar/hono-api-reference"
import { cors } from "hono/cors"
import { readFileSync } from "node:fs"
import type { FdmApiConfig, FdmApiServices } from "./index"
import type { ApiEnv } from "./types"
import { createApiKeyAuth } from "./auth"
import { createErrorHandler, createNotFoundHandler } from "./error"
import { createPathExistenceGuard, requestGuard } from "./guards"
import { registerAggregationRoutes } from "./routes/aggregations"
import { registerCalculationRoutes } from "./routes/calculations"
import { registerCatalogueRoutes } from "./routes/catalogues"
import { registerCultivationRoutes } from "./routes/cultivations"
import { registerDerogationRoutes } from "./routes/derogations"
import { registerFarmGroupRoutes } from "./routes/farm-groups"
import { registerFarmRoutes } from "./routes/farms"
import { registerFertilizerApplicationRoutes } from "./routes/fertilizer-applications"
import { registerFertilizerRoutes } from "./routes/fertilizers"
import { registerFieldImportRoutes } from "./routes/field-import"
import { registerFieldRoutes } from "./routes/fields"
import { registerGrazingIntentionRoutes } from "./routes/grazing-intentions"
import { registerHarvestRoutes } from "./routes/harvests"
import { registerIndicatorRoutes } from "./routes/indicators"
import { registerInvitationRoutes } from "./routes/invitations"
import { registerMeasureRoutes } from "./routes/measures"
import { registerOrganicCertificationRoutes } from "./routes/organic-certifications"
import { registerReportRoutes } from "./routes/reports"
import { registerSoilAnalysisRoutes } from "./routes/soil-analyses"
import { registerSoilAnalysisImportRoutes } from "./routes/soil-analysis-import"
import { registerSoilImageRoutes } from "./routes/soil-images"
import { requestTelemetry } from "./telemetry"

/**
 * Reads the API changelog (markdown) that is shown as a separate page in the API reference.
 *
 * The file sits next to this module in `src` and is copied to `dist` during the build.
 * A missing file must never break the documentation, so it falls back to an empty text.
 */
function readChangelog(): string {
  try {
    return readFileSync(new URL("./changelog.md", import.meta.url), "utf8")
  } catch {
    return ""
  }
}

/**
 * Builds the OpenAPI-enabled Hono application that serves the FDM API.
 *
 * @param fdm - Database and service context used by route handlers and rate limiting.
 * @param auth - Authentication service used to verify API keys on incoming requests.
 * @param config - Public API configuration, including display metadata and the base path.
 * @param services - Farm and field service implementations used by the registered routes.
 * @returns An `OpenAPIHono` application configured with middleware, routes, OpenAPI metadata, and the Scalar docs UI.
 * @example
 * ```ts
 * const app = buildApp(fdm, auth, config, services)
 * ```
 */
export function buildApp(
  fdm: FdmType,
  auth: FdmAuth,
  config: FdmApiConfig,
  services: FdmApiServices,
): OpenAPIHono<ApiEnv> {
  const { appName, appUrl, basePath = "/", allowedOrigins } = config
  const pathPrefix = basePath === "/" ? "" : basePath

  const app = new OpenAPIHono<ApiEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return c.json(
          {
            type: `${appUrl}/problems/validation-failed`,
            title: "Validation Failed",
            status: 400,
            detail: "One or more fields failed validation.",
            instance: c.req.path,
            errors: result.error.issues,
          },
          400,
          { "content-type": "application/problem+json" },
        )
      }
    },
  }).basePath(basePath)

  app.onError(createErrorHandler(appUrl))
  app.notFound(createNotFoundHandler(appUrl))

  app.use("*", ...requestTelemetry())
  app.use(
    "*",
    cors({
      origin: allowedOrigins && allowedOrigins.length > 0 ? allowedOrigins : "*",
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-API-Key"],
      exposeHeaders: ["X-RateLimit-Limit", "X-RateLimit-Remaining", "Content-Disposition"],
      maxAge: 86400,
    }),
  )

  app.use("*", requestGuard)
  app.use("*", createPathExistenceGuard(appUrl))
  app.use(
    "*",
    createApiKeyAuth(
      auth,
      [
        `${pathPrefix}/docs`,
        `${pathPrefix}/openapi.json`,
        `${pathPrefix}/health`,
        `${pathPrefix}/`,
      ],
      { fdm },
    ),
  )

  app.get("/", (c) => c.redirect(`${pathPrefix}/docs`, 302))
  // Liveness check for container healthchecks. It needs no API key and does not touch the
  // database, and it is not part of the OpenAPI document.
  app.get("/health", (c) => c.json({ status: "ok" }))

  registerFarmRoutes(app, fdm, services)
  registerFarmGroupRoutes(app, fdm, services)
  registerFieldRoutes(app, fdm, services)
  registerCalculationRoutes(app, fdm, services)
  registerCatalogueRoutes(app, fdm, services)
  registerCultivationRoutes(app, fdm, services)
  registerHarvestRoutes(app, fdm, services)
  registerFertilizerRoutes(app, fdm, services)
  registerFertilizerApplicationRoutes(app, fdm, services)
  registerMeasureRoutes(app, fdm, services)
  registerIndicatorRoutes(app, fdm, services)
  registerOrganicCertificationRoutes(app, fdm, services)
  registerDerogationRoutes(app, fdm, services)
  registerGrazingIntentionRoutes(app, fdm, services)
  registerSoilAnalysisRoutes(app, fdm, services)
  registerSoilAnalysisImportRoutes(app, fdm, services)
  registerInvitationRoutes(app, fdm, services)
  registerSoilImageRoutes(app, fdm, services)
  registerFieldImportRoutes(app, fdm, services)
  registerReportRoutes(app, fdm, services)
  registerAggregationRoutes(app, fdm, services)

  // Security schemes
  app.openAPIRegistry.registerComponent("securitySchemes", "ApiKeyHeader", {
    type: "apiKey",
    in: "header",
    name: "X-API-Key",
    description: "User-owned API key in the X-API-Key header.",
  })
  app.openAPIRegistry.registerComponent("securitySchemes", "BearerAuth", {
    type: "http",
    scheme: "bearer",
    description: "User-owned API key as a Bearer token.",
  })

  // OpenAPI document
  app.doc("/openapi.json", {
    openapi: "3.1.0",
    info: {
      title: `${appName} REST API`,
      version: "0",
      description: `The **${appName} REST API** gives developers programmatic access to every object in the Farm Data Model — farms, fields, cultivations, harvests, fertilizers, soil analyses, and more — plus agronomic calculations such as nitrogen and organic-matter balances and fertilization norms.

## What you can do

| Domain | Operations |
|--------|-----------|
| **Farms** | Create, read, update, delete |
| **Fields** | Create with GeoJSON geometry, read, update, delete |
| **Cultivations** | Manage crop plans per field |
| **Harvests** | Track yield per cultivation |
| **Fertilizers** | Custom fertilizers and catalogue look-ups |
| **Fertilizer applications** | Record, update, and delete applications per field |
| **Soil analyses** | Upload and query lab results |
| **Measures** | Record agronomic measures and list the measure options of a field with applicability, predicted impacts and recommendations |
| **Indicators** | Indicator and aggregation scores per field and area-weighted per farm |
| **Organic certifications** | Register and verify certification periods |
| **Derogations** | Manage regulatory derogations |
| **Grazing intentions** | Set and query yearly grazing plans |
| **Farm groups** | Organize the farms of an organization into groups |
| **Calculations** | Nitrogen balance, organic-matter balance, fertilization norms, NPK dose |

## Changelog

Recent additions are listed under **Changelog** in the navigation.

## Authentication

All endpoints require a user-owned API key. Obtain one in **${appName} → Settings → API Keys**.

Send the key with every request:

\`\`\`http
X-API-Key: fdm_your_api_key
\`\`\`

Or as a Bearer token:

\`\`\`http
Authorization: Bearer fdm_your_api_key
\`\`\`

### Key scopes

A key acts on behalf of the user who created it, within its scope. The user chooses the scope when creating the key and can change it later in the app; a change applies from the next request.

| Scope | Choices |
|-------|---------|
| **Actions** | Read only (only \`GET\` requests), or read and write |
| **Resources** | All farms of the user; a list of farms (and their fields, cultivations, harvests, applications, soil analyses and calculations); or a list of organizations (the farms shared with those organizations, including farms shared later, and their farm groups) |

A key never grants more than its user has: if the user loses access to a farm or leaves an organization, the key loses it too. A key restricted to organizations acts with the role of the organization, also on farms where the user has a higher role of their own. Keys restricted to farms or organizations cannot create farms or use invitations, and keys restricted to farms cannot use farm groups.

A request outside the scope returns \`403\` with problem type \`insufficient-scope\`, whether or not the resource exists, so a restricted key learns nothing about resources outside its scope. Within the scope, a resource the user cannot access, or that does not exist, returns \`403\` with problem type \`forbidden\`. List endpoints that filter by scope, such as \`GET /farms\`, return only what is in scope. \`GET /organizations/{organization_id}/farm-groups\` does not filter: a key restricted to farms, or to other organizations, gets \`403\` \`insufficient-scope\`.

## Date format

All date fields use **YYYY-MM-DD** (e.g. \`2024-03-15\`). Time-of-day and timezone are not required.

## Errors

All errors follow [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457) with \`Content-Type: application/problem+json\`.`,
    },
    security: [{ ApiKeyHeader: [] }, { BearerAuth: [] }],
    tags: [
      // First in the list, so the sidebar shows it directly below the introduction.
      { name: "Changelog", description: readChangelog() },
      { name: "Farms", description: "Manage farms" },
      {
        name: "Farm Access",
        description:
          "Share a farm with users and organizations, change their roles and revoke access",
      },
      {
        name: "Invitations",
        description: "Accept or decline farm invitations for the authenticated user",
      },
      { name: "Fields", description: "Manage fields within farms" },
      {
        name: "Field Import",
        description:
          "Import fields from an RVO Mijn Percelen shapefile export in two steps: compare, then apply",
      },
      {
        name: "Cultivations",
        description: "Manage cultivations on fields",
      },
      {
        name: "Harvests",
        description: "Manage harvests on cultivations",
      },
      {
        name: "Fertilizers",
        description: "Manage farm fertilizers and fertilizer catalogue entries",
      },
      {
        name: "Fertilizer Applications",
        description: "Manage fertilizer applications on fields",
      },
      {
        name: "Measures",
        description:
          "Manage measures on fields. `GET /fields/{b_id}/measures/catalogue` lists the measure options of a field with applicability, predicted impacts and recommendations.",
      },
      {
        name: "Indicators",
        description:
          "Indicator and aggregation scores for fields and farms. These endpoints are new and require the `year` query parameter.",
      },
      {
        name: "Organic Certifications",
        description: "Manage farm organic certifications",
      },
      { name: "Derogations", description: "Manage farm derogations" },
      {
        name: "Grazing Intentions",
        description: "Manage yearly grazing intentions for farms",
      },
      {
        name: "Soil Analyses",
        description: "Manage soil analyses on fields",
      },
      {
        name: "Soil Images",
        description: "Photos and annotations of a soil condition score (BCS) assessment",
      },
      {
        name: "Catalogues",
        description: "Access the cultivation, fertilizer, and field measure catalogues",
      },
      {
        name: "Organizations",
        description:
          "Balances, indicators and measures of all farms of an organization, in total and per farm",
      },
      {
        name: "Farm Groups",
        description: "Manage groups of farms within an organization",
      },
      { name: "Calculations", description: "Run agronomic calculations" },
      {
        name: "Reports",
        description:
          "Generate and download yearly reports of a farm, such as the fertilizer plan (bemestingsplan), as PDF and JSON",
      },
    ],
  })

  // Scalar UI
  app.get(
    "/docs",
    Scalar({
      pageTitle: `${appName} REST API`,
      url: `${pathPrefix}/openapi.json`,
      theme: "saturn",
      layout: "modern",
    }),
  )

  return app
}
