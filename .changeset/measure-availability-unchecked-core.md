---
"@nmi-agro/fdm-core": minor
---

Add `addMeasureWithAvailabilityUnchecked`, which records a measure like `addMeasure` but without checking that the measure is available on its start date in the catalogue. Use it only for a measure that was taken while it was still available, such as one imported from an earlier system whose catalogue entry has since been set to inactive. The permission, the enabled catalogue, the end date and overlaps with the same measure are still checked.
