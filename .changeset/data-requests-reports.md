---
"@nmi-agro/fdm-reports": minor
---

Breaking: `ReportType.collectInput` gets the parameters of the report (`ReportParameters`) as fifth argument. `establishReport` takes an optional `b_id_request` for a data request that asks for a report of only the matching fields; it is stored as `b_report_parameters.b_id_request`, and `createReportStatusChecker` reads it, so such a report is checked against the current input for that request. The fertilizer plan for such a request holds only the matching fields in `fields` and gets a `scope` with the request and the number of matching and total fields; the farm totals stay those of the whole farm, and the PDF says so on the front page and above the fields overview. The schema of the fertilizer plan becomes version 1.1.0.

The input of a fertilizer plan no longer holds the ID and roles of the user who reads it, so a plan is up to date ("Actueel") for every user who can read the farm, not only for the user who made it.
