---
"@nmi-agro/fdm-api": patch
---

The area-weighted farm scores of the indicator endpoints document the new `index` per indicator: the score without the adopted measures, over the same fields as the score. It is absent when one of those fields has no index.

`POST /farms/{b_id_farm}/reports` accepts the report type `bbwp` (the BedrijfsBodemWaterPlan) and returns 503 when the indicator scores the report needs are temporarily unavailable. Like the other farm-wide calculations, it now returns 422 for a farm with more fields than the API supports, for every report type. The BBWP gets its own logo and default cover; set `FDM_REPORT_COVER_BBWP` (optional) to replace it, as `FDM_REPORT_COVER` does for the fertilizer plan.
