# A role on a report, not on the farm, for a shared report

Until now `grantRole` only gave a principal a role on a top-level resource, such as a farm, and every other record got its access through that farm. To let a farm owner share one report with an organization without showing it anything else, sharing grants the organization the read-only `recipient` role on the `report` resource itself. The permission check walks the resource chain of the record that is read (farm, then report), so a role on the report bead opens that report and no other record: `checkPermission`, the audit log and the inheritance by organization members work as they are.

`grantRole` accepts `recipient` only on a report, and the sharing functions only grant it to an organization. A role on a farm, field or any other resource of the chain would open far more than one document.

## Considered options

- **A separate sharing table checked by the report reads.** Rejected: every read path of a report would need a second check next to `checkPermission`, and the audit log would not record who opened a shared report.
- **The `researcher` role on the farm.** Rejected: it reads the whole farm, live, for every year.
