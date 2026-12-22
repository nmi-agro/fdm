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

## BedrijfsBodemWaterPlan (BBWP)

The report type `bbwp`: the nine BBWP indicator scores of the Open Bodem Index with and without the measures of the year, and the BBWP score, per field and area-weighted for the farm; all measures, for the farm with the number and area of their fields and per field with their start and end date; the fields with an indicator below 40 without measures; and the fields without a score. `collectBbwpInput()`, `computeBbwpData()` and `renderBbwpPdf()` are its separate steps; `bbwpReportSchema` is the schema of its content. The scores come from the NMI API through `@nmi-agro/fdm-calculator`, so generating it needs an NMI API key; when the scores are unavailable it throws `IndicatorsUnavailableError` and stores nothing.

## Branding

`ReportBranding` holds the name, logos and cover image shown in the PDFs. `coverImages` and `coverImageCredits` give a report type its own cover and photo credit; `getBrandingForReportType()` picks them, falling back to `coverImage`. `reportLogos` gives a report type its own logo, which replaces the title on the cover and the app logo in the page headers.
