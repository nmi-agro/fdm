---
"@nmi-agro/fdm-core": minor
---

API keys can have a scope: read, or read and write, on all farms or on a list of farms, farm groups or organizations. The scope is stored in the `permissions` field of the key. Keys without a stored scope keep full access.

- `resolveApiKeyScope` turns the stored scope into a `CredentialScope` (`write` and the list of farm IDs, or `null` for all farms) once per request. Farm groups count with the farms that are members now, organizations with the farms shared with them, both only for groups and organizations the user is a member of. Put the result in the `scope` of the audit context.
- `checkPermission` applies that scope after the principal's own role check, so a key acts with the user's own role on the farms in scope. A denial by the scope is an ordinary permission error.
- `getFarms` and the other functions that authorize in SQL return only the resources within the scope. A restricted key cannot create farms, use invitations or reach organization data, such as members and farm groups, and a read-only key cannot change organization data.
- The audit log has a new column `denied_by`, set to `scope` for denials by the key scope.
- New exports: `parseApiKeyScope`, `buildApiKeyPermissions`, `resolveApiKeyScope` and the types `ApiKeyScope` and `CredentialScope`.
