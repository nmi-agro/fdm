---
"@nmi-agro/fdm-calculator": patch
---

Collect the input of a single field's nitrogen and phosphate balance with fewer database queries: the harvests of all its cultivations are read in one query instead of one per cultivation (plus one per harvest), and the phosphate balance reads the field and its soil analyses once for the current year and its history instead of twice.
