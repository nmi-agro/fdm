---
"@nmi-agro/fdm-data": minor
---

Remove `l_lsu` from the animal-category catalogue. Livestock units depend on the animal's age and the counting period, so `@nmi-agro/fdm-calculator` now computes them.
