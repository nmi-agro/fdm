---
"@nmi-agro/fdm-portal-import": minor
---

Added the fdm-portal-import package. This package can import legacy farms from the legacy portal export service, developed internally by NMI. The package looks up emails of users, and calls the service within a private cloud network. The returned data is responded and shown to the user as a farm that can be created. Once the user authorizes the import, each import step is run using fdm-core functions. Harvest parameters that the export leaves empty get the defaults of the cultivation in the `brp` catalogue. The number of completed and total steps so far are returned via the onProgress callback. The total count does not include the invalid steps, but it does include the steps where the resource's parent is missing. When there is a missing parent a completion is reported even though the step is actually skipped.
