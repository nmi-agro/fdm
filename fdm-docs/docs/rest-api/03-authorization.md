---
title: Authorization
sidebar_label: Authorization
sidebar_position: 3
---

# Authorization

## Effective access model

An API key acts on behalf of the user who owns it, **limited by the scope of the key** (see [Key scopes](#key-scopes)). A key without a restricted scope has the same effective FDM access as its user.

Authorization is enforced by passing the owning user's principal identifier into `fdm-core`, so the API follows the same farm, field, organization-membership, write, and delete permissions as the web application. `fdm-core` reads the scope from the key itself and applies it on top.

| Rule                                        | Consequence                                                         |
| ------------------------------------------- | ------------------------------------------------------------------- |
| User can perform an action in the app       | Their API key can perform the corresponding API action, if in scope |
| User loses access in the app                | API key loses that access on the **next request**                   |
| Request is outside the key's scope          | API returns `403` `insufficient-scope`                              |
| Within the scope, the user cannot access it | API returns `403` `forbidden`                                       |

The scope is checked first, from the key alone. A request outside it gets `insufficient-scope` whether or not the resource exists and whether or not the user could access it, so a restricted key learns nothing about resources outside its scope. A key that reaches all resources gets `forbidden` for anything the user cannot access or that does not exist.

## Key scopes

Every key has two scopes, chosen when the key is created. The user can change them later in the app; the change applies from the next request, and the key itself stays the same:

| Scope         | Values                                                     | Keys created before scopes existed |
| ------------- | ---------------------------------------------------------- | ---------------------------------- |
| **Actions**   | `read` (only `GET` requests), or `read` and `write`        | `read`, `write` and `share`        |
| **Resources** | all resources, a list of farms, or a list of organizations | all resources                      |

The effective permission of a request is the **intersection** of the key scope and the user's current roles. A key never grants more than its user has.

- **Farms**: the listed farms and their nested resources (fields, cultivations, harvests, fertilizer applications, soil analyses, calculations). Farms the user gains later are not included. Such a key cannot create farms, use farm groups or use invitations.
- **Organizations**: only the access the user has _through_ the listed organizations, plus those organizations' farm groups. Farms shared with the organization later are included automatically; access granted directly to the user is not. The key acts with the role of the organization, also on farms where the user has a higher role of their own. Such a key cannot create farms or use invitations.
- A listed farm or organization that is deleted stays in the key but grants nothing.
- List endpoints that filter their results by scope, such as `GET /farms`, never return `403` for the scope: they return only the resources within it.
- `GET /organizations/{organization_id}/farm-groups` lists the groups of one organization and does not filter: a key restricted to farms, or to organizations that do not include this one, gets `403` `insufficient-scope`, also when the user is a member of the organization.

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

A denial by the key scope uses the problem type `insufficient-scope` instead: the request is outside what the key may do or reach. It does not say whether the resource exists, or whether a key with a wider scope would be allowed. Such denials are recorded in the audit log with `denied_by` set to `scope`.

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
