---
"@nmi-agro/fdm-core": minor
---

API keys can have a scope: read, or read and write, on all farms or on a list of farms, farm groups or organizations. The scope is stored in the `permissions` field of the key. Keys without a stored scope keep full access.

- `resolveApiKeyScope` turns the stored scope into a `CredentialScope` once per request: `write` and the lists of farm, farm group and organization IDs the key reaches, each `null` for a key without restrictions. Farm groups count with the farms that are members now, organizations with the farms shared with them and with their farm groups, both only for groups and organizations the user is a member of. Put the result in the `scope` of the audit context.
- `checkPermission` applies that scope after the principal's own role check, so a key acts with the user's own role on the farms and farm groups in scope. A denial by the scope is an ordinary permission error.
- `getFarms`, `listFarmGroups` and the other list functions return only the resources within the scope. A key restricted to organizations reaches those organizations, such as their farm groups, data requests and the farms of `getFarmIdsOfOrganization`; a key restricted to farm groups reaches those groups. A restricted key cannot create farms, use invitations or reach other organizations, and a read-only key cannot change organization data. A farm group created during a request is in scope for the rest of that request.
- The audit log has a new column `denied_by`, set to `scope` for denials by the key scope.
- New exports: `parseApiKeyScope`, `buildApiKeyPermissions`, `resolveApiKeyScope` and the types `ApiKeyScope` and `CredentialScope`.
- New `getOrganizations`, which lists the organizations of a user with the user's roles in each, and `getFarmGroups`, which lists the farm groups a user can read across all organizations.
