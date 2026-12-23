import type { Context } from "@opentelemetry/api"
import type { ReadableSpan, Span, SpanProcessor } from "@opentelemetry/sdk-trace"
import { getRequestState, type RequestState } from "./span"

/**
 * Most spans of one request that are held back at a time. A request with more spans, or one that
 * does not end, passes them on with the trace attributes known so far.
 */
const MAX_HELD_SPANS = 1000

/**
 * Returns a view of `span` with the trace attributes of its request added. The span's own
 * attributes take precedence.
 */
function withTraceAttributes(span: ReadableSpan, state: RequestState): ReadableSpan {
  if (Object.keys(state.traceAttributes).length === 0) return span
  return Object.create(span, {
    attributes: { value: { ...state.traceAttributes, ...span.attributes }, enumerable: true },
  }) as ReadableSpan
}

/**
 * A span processor that gives every span of a request the trace attributes of that request
 * (see `setRequestAttributes`), such as the PostHog distinct id and session id, and then passes
 * the span on to another processor.
 *
 * Some trace attributes are only known part-way through the request, for example the user once
 * the session has been read. So a span that ends while its request is still running is held back
 * until the request span ends, and then passed on with the attributes the request had by then.
 * A span that ends after its request is passed on at once.
 */
export class RequestAttributesSpanProcessor implements SpanProcessor {
  /** The request that each span started in, if any. */
  private readonly requestOf = new WeakMap<object, RequestState>()
  /** The spans held back per running request, keyed by the request span. */
  private readonly held = new Map<object, { state: RequestState; spans: ReadableSpan[] }>()

  /**
   * @param next - The processor that receives the spans, such as a `BatchSpanProcessor`.
   */
  constructor(private readonly next: SpanProcessor) {}

  onStart(span: Span, parentContext: Context): void {
    const state = getRequestState(parentContext)
    if (state) this.requestOf.set(span, state)
    this.next.onStart(span, parentContext)
  }

  onEnd(span: ReadableSpan): void {
    const state = this.requestOf.get(span)
    if (state?.span.isRecording()) {
      let entry = this.held.get(state.span)
      if (!entry) {
        entry = { state, spans: [] }
        this.held.set(state.span, entry)
      }
      entry.spans.push(span)
      if (entry.spans.length >= MAX_HELD_SPANS) this.release(state.span)
      return
    }
    // A request span releases the spans that ended before it
    this.release(span)
    this.next.onEnd(state ? withTraceAttributes(span, state) : span)
  }

  async forceFlush(): Promise<void> {
    this.releaseAll()
    await this.next.forceFlush()
  }

  async shutdown(): Promise<void> {
    this.releaseAll()
    await this.next.shutdown()
  }

  /** Passes on the spans held back for all running requests. */
  private releaseAll(): void {
    // Deleting the visited entry while iterating a Map is safe
    for (const requestSpan of this.held.keys()) this.release(requestSpan)
  }

  /** Passes on the spans held back for a request, with its trace attributes as known now. */
  private release(requestSpan: object): void {
    const entry = this.held.get(requestSpan)
    if (!entry) return
    this.held.delete(requestSpan)
    for (const span of entry.spans) this.next.onEnd(withTraceAttributes(span, entry.state))
  }
}
