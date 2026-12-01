import type { TestProject } from "vitest/node"
import { fdmSchema, runMigration, syncCatalogues } from "@nmi-agro/fdm-core"
import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"

const REQUIRED = [
  "POSTGRES_HOST",
  "POSTGRES_PORT",
  "POSTGRES_USER",
  "POSTGRES_PASSWORD",
  "POSTGRES_DB",
] as const

/**
 * Prepares the test database of the `db` project once per run: runs the migrations of fdm-core
 * and syncs the catalogues, and passes the connection details to the tests.
 *
 * @param project - The test project, which provides the connection details to the tests.
 * @throws When a `POSTGRES_*` variable is missing.
 */
export default async function setup(project: TestProject): Promise<void> {
  const missing = REQUIRED.filter((name) => !process.env[name])
  if (missing.length > 0) {
    throw new Error(
      `The db tests of fdm-reports need a PostGIS test database. Set ${missing.join(", ")}, for example in fdm-reports/.env (see .env.example).`,
    )
  }
  const host = String(process.env.POSTGRES_HOST)
  const port = Number(process.env.POSTGRES_PORT)
  if (Number.isNaN(port)) {
    throw new Error("POSTGRES_PORT must be a valid number")
  }
  const user = String(process.env.POSTGRES_USER)
  const password = String(process.env.POSTGRES_PASSWORD)
  const database = String(process.env.POSTGRES_DB)

  const client = postgres({ host, port, user, password, database, max: 1, onnotice: () => {} })
  try {
    await runMigration(client)
    await syncCatalogues(drizzle(client, { logger: false, schema: fdmSchema }), {})
  } finally {
    await client.end()
  }

  project.provide("host", host)
  project.provide("port", port)
  project.provide("user", user)
  project.provide("password", password)
  project.provide("database", database)
}

declare module "vitest" {
  export interface ProvidedContext {
    host: string
    port: number
    user: string
    password: string
    database: string
  }
}
