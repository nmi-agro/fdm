---
title: Organizations
---

Organizations provide a way to group and manage multiple farms and users under a single entity. This is particularly useful for large agricultural businesses, cooperatives, and other organizations that need to manage data from multiple farms.

## The Organization Schema

The organization-related tables are part of the `fdm-authn` schema, which is based on the `better-auth` library. The main tables are:

- **`organization`**: This table stores the basic information about an organization, including its `id`, `name`, `slug`, and `logo`, and the farm roles it accepts (`acceptedFarmRoles`, see [Accepted farm roles](#accepted-farm-roles)).
- **`member`**: This table links users to organizations. Each row represents a user's membership in an organization and includes their `userId`, `organizationId`, and `role` within that organization (e.g., 'admin', 'member').
- **`invitation`**: This table is used to manage invitations for users to join an organization.

## Farm Groups

Organizations can organize their farms into **farm groups**, stored in the `fdm` schema (`farm_groups`, `farm_group_joining` and `farm_group_leaving`). A farm can belong to multiple groups. Groups are organizational metadata: they do not grant access to farms, access remains controlled per farm. The organization holds the `owner` role on the `farm_group` resource, so all members of the organization can use the groups.

For every farm in a group, users choose the dates from which (`b_group_joined`) and until which (`b_group_leaved`, optional) the farm is part of the group. These are the dates of the period itself, not the moment the farm was assigned to or removed from the group, so a period can lie in the past or the future. A farm can be part of a group in several periods. In the application, pages of an organization use the selected calendar year: a farm belongs to a group in that year when it is part of the group at some point in the year.

## Multi-Farm Access and Management

Organizations enable a powerful mechanism for managing access to farms for groups of users. Instead of granting roles to individual users for each farm, an owner of a farm can grant a role (e.g., `advisor` or `researcher`) directly to an `Organization`.

When a role is granted to an `Organization` for a specific farm, all members of that `Organization` automatically "inherit" this role for that farm. This significantly simplifies access management, especially for larger setups or when working with teams.

This capability allows you to:

- **Centralize Access Control**: Manage farm access for an entire team by granting a single role to their organization.
- **Streamline Onboarding**: New members joining an organization automatically gain the appropriate farm access without individual assignments.
- **Facilitate Multi-Farm Analysis**: Members of an organization can easily compare and view data across multiple farms to which their organization has been granted access.
- **Identify Trends and Patterns**: Analyze data and identify trends across the collective farms managed by the organization.
- **Roll Up Data**: Aggregate data to the organization level for high-level reporting and strategic decision-making.

This direct linkage of roles between organizations and farms via the `fdm-authz` schema provides a robust and efficient way to manage multi-farm operations.

### Accepted farm roles

A role on a farm also makes the organization responsible for the data it can see or change, and not every organization wants that. The admins of an organization (members with the role `owner` or `admin`) therefore choose which farm roles the organization accepts: any subset of `owner`, `advisor` and `researcher`, or none.

- The setting is the `acceptedFarmRoles` column of the `organization` table, an additional field of the auth library that admins update like the name or logo. A new organization accepts `advisor` and `researcher` unless it chooses otherwise when it is created. `null`, the value of organizations created before this setting existed, means every farm role, so they behave as before; an empty list means none.
- `createInvitation`, `grantRole` and `updateRole` reject a farm role the target organization does not accept, with the message `Organization does not accept this farm role`. Because accepting an invitation calls `grantRole`, a pending invitation for a role that is no longer accepted cannot be accepted. Roles on the organization's own resources, such as its farm groups, are not checked.
- Narrowing the setting does not change existing roles. `listFarmsWithUnacceptedRole` lists the farms on which the organization still holds a farm role it no longer accepts, for members of the organization. Owners and admins of the organization can give up such a role with `revokeOrganizationFromFarm`, as long as the farm keeps another owner.
- An organization can also choose a default farm role (`defaultFarmRole`), which the app preselects when a farm invites the organization. It must be one of the accepted roles when both are set together; a default the organization no longer accepts is ignored. New organizations created in the app get `advisor`.
- `getPrincipals` and `lookupPrincipal` return `acceptedFarmRoles` and `defaultFarmRole` for each principal. Users accept every role and have no default.

## Received reports

A farm owner can share a single report with an organization instead of giving it a farm role (see [Shared reports](./10-authorization.md#shared-reports)). The organization accepts reports whatever farm roles it accepts.

- `listReceivedReports` lists, for members of the organization, the reports farms shared with it, newest first: the current ones with their `b_id_report`, and the withdrawn and replaced ones without it, with the reason and date. Each entry has the farm ID and name, the report type and year, and the date of the snapshot (`b_report_date`).
- A farm that only shared a report does not appear in the organization's farm lists, balances or maps, because those read live farm data through farm roles.
- `addFarmToGroup` also accepts a farm of which the organization holds a current report. The group grants nothing on the farm. When the farm withdraws its last report and the organization has no role on it either, the farm leaves the organization's groups on that date, and periods that had not started yet are removed. Calculations over a group (also in the REST API) leave such farms out.
- `getSharingNotification` gives the user who shared a report the e-mail addresses of the owners and admins of the organization, so the app can tell them.

## User Management

Organizations also provide a mechanism to manage users _within_ the organization. You can add users to an organization and assign them roles (e.g., `owner`, `admin`, `member`) that determine their level of administrative access and permissions within that organization itself. This, in conjunction with the organization's inherited roles on farms, collectively determines a user's overall access to data.

This simplifies user management and ensures that users only have access to the data they need.
