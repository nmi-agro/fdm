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

## Data requests (uitvragen)

An organization asks farms for a report: one report type for one or more years, with a purpose, an optional deadline, an optional end date of access and an optional target group.

- `createDataRequest()` and `updateDataRequest()`: only owners and admins of an organization that the platform operator verified. A change makes a new version; a farm that takes part accepts the new version before it submits again. `getDataRequest()` and `listDataRequests()` are for members; the KvK list of the target group is only shown to owners and admins.
- `checkEligibility()` tells whether a farm fits the target group: a region (one of its fields intersects it), cultivations or crop groups, animal species and a KvK list, in the requested years. It reads the farm's own data; nothing of it reaches the organization.
- `listDataRequestsForFarm()` and `getDataRequestForFarm()`: the requests a farm takes part in, and the open requests it fits. A request the farm does not fit is "not found".
- `joinDataRequest()`, `leaveDataRequest()` and `submitReport()`: the farm owner accepts a request, either side ends the participation, and the owner submits a report, which shares it with the organization (see `shareReport` in fdm-core). A later submission of the same year replaces the earlier one; one after the deadline is marked as late. Submitted reports stay shared until they are withdrawn or the end date of access passes.
- `listDataRequestParticipants()`: the farms that take part, with their submissions, for members of the organization.

The tables are in fdm-core (`data_requests`, `data_request_versions`, `data_request_joining`, `data_request_leaving`). The tests of this module run against a PostGIS database (the `db` test project, see `.env.example`).
