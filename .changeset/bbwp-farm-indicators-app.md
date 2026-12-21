---
"@nmi-agro/fdm-app": patch
---

- The soil status of fields when adding fields (measured, estimated or missing) now comes from `getSoilStatus` in fdm-calculator, so the app and the reports use the same rule.
- The "BedrijfsBodemWaterPlan" is offered as a report type under "Rapporten", with a description of what it contains when a farm shares or submits it. It has its own cover photo. When its soil scores are temporarily unavailable, generating it shows a message instead of an error page. The report-type menu is wide enough for the longer name.
