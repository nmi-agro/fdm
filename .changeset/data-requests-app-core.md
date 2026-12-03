---
"@nmi-agro/fdm-core": minor
---

Adds `getLimitedReportTypesForFarm`: the report types the platform operator limited to some organizations, and which of them a data request the farm takes part in asks for, so an app can offer a limited type only for those requests. `listReportSharings` now returns the `b_id_request` a report was submitted for, or `null` when it was shared on its own, plus the logo (`organization_logo`) and verification (`organization_is_verified`) of the organization. The `organization` of a data request (`DataRequestOrganization`) now also has its `logo`. A participation (`DataRequestParticipation`) now has `accepted`: the report type, years, deadline and end of access of the version the farm accepted, which it submits under until it accepts a change.
