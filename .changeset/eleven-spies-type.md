---
"@nmi-agro/fdm-portal-import": minor
---

Added the fdm-portal-import package, which imports farms from the legacy portal export service. The package looks up a legacy farm by the user's email address and fetches it as a list of import steps, which the user can review before the farm is created. runImportSteps then runs the valid and corrected steps with fdm-core functions in one transaction; invalid steps are not run, and a step whose farm, field, cultivation or herd was not imported is skipped. Harvest parameters that the export leaves empty get the defaults of the cultivation in the brp catalogue. The optional onProgress callback reports { completed, total } after each step that is not invalid: total excludes invalid steps, and a skipped step counts as completed. Progress is reported inside the transaction, so the import can still fail and roll back after progress has been reported, even at 100%.
