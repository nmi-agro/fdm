---
"@nmi-agro/fdm-reports": minor
---

Add the BedrijfsBodemWaterPlan (BBWP) report type (`bbwp`, schema 1.0.0). For one year it holds the nine BBWP indicator scores of the Open Bodem Index with and without the adopted measures and the BBWP score, per field and area-weighted for the farm; the measures taken; the fields with an indicator below 40; and the fields without a score. Its PDF follows the pages of the fertilizer plan: cover, table of contents, summary, fields overview, a page per field and the fields that are left out. A data request for only the matching fields works as for the fertilizer plan. Such a report lists the measures of the whole farm without their period (`m_start` and `m_end` are left out), so it shows no dates of fields outside the request.

`establishReport` checks write access to the farm before it collects any input, so a principal who may only read the farm no longer starts the scores, the PDF and the upload.

The cover, table of contents, footer and styles of the PDF are now shared by both report types. `ReportBranding` moved to its own module (still exported from the package root) and takes a cover image and credit per report type (`coverImages`, `coverImageCredits`); `getBrandingForReportType` picks them.

The table of contents of the BBWP shows the page each section really starts on, also when the table of contents or the fields overview takes more than one page.

The landscape fields overview of both report types now shows the footer with the page number and date. Both PDFs write numbers with a decimal comma ("18,5 ha"), label the summary "KvK-nummer" and "Oppervlakte", and show the field name at the top of each field page in full grey instead of faded.
