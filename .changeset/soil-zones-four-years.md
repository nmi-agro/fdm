---
"@nmi-agro/fdm-core": minor
---

`getCurrentSoilData`, `getCurrentSoilDataForFarm` and `getCurrentSoilDataPerZone` now combine sampling zones that were sampled up to four years before the newest zone analysis, instead of one calendar month. A field whose parts were sampled in different years now gets one area-weighted value per parameter over all parts, without a coverage warning. Within a zone that was sampled in several years, the most recent analysis still counts. `SOIL_ZONE_MAX_DATE_SPAN_MONTHS` is replaced by `SOIL_ZONE_MAX_DATE_SPAN_YEARS` (4).
