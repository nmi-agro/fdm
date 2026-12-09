import type { CallToolResult } from "@modelcontextprotocol/server"
import { classifyError, consumeRateLimit } from "@nmi-agro/fdm-api"
import {
  ATTR,
  createHistogram,
  errorTypeOf,
  outcomeOfStatus,
  REQUEST_DURATION_BUCKETS,
  recordError,
  type Span,
  SpanStatusCode,
  setRequestAttributes,
  withSpan,
} from "@nmi-agro/fdm-otel"
import * as Sentry from "@sentry/node"
import type { McpTool, ToolContext } from "./tools/types"
import { LOG_OPTIONS } from "./log"

/**
 * Turns a failure into a message the model can act on. Messages of known failures come from the
 * operations; unexpected failures only give an error id, never internal details.
 */
function errorMessage(err: unknown): { message: string; status: number } {
  const { status, detail, errorId } = classifyError(err, LOG_OPTIONS)
  if (status >= 500 && errorId) {
    return { status, message: `${detail} Error id: ${errorId}.` }
  }
  return { status, message: detail }
}

/** Builds an error result, which MCP clients show to the model instead of a protocol error. */
function errorResult(message: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: message }] }
}

/**
 * Runs a tool for the principal: counts the call in the tool's rate-limit bucket (shared with the
 * REST API), runs the operation and returns a structured result. Failures become a result with
 * `isError: true` and a message the model can act on, not a protocol error.
 *
 * The tool name, outcome and duration are logged and recorded in the metric `fdm.tool.duration`,
 * never the arguments or the result, because those contain farm data. An unexpected failure is logged and sent to Sentry with its error and stack
 * trace, which can contain values of the failed call.
 *
 * @param tool - The tool to run.
 * @param ctx - Database, services and principal.
 * @param args - Arguments, already validated against `tool.input`.
 * @returns The tool result.
 */
export function callTool(tool: McpTool, ctx: ToolContext, args: unknown): Promise<CallToolResult> {
  Sentry.setTag("mcp.tool", tool.name)
  setRequestAttributes({ [ATTR.TOOL]: tool.name })
  // One span per tool call; the operation it runs nests below it
  return withSpan(`tool ${tool.name}`, { [ATTR.TOOL]: tool.name, [ATTR.CHANNEL]: "mcp" }, (span) =>
    runTool(tool, ctx, args, span),
  )
}

/** Duration of tool calls, per tool and outcome; also of calls whose trace is not sampled. */
const toolDuration = createHistogram("fdm.tool.duration", {
  description: "Duration of MCP tool calls",
  unit: "s",
  buckets: REQUEST_DURATION_BUCKETS,
})

async function runTool(
  tool: McpTool,
  ctx: ToolContext,
  args: unknown,
  span: Span,
): Promise<CallToolResult> {
  const started = Date.now()
  const recordOutcome = (outcome: string, errorType?: string) =>
    toolDuration.record((Date.now() - started) / 1000, {
      [ATTR.TOOL]: tool.name,
      [ATTR.OUTCOME]: outcome,
      "error.type": errorType,
    })
  try {
    const limit = await consumeRateLimit(ctx.fdm, ctx.principal.apiKeyId, tool.bucket)
    if (!limit.allowed) {
      logOutcome(tool.name, "rate-limited", started)
      recordOutcome("rate_limited")
      span.setAttribute(ATTR.OUTCOME, "rate_limited")
      return errorResult(
        `Rate limit exceeded: at most ${limit.limit} ${tool.bucket} requests per minute for this API key. Retry after ${limit.resetIn} s.`,
      )
    }
    const result = await tool.run(ctx, args)
    // Validate against the output schema, which also drops properties the schema does not
    // declare. A mismatch is a bug in the schema or the operation: report where, never what.
    const parsed = tool.output.safeParse(result)
    if (!parsed.success) {
      // Collapse array indices, so a mismatch in every item of a list is reported once.
      const paths = [
        ...new Set(
          parsed.error.issues.map(
            (issue) =>
              issue.path.map((part) => (typeof part === "number" ? "*" : String(part))).join(".") ||
              "(root)",
          ),
        ),
      ]
      const errorId = Sentry.captureMessage(
        `MCP tool result does not match its output schema: ${tool.name} at ${paths.join(", ")}`,
        "error",
      )
      logOutcome(tool.name, `error output-schema at ${paths.join(", ")}`, started)
      recordOutcome("error", "OutputSchemaMismatch")
      span.setAttributes({ [ATTR.OUTCOME]: "error", "error.type": "OutputSchemaMismatch" })
      span.setStatus({ code: SpanStatusCode.ERROR })
      return errorResult(`An unexpected error occurred. Error id: ${errorId}.`)
    }
    const structured = parsed.data as Record<string, unknown>
    logOutcome(tool.name, "ok", started)
    recordOutcome("ok")
    span.setAttribute(ATTR.OUTCOME, "ok")
    return {
      content: [{ type: "text", text: JSON.stringify(structured) }],
      structuredContent: structured,
    }
  } catch (err) {
    const { message, status } = errorMessage(err)
    logOutcome(tool.name, `error ${status}`, started)
    recordOutcome(outcomeOfStatus(status), status >= 500 ? errorTypeOf(err) : undefined)
    span.setAttribute(ATTR.OUTCOME, outcomeOfStatus(status))
    if (status >= 500) recordError(span, err)
    return errorResult(message)
  }
}

function logOutcome(tool: string, outcome: string, started: number): void {
  console.info(`[fdm-mcp] tool=${tool} outcome="${outcome}" duration_ms=${Date.now() - started}`)
}
