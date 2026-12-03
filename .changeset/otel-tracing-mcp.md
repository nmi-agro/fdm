---
"@nmi-agro/fdm-mcp": minor
---

The MCP server can send OpenTelemetry traces over OTLP/HTTP (protobuf) to the sink set in `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`. Each request gets one trace with the tool, its outcome, the operation and its database queries. Buffered spans are sent on shutdown.
