---
"@nmi-agro/fdm-api": patch
---

`DELETE /reports/{b_id_report}` returns `409` for a report that the farm owner shared with an organization, until the owner withdraws it. The calculations and indicators of a farm group leave out farms that only shared a report with the organization, as these have no data the organization may read.
