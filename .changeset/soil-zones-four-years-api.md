---
"@nmi-agro/fdm-api": patch
---

`GET /fields/{b_id}/current-soil-data` and `GET /farms/{b_id_farm}/current-soil-data` now combine, per parameter, the sampling zones that were sampled up to four years before the newest zone analysis with a value for that parameter, instead of one month. Values of fields whose zones were sampled in different years can change, and their coverage warning can disappear when the combined zones cover at least 95% of the field.
