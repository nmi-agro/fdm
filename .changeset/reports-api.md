---
"@nmi-agro/fdm-api": minor
---

Breaking: the fertilizer plan endpoints become report endpoints. `GET` and `POST /farms/{b_id_farm}/reports` list (filtered by `year` and `type`) and generate reports, and `GET /reports/{b_id_report}`, `.../pdf` and `DELETE` return, download and delete one. The new `GET /reports/{b_id_report}/json` downloads the content of a report as JSON. Generating takes `{ "b_report_type": "fertilizer_plan", "b_report_year": 2026 }`, for a year from 2020 up to and including next year (other years return 400), and responses use `b_id_report`, `b_report_type`, `b_report_year`, `b_report_date` and `b_report_schema_version`. The `/fertilizer-plans` paths are removed.
