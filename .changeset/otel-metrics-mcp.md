---
"@nmi-agro/fdm-mcp": minor
---

The MCP server can send OpenTelemetry metrics to the sink set in `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`, including the duration of each tool call per tool and outcome (`fdm.tool.duration`), rate-limited calls included.
