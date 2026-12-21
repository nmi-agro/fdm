---
"@nmi-agro/fdm-data": minor
---

Measures from the BLN catalogue now carry the period in which they are available: `m_available_start` (first day) and `m_available_end` (last day, inclusive), as calendar dates (`YYYY-MM-DD`). A missing or invalid date becomes `null`, which means no limit on that side.
