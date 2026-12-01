---
"@nmi-agro/fdm-app": patch
---

Load the field dashboard with fewer database queries: the nitrogen and organic matter balance tiles reuse the field, cultivations, harvests, fertilizer applications and soil data that the page already reads, instead of reading them again for each balance.
