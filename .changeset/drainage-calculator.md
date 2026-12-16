---
"@nmi-agro/fdm-calculator": minor
---

The input of the BLN3 score and of the soil quality measures now includes `b_drain` from the drainage recorded for the field in `b_year`: `true` when the field is drained at some time in the year, `false` when only "no drainage" is recorded, and left out when nothing is recorded. Measures that require drainage are then offered for drained fields, and the score calculation receives whether the field is drained. A cached score of a field is calculated again once a drainage is recorded for its year, because the input changes; fields without a recorded drainage send the same input as before. `getYearTimeframe` moved to the BLN3 input module and is still exported.
