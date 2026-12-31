---
title: Authorization
---

Authorization is the process of determining what actions a user is allowed to perform. The Farm Data Model (FDM) provides a resource-based permission model that allows you to control access to your data.

## The Permission Model

FDM's permission model is based on a combination of **resources**, **roles**, and **actions**.

- **Resources:** The main entities in FDM — `farm`, `field`, `cultivation`, `fertilizer_application`, `cropprotection_application`, `soil_analysis`, `harvesting`, `organization`, and `user`.
- **Roles:** Collections of permissions assigned to a principal for a specific resource:
  - `owner` — Full control (read, write, list, share).
  - `advisor` — Can view and edit (read, write, list), but cannot share.
  - `researcher` — Read-only access.
  - `recipient` — Reads one shared report and nothing else (see [Shared reports](#shared-reports)).
- **Actions:** `read`, `write`, `list`, and `share`.

### Role–Action Matrix

| Resource                   | owner                        | advisor           | researcher |
| -------------------------- | ---------------------------- | ----------------- | ---------- |
| farm                       | read, write, list, **share** | read, write, list | read       |
| field                      | read, write, list, **share** | read, write, list | read       |
| cultivation                | read, write, list, **share** | read, write, list | read       |
| harvesting                 | read, write, list, **share** | read, write, list | read       |
| soil_analysis              | read, write, list, **share** | read, write, list | read       |
| fertilizer_application     | read, write, list, **share** | read, write, list | read       |
| cropprotection_application | read, write, list, **share** | read, write, list | read       |
| report                     | read, write, list, **share** | read, write, list | read       |

The `recipient` role only exists on a report and only allows `read`.

## How Access Control is Handled

Access control is handled by the `fdm-authz` schema, which contains three main tables:

- **`role`** — Stores active role assignments. Each row links a `principal_id` to a `resource` and `resource_id` with a specific role.
- **`invitation`** — Stores pending (and historical) invitations to access a resource (see [Invitations](#invitations) below).
- **`audit`** — An audit trail of all authorization checks, recording who attempted what action on which resource and whether it was allowed or denied.

### Resource Hierarchy

Permissions are inherited through the resource hierarchy. A role granted on a parent resource also covers all child resources:

```text
farm
 └── field
      ├── cultivation
      ├── harvesting
      ├── fertilizer_application
      ├── cropprotection_application
      └── soil_analysis
```

When `checkPermission` is called, it constructs the full chain from the target resource up to `farm` and checks whether the principal holds a qualifying role on **any** resource in that chain. This means an `advisor` on a `farm` automatically has `write` access to all fields and cultivations within that farm.

### Shared reports

Roles are normally granted on a top-level resource such as a farm. Shared reports are the one exception: submitting a report for a data request (`submitReport`, see [Data requests](./11-organizations.md#data-requests)) grants the organization the `recipient` role on the `report` resource itself, together with a `report_sharing` record, in one transaction. A farm cannot share a report outside a data request, so an organization only receives reports it asked for. Because the chain of a report is `farm → report`, that role opens this report and nothing else: reading the farm, its fields or its other reports checks a chain without the report and is denied. `getReport` never returns the input a report was calculated from, so a recipient sees the content (PDF and JSON), the farm name and the farm ID only.

- Only a principal with `share` on the farm (the owner) can submit. Members of the organization inherit the role, as with farm roles.
- `withdrawReport` revokes the role and records a `report_unsharing` with reason `withdrawn`. Submitting a newer report of the same type and year ends the earlier sharing with reason `replaced`; an organization holds one current report per farm, type and year, and an older report is never shared in place of a newer one.
- The sharing functions take the farm lock and check `share` on the report before they read it, so a principal without access cannot tell whether a report exists. A sharing with an organization that no longer exists does not count.
- `removeReport` refuses a report that is shared now.
- `grantRole` refuses the `recipient` role on any resource other than a report.
- Every sharing is linked to its data request. After the end date of access of the request, `getReport` and the lists of sharings end the sharing with reason `expired` before they check access, so the organization can no longer read it.
- When an organization is deleted, its roles are revoked (marked `deleted`, not removed), so a deleted organization keeps no access. An organization that is the only owner of a farm cannot be deleted until the farm has another owner.

The decision is recorded in `docs/adr/0001-roles-on-shared-reports.md` in the repository.

## Invitations

Rather than granting roles directly, FDM uses an **invitation system** to share access. This allows the recipient to explicitly accept or decline before any role is active.

### How It Works

1. **Create** — An actor with `share` permission calls a function like `grantRoleToFarm`, which internally calls `createInvitation`. A pending invitation record is created in the `invitation` table with a 7-day expiry.
2. **Notify** — The inviter can send an email to the recipient. In `fdm-app`, the `renderFarmInvitationEmail` and `sendEmail` helpers are available for this purpose.
3. **Accept or decline** — The recipient calls `acceptInvitation` or `declineInvitation`. On acceptance, `grantRole` is called and the role becomes active.

An organization can limit which farm roles it accepts. Creating, accepting or changing a farm role that the target organization does not accept fails; see [Accepted farm roles](./11-organizations.md#accepted-farm-roles).

### Email vs. Principal Targets

Invitations support two target types:

- **Principal-targeted** — The target is an existing user or organization (looked up by username or email). The `target_principal_id` column is set.
- **Email-targeted** — The target is an email address that has no account yet. The `target_email` column is set. When the user later signs up and verifies their email, `autoAcceptInvitationsForNewUser` is called automatically to claim any pending invitations.

### The `invitation` Table

The full column reference for the `invitation` table is documented in the [Database Schema](./01-database-schema.md#fdm-authz-schema-authorization).

### Invitation API

| Function                                                                           | Description                                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `createInvitation(fdm, resource, resource_id, inviter_id, target, role, expires?)` | Creates a pending invitation; `expires` defaults to 7 days from now |
| `acceptInvitation(fdm, invitation_id, user_id)`                                    | Accepts and activates the role                                      |
| `declineInvitation(fdm, invitation_id, user_id)`                                   | Declines the invitation                                             |
| `listPendingInvitationsForPrincipal(fdm, user_id)`                                 | Lists all pending invitations for a user                            |
| `autoAcceptInvitationsForNewUser(fdm, email, user_id)`                             | Auto-accepts email-targeted invitations after email verification    |

For farm-specific helpers that add permission checks, see `grantRoleToFarm`, `listPendingInvitationsForFarm`, and `listPendingInvitationsForUser` in the farm API.
