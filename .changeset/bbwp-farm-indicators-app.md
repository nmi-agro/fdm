---
"@nmi-agro/fdm-app": patch
---

- The soil status of fields when adding fields (measured, estimated or missing) now comes from `getSoilStatus` in fdm-calculator, so the app and the reports use the same rule.
- The "BedrijfsBodemWaterPlan" is offered as a report type under "Rapporten", with a description of what it contains when a farm shares or submits it. It has its own cover photo and logo. When its soil scores are temporarily unavailable, generating it shows a message instead of an error page. The report-type menu is wide enough for the longer name and says in one line what each report shows.
- "Rapporten": the button reads "Bezig met genereren…" while a report is being made; the "Verouderd" and "Onbekend" badges explain themselves in a popover that opens on hover, on a tap and with the keyboard; the list of what a BBWP contains says that it holds all measures, with the number and area of the fields per measure and the dates per field; and keyboard users can reach the reason why a submitted report cannot be deleted. The name of a report now opens it, in place of the column with the file name, and a narrow table shows the year, date, status and organizations under that name, so the actions stay in view on a laptop, tablet and phone.
