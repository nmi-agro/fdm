---
"@nmi-agro/fdm-mcp": minor
---

The MCP server can send OpenTelemetry traces to any OTLP/HTTP sink set in `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`. Each request gets one trace with the tool, its outcome, the operation and its database queries. Buffered spans are sent on shutdown.
