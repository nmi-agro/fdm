import type { z } from "@hono/zod-openapi"
import type { FdmType } from "@nmi-agro/fdm-core"
import {
  ATTR,
  createHistogram,
  errorTypeOf,
  getTracer,
  outcomeOfStatus,
  principalAttributes,
  REQUEST_DURATION_BUCKETS,
  recordError,
  setRequestAttributes,
} from "@nmi-agro/fdm-otel"
import type { RateBucket } from "../rate-limit"
import type { ApiPrincipalContext } from "../types"
import { errorStatus } from "../error"

/**
 * Duration of operations, per operation and outcome, in fdm-api and in the fdm-mcp tools that run
 * them; also of calls whose trace is not sampled.
 */
const operationDuration = createHistogram("fdm.operation.duration", {
  description: "Duration of fdm-api operations",
  unit: "s",
  buckets: REQUEST_DURATION_BUCKETS,
})

/**
 * Everything an operation needs to run on behalf of an authenticated principal.
 *
 * @typeParam S - The services the operation calls. Each domain declares a narrow interface; the
 * full `FdmApiServices` object satisfies all of them.
 */
export interface OperationContext<S = unknown> {
  /** Database used by the services. Mutations that need atomicity start a transaction on it. */
  fdm: FdmType
  /** Data-access functions, injectable so tests run without a database. */
  services: S
  /** The authenticated principal; `effectivePrincipalId` is passed to every service call. */
  principal: ApiPrincipalContext
}

/**
 * What an operation does to data. Clients use it to decide whether to ask the user for
 * confirmation; the MCP server derives its tool annotations from it.
 *
 * - `read`: returns data and changes nothing.
 * - `create`: adds a new record.
 * - `update`: changes an existing record. Repeating the same update gives the same result.
 * - `delete`: removes a record permanently.
 */
export type OperationKind = "read" | "create" | "update" | "delete"

/**
 * A single API operation, shared by the REST handlers and the MCP tools.
 *
 * An operation holds the input and output schemas, the rate-limit bucket and the logic of one
 * endpoint: the service calls, the `ApiError`s for missing resources or invalid input, and the
 * serialisation of the result. Transport concerns stay in the caller: REST adds status codes,
 * headers and `limit`/`offset` pagination, and MCP adds cursors and tool results.
 *
 * @typeParam I - Zod schema of the input: path parameters, query parameters and body fields in one object.
 * @typeParam O - Zod schema of the output. List operations return the full array.
 * @typeParam S - The services the operation calls.
 */
export interface Operation<I extends z.ZodType, O extends z.ZodType, S = unknown> {
  /** Stable camelCase name, also used as the `operationId` of the REST route. */
  name: string
  /** What the operation does to data. */
  kind: OperationKind
  /** Rate-limit bucket that a call counts in. */
  bucket: RateBucket
  /** Whether the operation calls an external service (the NMI API). */
  external?: boolean
  /** Schema of the input object. */
  input: I
  /** Schema of the result. */
  output: O
  /**
   * Runs the operation. The input is expected to be validated against `input` already.
   *
   * @throws {ApiError} When a resource is missing or the input is not acceptable.
   */
  run: (ctx: OperationContext<S>, input: z.infer<I>) => Promise<z.infer<O>>
}

/**
 * Declares an operation with full type inference for its input, output and services.
 *
 * `run` is wrapped in an OpenTelemetry span named `operation <name>`, with the operation, the
 * channel (`api` or `mcp`), the principal, the farm (when the input has `b_id_farm`) and the
 * outcome. The operation and farm are also set on the request span, which gets its outcome from
 * the response status (see `requestTelemetry`). Only these
 * attributes are recorded, never the input or the result. While tracing is off, the span is a
 * no-op.
 *
 * Each run also records the metric `fdm.operation.duration` with the operation and outcome only:
 * no principal or farm.
 *
 * @param operation - The operation definition.
 * @returns The definition, typed, with a traced `run`.
 * @example
 * ```ts
 * export const getFarm = defineOperation({
 *   name: "getFarm",
 *   kind: "read",
 *   bucket: "general",
 *   input: z.object({ b_id_farm: FarmIdSchema }),
 *   output: FarmSchema,
 *   run: async ({ fdm, services, principal }, { b_id_farm }) => { ... },
 * })
 * ```
 */
export function defineOperation<I extends z.ZodType, O extends z.ZodType, S>(
  operation: Operation<I, O, S>,
): Operation<I, O, S> {
  const { name, run } = operation
  return {
    ...operation,
    run: (ctx, input) => {
      const farmId = (input as { b_id_farm?: unknown } | undefined)?.b_id_farm
      const b_id_farm = typeof farmId === "string" ? farmId : undefined
      setRequestAttributes({ [ATTR.OPERATION]: name, [ATTR.FARM_ID]: b_id_farm })
      return getTracer().startActiveSpan(
        `operation ${name}`,
        {
          attributes: {
            [ATTR.OPERATION]: name,
            [ATTR.CHANNEL]: ctx.principal.channel,
            ...principalAttributes(ctx.principal.userId),
            [ATTR.FARM_ID]: b_id_farm,
          },
        },
        async (span) => {
          const started = performance.now()
          const recordOutcome = (outcome: string, errorType?: string) =>
            operationDuration.record((performance.now() - started) / 1000, {
              [ATTR.OPERATION]: name,
              [ATTR.OUTCOME]: outcome,
              "error.type": errorType,
            })
          try {
            const result = await run(ctx, input)
            span.setAttribute(ATTR.OUTCOME, "ok")
            recordOutcome("ok")
            return result
          } catch (error) {
            // A client error such as a missing farm or a permission denial is an outcome, not a
            // failure of the service. The status is the one the response gets.
            const status = errorStatus(error)
            span.setAttribute(ATTR.OUTCOME, outcomeOfStatus(status))
            if (status >= 500) recordError(span, error)
            else span.setAttribute("http.response.status_code", status)
            recordOutcome(outcomeOfStatus(status), status >= 500 ? errorTypeOf(error) : undefined)
            throw error
          } finally {
            span.end()
          }
        },
      )
    },
  }
}
