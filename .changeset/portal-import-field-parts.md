---
"@nmi-agro/fdm-portal-import": minor
---

`revalidateImportSteps` keeps the largest part of a field that consists of several separate parts (a MultiPolygon) and marks the step corrected with `field_parts_dropped`. Such a field made the whole import fail before, because fdm-core stores one polygon per field.
