---
title: Organizations
---

Organizations provide a way to group and manage multiple farms and users under a single entity. This is particularly useful for large agricultural businesses, cooperatives, and other organizations that need to manage data from multiple farms.

## The Organization Schema

The organization-related tables are part of the `fdm-authn` schema, which is based on the `better-auth` library. The main tables are:

- **`organization`**: This table stores the basic information about an organization, including its `id`, `name`, `slug`, and `logo`, the farm roles it accepts (`acceptedFarmRoles`, see [Accepted farm roles](#accepted-farm-roles)) and whether it is verified (`isVerified`, see [Data requests](#data-requests)).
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

## Data requests

A verified organization can ask farms for a report through a data request ("uitvraag"). The functions are in fdm-core (`createDataRequest`, `updateDataRequest`, `getDataRequest`, `listDataRequests`, `checkEligibility`, `listDataRequestsForFarm`, `getDataRequestForFarm`, `joinDataRequest`, `declineDataRequest`, `leaveDataRequest`, `submitReport`, `listDataRequestParticipants`, `endDataRequest` and `removeDataRequest`); the tables are in the `fdm` schema (`data_requests`, `data_request_placing`, `data_request_approving`, `data_request_rejecting`, `data_request_ending`, `data_request_joining`, `data_request_leaving`, `data_request_declining`). The caller checks that the requested report type is registered in `@nmi-agro/fdm-reports`.

- **Verified organizations.** `isVerified` is an additional field of the `organization` table that the create and update endpoints of the auth library do not accept as input, so admins of an organization cannot set it. Every organization starts unverified; the platform operator sets it in the database. Only owners and admins of a verified organization place or change a data request. A farm shares a report with an organization only by submitting it for one of its data requests, so an organization receives only reports it asked for.
- **What a request asks.** One report type, one or more years (from 2020 up to and including next year, as for reports), a title and a purpose, an optional deadline, an optional end date of access and an optional target group: a region (GeoJSON, a farm fits when one of its fields in a requested year intersects it), cultivations or crop groups, animal species and a list of KvK numbers. A farm fits when it meets every criterion that is set. The KvK numbers have 8 digits and are stored without spaces or dots; a farm fits when the KvK number it entered itself is on the list, so a farm without one does not fit. The KvK list is only shown to owners and admins of the organization.
- **Only the matching fields.** With a region or crop criterion, a request can ask for a report of only the fields that meet those criteria (`b_request_matching_fields_only`). The report is made for the request (`b_report_parameters.b_id_request`): its field-level content holds only those fields (`getMatchingFieldIds`), while farm totals stay those of the whole farm. `submitReport` refuses a whole-farm report for such a request, and a report of only the matching fields for a request that asks for the whole farm.
- **One request per report type and year.** An organization has at most one data request per report type and year at a time, so a farm submits one report per year to it. Placing or changing a request that would ask for a year another request of the organization already asks for is refused. Requests that are rejected, ended or past their end date of access do not count.
- **Approval.** The status of a request (`b_request_status` in the returned request) follows from what happened to it, recorded as events: placing (`data_request_placing`), approving, rejecting and ending. A new request waits for approval by the platform operator (`pending`); farms do not see it until it is `approved`. The operator can also reject it with a reason (`rejected`), which the members of the organization see. Each event records who did it and when. fdm-app opens a helpdesk ticket, with what the request asks, each time an admin places a request or changes one that waits for approval or was rejected; the operator answers the organization there. The operator approves or rejects in the database (see [Reviewing data requests](#reviewing-data-requests)).
- **Changing a request.** What an owner or admin can change with `updateDataRequest` depends on the status. A `pending` request changes in place and is placed again, so it keeps waiting. A `rejected` request changes in place and is placed again, so it waits for approval again and the earlier rejection no longer counts. An `approved` request only changes its title and whether it is reached only through the invitation link, so what farms agreed to stays as it was. An `ended` request does not change.
- **Ending a request.** To ask something else, an owner or admin ends an approved request (`endDataRequest`, "Beëindigen", recorded as a `data_request_ending`) and places a new one. Farms can then no longer take part or submit, and the participations end. The reports already submitted stay readable for the organization until the end date of access, as when a request passes it. A new request may ask for the same report type and years; a report submitted to it replaces the one submitted to the ended request.
- **Finding requests.** A farm sees the open requests it fits: approved, and before the end date of access; a request it does not fit is "not found", and the farm is not told which criterion it misses. The check reads the farm's own data on the server; the organization learns nothing about a farm until its owner accepts. A request marked "only through the invitation link" (`b_request_link_only`) is not listed for farms; a farm that opens the link and fits can take part.
- **Declining.** The farm owner can record that the farm does not take part in an open request (`declineDataRequest`). The organization never sees it. `listDataRequestsForFarm` then returns the request under `declined` instead of `open`, and `b_request_declined` holds the date, so an app no longer asks for attention for it. The farm can still join while the request is open. A farm that takes or took part cannot decline.
- **Deleting a request.** Owners and admins of the organization delete a request with its participations (`removeDataRequest`). The reports submitted for it stop being shared, with reason `request_removed`: the organization keeps the entries without content and the farms keep their reports. Farms that nothing else links to the organization leave its groups.
- **Taking part and submitting.** The farm owner accepts the request (`joinDataRequest`) and submits a report of a type and year the request asks for (`submitReport`), which shares it with the organization (see [Shared reports](./10-authorization.md#shared-reports)) linked to the request, after checking that the request asks for this report type, year and scope. A later submission of the same year replaces the earlier one; a submission after the deadline is accepted and marked as late. New farms can join until the end date of access. Either side can end the participation (`leaveDataRequest`); submitted reports stay shared until the farm withdraws them or the end date of access passes.
- **End date of access.** After the end date of access, the members of the organization can no longer open the reports submitted for the request, and nothing can be submitted. The read paths end such sharings with reason `expired`, so no scheduled job is needed. The organization keeps the entries without content.
- **Farm groups.** A farm that takes part in a data request of the organization can be put in its groups too; when the participation ends and no report is shared any more, the farm leaves them.
- **Report types for some organizations.** The platform operator limits a report type to some organizations by granting it to them in the database (`report_type_granting`), and ends a grant with a `report_type_revoking`. While a report type has a grant that is not revoked, only the organizations holding one can ask for the type or receive it (`isReportTypeAvailable`); a report type without such a grant is available to every organization, also once its last grant is revoked. When an organization is deleted, its roles end but its grants stay, so a limited report type does not open to every organization without the platform operator; an organization that is the only owner of a farm cannot be deleted until the farm has another owner. For example, with the ids filled in:

  ```sql
  -- Grant
  INSERT INTO fdm.report_type_granting (b_id_granting, b_report_type, b_id_organization, b_granted_by)
  VALUES ('<new id>', '<report type>', '<organization id>', '<user id of the operator>');
  -- Revoke
  INSERT INTO fdm.report_type_revoking (b_id_granting, b_revoked_by)
  VALUES ('<id of the grant>', '<user id of the operator>');
  ```

  A limited type is meant for data requests: `getLimitedReportTypesForFarm` tells which types are limited, and which of them an open data request the farm takes part in asks for, so an app offers a farm a limited type only for those requests.

  A report type definition lives in code (`@nmi-agro/fdm-reports`); the database keeps only grants for it. For a report type meant for some organizations only, insert its grant before the release that adds the type, so it is never available to every organization.

### Reviewing data requests

The platform operator reviews the requests that wait for approval in the database. A request waits when it has no approving and no ending, and was placed again after its latest rejecting, if any. List them with only the columns needed for the review; the KvK list names businesses, so show only its length:

```sql
SELECT r.b_id_request, r.b_id_organization, r.b_request_title, r.b_request_purpose,
       r.b_report_type, r.b_request_years, r.b_request_deadline, r.b_request_access_end,
       r.b_request_region IS NOT NULL AS has_region, r.b_request_cultivations,
       r.b_request_croprotations, r.b_request_species,
       cardinality(r.b_request_businessids) AS businessids, r.b_request_link_only,
       r.b_request_matching_fields_only, r.created, r.updated
FROM fdm.data_requests r
WHERE NOT EXISTS (SELECT 1 FROM fdm.data_request_approving a WHERE a.b_id_request = r.b_id_request)
  AND NOT EXISTS (SELECT 1 FROM fdm.data_request_ending e WHERE e.b_id_request = r.b_id_request)
  AND coalesce((SELECT max(j.b_request_rejected) FROM fdm.data_request_rejecting j
                WHERE j.b_id_request = r.b_id_request), '-infinity')
      <= (SELECT max(p.b_request_placed) FROM fdm.data_request_placing p
          WHERE p.b_id_request = r.b_id_request)
ORDER BY r.created;
```

Approve in one transaction that locks the request while you read it, so an admin cannot change it between reading and approving (`updateDataRequest` takes the same lock). The insert only applies while the request still waits:

```sql
BEGIN;
SELECT b_request_title, b_request_purpose, b_report_type, b_request_years
FROM fdm.data_requests WHERE b_id_request = '<request id>' FOR UPDATE;
INSERT INTO fdm.data_request_approving (b_id_request, b_approved_by)
SELECT r.b_id_request, '<user id of the operator>'
FROM fdm.data_requests r
WHERE r.b_id_request = '<request id>'
  AND NOT EXISTS (SELECT 1 FROM fdm.data_request_ending e WHERE e.b_id_request = r.b_id_request)
  AND coalesce((SELECT max(j.b_request_rejected) FROM fdm.data_request_rejecting j
                WHERE j.b_id_request = r.b_id_request), '-infinity')
      <= (SELECT max(p.b_request_placed) FROM fdm.data_request_placing p
          WHERE p.b_id_request = r.b_id_request);
COMMIT;
```

An approved request already has an approving, so a second approval fails on its primary key. Reject in the same way, with a reason, which the owners, admins and members of the organization see:

```sql
BEGIN;
SELECT b_request_title FROM fdm.data_requests WHERE b_id_request = '<request id>' FOR UPDATE;
INSERT INTO fdm.data_request_rejecting
  (b_id_rejecting, b_id_request, b_rejected_by, b_request_rejecting_reason)
SELECT '<new id>', r.b_id_request, '<user id of the operator>', '<reason>'
FROM fdm.data_requests r
WHERE r.b_id_request = '<request id>'
  AND NOT EXISTS (SELECT 1 FROM fdm.data_request_approving a WHERE a.b_id_request = r.b_id_request)
  AND NOT EXISTS (SELECT 1 FROM fdm.data_request_ending e WHERE e.b_id_request = r.b_id_request)
  AND coalesce((SELECT max(j.b_request_rejected) FROM fdm.data_request_rejecting j
                WHERE j.b_id_request = r.b_id_request), '-infinity')
      <= (SELECT max(p.b_request_placed) FROM fdm.data_request_placing p
          WHERE p.b_id_request = r.b_id_request);
COMMIT;
```

## User Management

Organizations also provide a mechanism to manage users _within_ the organization. You can add users to an organization and assign them roles (e.g., `owner`, `admin`, `member`) that determine their level of administrative access and permissions within that organization itself. This, in conjunction with the organization's inherited roles on farms, collectively determines a user's overall access to data.

This simplifies user management and ensures that users only have access to the data they need.
