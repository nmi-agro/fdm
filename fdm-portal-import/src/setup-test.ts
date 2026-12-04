import type { TestProject } from "vitest/node"
import { runMigration } from "@nmi-agro/fdm-core"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import postgres from "postgres"

let migrationsRun = false
let client: ReturnType<typeof postgres>

/**
 * Initializes the database connection for the testing environment.
 *
 * This asynchronous function validates that all required PostgreSQL environment variables
 * are present and correctly formatted.
 *
 * @param project - The testing project context used to supply the database connection details.
 *
 * @throws {Error} If any required environment variable is missing, if the POSTGRES_PORT is invalid,
 * or if database server creation/migration fails.
 *
 * @remark Migrations are only executed once per testing session.
 */
export default async function setup(project: TestProject) {
  const requiredEnvVars = [
    "POSTGRES_HOST",
    "POSTGRES_PORT",
    "POSTGRES_USER",
    "POSTGRES_PASSWORD",
    "POSTGRES_DB",
  ]
  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      throw new Error(`Missing required environment variable: ${envVar}`)
    }
  }

  const host = String(process.env.POSTGRES_HOST)
  const port = Number(process.env.POSTGRES_PORT)
  if (Number.isNaN(port)) {
    throw new Error("POSTGRES_PORT must be a valid number")
  }
  const user = String(process.env.POSTGRES_USER)
  const password = String(process.env.POSTGRES_PASSWORD)
  const database = String(process.env.POSTGRES_DB)
  const migrationsFolderPath = "node_modules/@nmi-agro/fdm-core/dist/db/migrations"

  client = postgres({
    host,
    port,
    user,
    password,
    database,
    max: 1,
  })

  if (!migrationsRun) {
    if (!existsSync(migrationsFolderPath)) {
      throw new Error(`Migrations folder not found: ${migrationsFolderPath}`)
    }
    await runMigration(client, migrationsFolderPath)
    // `runMigration` logs a failed migration instead of throwing, so check that every migration of
    // the journal was applied.
    const journal = JSON.parse(
      readFileSync(join(migrationsFolderPath, "meta", "_journal.json"), "utf8"),
    ) as { entries: unknown[] }
    const [{ applied }] = await client<{ applied: number }[]>`
      select count(*)::int as applied from "fdm-migrations"."__drizzle_migrations"`
    if (applied < journal.entries.length) {
      throw new Error(
        `Migration failed: ${applied} of ${journal.entries.length} migrations were applied`,
      )
    }
    migrationsRun = true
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

export async function teardown() {
  await client.end()
}
