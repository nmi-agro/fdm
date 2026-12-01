---
"@nmi-agro/fdm-reports": minor
---

Breaking: reports are generated through a registry of report types. A report type declares its blocks, the versioned zod schema of its content, and how its input is collected, hashed and pruned, how its content is calculated and how its PDF is rendered; the fertilizer plan (`fertilizer_plan`) is the first type. `establishReport`, `removeReportWithFile` and `createReportStatusChecker` replace the fertilizer plan functions, and `getReportJsonSchema` returns the JSON Schema of a type. A report is stored with its content (checked against the schema; the content names its `schemaVersion`) and its collected input, with the catalogues reduced to the entries the farm uses. The content of the fertilizer plan uses domain names for its identity fields (`b_id`, `b_name`, `b_area`, `b_bufferstrip`, `b_name_farm`, `b_businessid_farm`) and no longer contains the branding, which `renderFertilizerPlanPdf` now takes as a separate argument.
