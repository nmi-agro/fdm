---
"@nmi-agro/fdm-api": patch
---

`GET /fields/{b_id}/current-soil-data` and `GET /farms/{b_id_farm}/current-soil-data` now combine sampling zones that were sampled up to four years before the newest zone analysis, instead of one month. Values of fields whose zones were sampled in different years can change, and their coverage warning can disappear.
