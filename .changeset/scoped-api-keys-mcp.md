---
"@nmi-agro/fdm-mcp": patch
---

The scope of the API key applies to tool calls: a read-only key or a key restricted to farms or organizations gets an error result for tools outside its scope, and list tools that filter by scope, such as `list_farms`, return only what is in scope; `list_farm_groups` returns the error result for an organization outside the scope. Read tools keep working with a read-only key, because the method check of the REST API is turned off for MCP requests.
