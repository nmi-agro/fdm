---
"@nmi-agro/fdm-core": minor
---

Current soil data now combines sampling zones that were sampled in different years. Per parameter, the zone analyses sampled up to four years before the newest zone analysis with a value for that parameter are combined, instead of those sampled within one calendar month.

- `getCurrentSoilData` and `getCurrentSoilDataForFarm`: a field whose parts were sampled in different years gets one area-weighted value per parameter over all those parts. The coverage warning only disappears when the contributing zones cover at least 95% of the field. Within a zone that was sampled in several years, the most recent analysis still counts.
- `getCurrentSoilDataPerZone` still returns the values split per zone; with the wider window, more zones can appear in the result.
- **Breaking:** the export `SOIL_ZONE_MAX_DATE_SPAN_MONTHS` is removed and replaced by `SOIL_ZONE_MAX_DATE_SPAN_YEARS` (4).
