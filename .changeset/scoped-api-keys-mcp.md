---
"@nmi-agro/fdm-mcp": patch
---

The scope of the API key applies to tool calls: a read-only key or a key restricted to farms, farm groups or organizations gets a permission error for tools outside its scope, and list tools return only what is in scope. Read tools keep working with a read-only key, because the method check of the REST API is turned off for MCP requests.
