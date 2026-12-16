---
title: Authorization
sidebar_label: Authorization
sidebar_position: 3
---

# Authorization

## Effective access model

An API key acts on behalf of the user who owns it, **limited by the scope of the key** (see [Key scopes](#key-scopes)). A key without a restricted scope has the same effective FDM access as its user.

Authorization is enforced by passing the owning user's principal identifier into `fdm-core`, so the API follows the same farm, field, organization-membership, write, and delete permissions as the web application. On every request the API also resolves the scope of the key to a list of farms and passes it on; `fdm-core` applies it on top of the user's roles.

| Rule                                                 | Consequence                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------- |
| User can perform an action in the app                | Their API key can perform the corresponding API action, if in scope |
| User loses access in the app                         | API key loses that access on the **next request**                   |
| User cannot access a resource, or it is out of scope | API returns `403` `forbidden`                                       |

## Key scopes

Every key has two scopes, chosen when the key is created. The user can change them later in the app; the change applies from the next request, and the key itself stays the same:

| Scope       | Values                                                                        | Keys created before scopes existed |
| ----------- | ----------------------------------------------------------------------------- | ---------------------------------- |
| **Actions** | `read` (only `GET` requests), or `read` and `write` (including sharing farms) | `read` and `write`                 |
| **Farms**   | all farms, or a list of farms, farm groups or organizations                   | all farms                          |

The effective permission of a request is the **intersection** of the key scope and the user's current roles. A key never grants more than its user has, and on a farm in scope it acts with the user's own role.

A key restricted to a list is turned into a set of farms on every request:

- **Farms**: the listed farms and their nested resources (fields, cultivations, harvests, fertilizer applications, soil analyses, calculations). Farms the user gains later are not included.
- **Farm groups**: the farms that are members of the listed groups at the time of the request, so a farm that joins a group later is included and a farm that leaves is not. Only groups of organizations the user is a member of count.
- **Organizations**: the farms shared with the listed organizations at the time of the request, if the user is a member. Farms shared only with the user directly are not included.

A key restricted to organizations also reaches the listed organizations themselves: their farm groups (`GET /organizations/{organization_id}/farm-groups`, `/farm-groups/…`) and their aggregations. A key restricted to farm groups also reaches the listed groups and their aggregations, but not the rest of their organization. With `write`, such a key may change what it reaches, for example create a farm group in a listed organization. Creating, renaming and deleting a farm group needs a key that reaches its organization; a key restricted to farm groups can only change which farms are part of its groups. A farm a key does not reach already cannot become part of one of its groups through the key: adding the farm, or changing a period so that the farm is part of the group from now on, returns `403` `forbidden`.

A restricted key cannot create farms, use invitations or manage the members of an organization. A listed farm, group or organization that is deleted stays in the key but grants nothing. List endpoints, such as `GET /farms`, `GET /organizations` and `GET /farm-groups`, return only the resources within the scope instead of `403`. A filter on something out of scope is the exception: `GET /farms?b_id_group=…` returns `403` `forbidden` when the farm group is not in the scope of the key.

## Access paths

Access is evaluated on every request. Two paths grant access:

1. **Direct user access** — The user owns the resource (e.g., they created the farm).
2. **Organization membership** — The user is a member of an organization that has been granted a role on the resource.

The API does not construct a broad scope list of all the user's organizations. Each request is resolved to the owning user's principal identifier, and `fdm-core` applies its existing authorization logic.

## Role-based permissions

`fdm-core` defines three roles with the following permissions:

| Role         | Read | Write | List | Share |
| ------------ | ---- | ----- | ---- | ----- |
| `owner`      | ✅   | ✅    | ✅   | ✅    |
| `advisor`    | ✅   | ✅    | ✅   | ❌    |
| `researcher` | ✅   | ❌    | ❌   | ❌    |

Write operations (POST, PATCH, DELETE) require at least the `advisor` role and a key with the `write` action. Share operations (invitations) are not available through the API in the initial release.

## Permission denied response

```json title="403 response — forbidden"
{
  "type": "https://fdm.app/api/errors/forbidden",
  "title": "Forbidden",
  "status": 403,
  "detail": "The API key does not have the required access to perform this action.",
  "instance": "/api/farms/farm_abc123",
  "error_id": "IJKL-9012"
}
```

A denial by the key scope gives the same response. In the audit log it is recorded with `allowed` false and `denied_by` set to `scope`, so it can be told apart from a denial by the user's role. That holds for every refusal by the scope, including those that are not about a single resource: a write request from a read-only key (`target_resource` `request`, with the method and path as `target_resource_id`), a key whose stored scope cannot be read, and a restricted key that tries to create a farm, use invitations or reach an organization outside its scope. A request that a scope refuses is recorded after it ends, so the entry is kept even though the refused change is rolled back. If that write fails, the response stays as it was and the failure goes to error monitoring, so an entry can be missing only when the audit log itself could not be written. List endpoints that leave out what is out of scope do not count as denials and are not recorded as such.

## Membership removal

If a user's organization membership is removed, their API key loses access to resources granted through that membership on the **next request** — there is no grace period and no caching of the permission decision.

## Audit channel

Permission checks that guard an operation are recorded in the FDM audit log with the channel the request came through and, when known, the credential that authenticated it (see the limits below):

| `audit_channel` | Source                                                     | `credential_id` |
| --------------- | ---------------------------------------------------------- | --------------- |
| `app`           | the web application                                        | session id      |
| `api`           | the REST API                                               | API key id      |
| `mcp`           | the [MCP server](../mcp-server/overview) for AI assistants | API key id      |

This makes actions of an integration or an assistant distinguishable from web-application actions in reporting and compliance queries.

The coverage has limits to keep in mind for such queries:

- Checks that only decide what to show (non-strict checks, for example whether to offer an edit button) are not recorded.
- `credential_id` is empty when a check runs without an audit context, for example in a background job.
- When the web application cannot look up the session, the check is recorded with channel `app` and no `credential_id`.
