---
"@nmi-agro/fdm-api": minor
---

Document the grazing terms in the nitrogen balance responses: `supply.grazing`, `removal.grazing`, `emission.ammonia.grazing` and `emission.nitrous_oxide.grazing` per field, with the contribution and planned part per grazing, and their weighted averages for a farm. Without them in the response schemas, the grazing part was missing from the documented contract while the totals already included it.
