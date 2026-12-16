---
"@nmi-agro/fdm-calculator": minor
---

The input of the soil quality measures now includes `b_drain` from the drainage recorded for the field: `true` when the field is drained at some time in the year, `false` when only "no drainage" is recorded, and left out when nothing is recorded. Measures that require drainage are then offered for drained fields. `getYearTimeframe` moved to the BLN3 input module and is still exported.
