---
"@nmi-agro/fdm-reports": minor
---

Add the BedrijfsBodemWaterPlan (BBWP) report type (`bbwp`, schema 1.0.0). For one year it holds the nine BBWP indicator scores of the Open Bodem Index and the BBWP score, with and without the adopted measures, per field and area-weighted for the farm; the number and area of the fields, in total and with a score; all measures taken, for the farm with the number and area of their fields and per field with their start and end date; the fields with an indicator below 40 with measures, with their number of measures; and the fields without a score. Its PDF follows the pages and the field order of the fertilizer plan: cover, table of contents, summary, fields overview, a page per field and the fields that are left out. A data request for only the matching fields works as for the fertilizer plan. Such a report lists the measures of the whole farm, with dates only for the matching fields.

`establishReport` checks write access to the farm before it collects any input, so a principal who may only read the farm no longer starts the scores, the PDF and the upload.

The cover, table of contents, footer and styles of the PDF are now shared by both report types. `ReportBranding` moved to its own module (still exported from the package root) and takes a cover image and credit per report type (`coverImages`, `coverImageCredits`); `getBrandingForReportType` picks them. The credit is shown under the disclaimer. A report type can also have its own logo (`reportLogos`), shown on the cover instead of the title and in the page headers; the BBWP uses it.

The tables of contents of both report types show the page each section really starts on, also when the table of contents, the summary, the fields overview or a field takes more than one page. Before, the fertilizer plan assumed one page per section, so its page numbers ran behind. Both PDFs are now rendered twice for this.

The landscape fields overview of both report types now shows the footer with the page number and date. Both PDFs write numbers with a decimal comma ("18,5 ha") and round a total area without rounding noise (19.35 ha is "19,4" everywhere), label the summary "KvK-nummer" and "Oppervlakte", and show the field name at the top of each field page in full grey instead of faded.
