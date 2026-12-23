import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import type { FdmServerType } from "./fdm-server.types"
import * as schema from "./db/schema"
import { handleError } from "./error"

/** Seconds after which an unused connection in the pool is closed. */
const IDLE_TIMEOUT_SECONDS = 30

/** Connections in the pool when no valid size is given. */
const DEFAULT_POOL_MAX = 40

/**
 * Creates the database client of a service: a connection pool to PostgreSQL with the FDM schema.
 *
 * Each instance of a service has its own pool, so the pool size times the number of instances of
 * every service that shares the database must stay below its `max_connections`. Connections that
 * are not used for 30 seconds are closed, so a quiet instance holds few.
 *
 * @param host - Host of the database server.
 * @param port - Port of the database server.
 * @param user - Database user.
 * @param password - Password of the user, or a function that returns it.
 * @param database - Name of the database.
 * @param max - Maximum number of connections in the pool: a positive whole number. Missing or
 *   invalid values (zero, negative, fractional, `NaN`) use the default of 40.
 * @returns The database client.
 */
export function createFdmServer(
  host: string | undefined,
  port: number | undefined,
  user: string | undefined,
  password: string | (() => string | Promise<string>) | undefined,
  database: string | undefined,
  max?: number,
): FdmServerType {
  try {
    const client = postgres({
      user: user,
      password: password,
      host: host,
      port: port,
      database: database,
      max: max !== undefined && Number.isInteger(max) && max > 0 ? max : DEFAULT_POOL_MAX,
      idle_timeout: IDLE_TIMEOUT_SECONDS,
    })
    // Create drizzle instance
    const db = drizzle(client, {
      logger: false,
      schema: schema,
    })

    return db
  } catch (err) {
    throw handleError(err, "Exception for createFdmServer")
  }
}
