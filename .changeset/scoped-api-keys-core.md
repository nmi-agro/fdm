---
"@nmi-agro/fdm-core": minor
---

API keys can have a scope: the actions they may perform (`read`, `write`, `share`) and the resources they may reach (all, a list of farms, or a list of organizations). The scope is stored in the `permissions` field of the key. Keys without a stored scope keep full access.

- `checkPermission` reads the scope of the key that made the request, through the `credential_id` of the audit context (channels `api` and `mcp`), and applies it before the principal's own role check, from the key alone: a request outside the scope is denied with `SCOPE_DENIED` ("Credential scope does not permit this action") whether or not the resource exists, so a restricted key cannot probe for resources outside its scope. Within the scope, the usual permission error applies. A key restricted to organizations acts with the role of those organizations only. The farm group functions check the scope before the membership of the organization.
- `getFarms` and the other functions that authorize in SQL return only the resources within the scope. `addFarm`, the farm group functions and the invitation functions refuse keys whose scope does not reach them.
- The audit log has a new column `denied_by`, set to `scope` for denials by the key scope.
- New exports: `parseApiKeyScope`, `buildApiKeyPermissions`, `isScopeDenied`, `SCOPE_DENIED`, `API_KEY_SCOPE_ALL_ACTIONS`, `recordScopeDenial` (for services that reject a request by the key scope before fdm-core sees it) and the types `ApiKeyScope` and `ApiKeyScopeAction`.
