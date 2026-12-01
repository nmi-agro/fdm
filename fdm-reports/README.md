# @nmi-agro/fdm-reports

Reports for the Farm Data Model (FDM): snapshots of a farm for one year, stored with their input and output and rendered as PDF and JSON.

## Reports

- A **report type** (`ReportType`) defines what a report contains: its blocks, the versioned schema of its content, how the input is collected and hashed, how the content is calculated and how the PDF is rendered. The registered types are in `reportTypes`; `getReportType()` returns one.
- `establishReport()` collects the input, calculates the content, checks it against the schema of the type, renders the PDF, stores it with a `FileStorage` from `@nmi-agro/fdm-storage` and saves the report with its input and output.
- `createReportStatusChecker()` tells whether a saved report still matches the current data (`fresh`) or not (`expired`).
- `getReportJsonSchema()` returns the JSON Schema of the content of a type, with its version.
- `removeReportWithFile()` removes a report and its PDF.

## Fertilizer plan (bemestingsplan)

The first report type, `fertilizer_plan`: usage norms and their filling, nutrient advice, planned doses and the organic matter balance, per field and for the farm. `collectFertilizerPlanInput()`, `computeFertilizerPlanData()` and `renderFertilizerPlanPdf()` are its separate steps; `fertilizerPlanReportSchema` is the schema of its content.
