---
"@nmi-agro/fdm-core": minor
---

Breaking: fertilizer plans become generic reports. The tables `fertilizer_plans` and `fertilizer_plan_establishing` are renamed to `reports` and `report_establishing`, their columns move from the `p_plan_*` prefix to `b_report_*`, and the new columns `b_report_type`, `b_report_parameters`, `b_report_input`, `b_report_output` and `b_report_schema_version` store the type, parameters, collected input, content and schema version of a report. Existing plans become reports of type `fertilizer_plan` without input and output; their PDFs stay where they are. The functions `getFertilizerPlans`, `getFertilizerPlan`, `addFertilizerPlan` and `removeFertilizerPlan` are replaced by `getReports` (with a filter on type and year), `getReport`, `addReport` and `removeReport`; `updateFertilizerPlanFilePath` is removed. `getReport` returns the content of a report but never its input. The authorization resource `fertilizer_plan` is renamed to `report`.
