import type { ExportResult } from "@opentelemetry/core"
import type { ReadableSpan, SpanExporter, TimedEvent } from "@opentelemetry/sdk-trace"
import { filterAttributes } from "./attributes"

/**
 * Returns a view of `span` with only the allowed attributes on the span and its events, and
 * without a status message. Status messages and exception messages repeat error messages, which
 * can contain values of the failed call; the type of the error stays in `error.type` and
 * `exception.type`.
 *
 * The view delegates everything else to the original span, so exporters read the same ids,
 * times, links and resource.
 *
 * @param span - A finished span.
 * @returns The span as it may leave the process.
 */
export function redactSpan(span: ReadableSpan): ReadableSpan {
  const events: TimedEvent[] = span.events.map((event) => ({
    ...event,
    attributes: event.attributes ? filterAttributes(event.attributes) : undefined,
  }))
  return Object.create(span, {
    attributes: { value: filterAttributes(span.attributes), enumerable: true },
    events: { value: events, enumerable: true },
    status: { value: { code: span.status.code }, enumerable: true },
  }) as ReadableSpan
}

/**
 * A span exporter that removes attributes outside the allowlist before it hands the spans to
 * another exporter. See {@link ALLOWED_ATTRIBUTES}.
 */
export class AllowlistSpanExporter implements SpanExporter {
  /**
   * @param exporter - The exporter that sends the redacted spans, such as an OTLP exporter.
   */
  constructor(private readonly exporter: SpanExporter) {}

  export(spans: ReadableSpan[], resultCallback: (result: ExportResult) => void): void {
    this.exporter.export(spans.map(redactSpan), resultCallback)
  }

  shutdown(): Promise<void> {
    return this.exporter.shutdown()
  }

  forceFlush(): Promise<void> {
    return this.exporter.forceFlush?.() ?? Promise.resolve()
  }
}
