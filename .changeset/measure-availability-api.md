---
"@nmi-agro/fdm-api": minor
---

Catalogue measures return `m_available_start` and `m_available_end`, the period in which the measure is available. `GET /farms/{b_id_farm}/catalogues/measure/items` takes an optional four-digit `year` to list only the measures available in that year. Creating a measure, or changing its start date, returns `422 Unprocessable Entity` when the measure is not available on the start date. The measure options of a field (`GET /fields/{b_id}/measures/catalogue`) leave out measures that are not available in the `year`.
