---
"@nmi-agro/fdm-core": minor
---

Animal arrival and departure methods follow the identification and registration of animals (I&R). `l_arriving_method` is `born`, `transferred` or `imported`; `l_leaving_method` is `transferred`, `slaughtered`, `died`, `exported`, `culled` or `missing`. The migration converts `purchased` and `sold` to `transferred`.

Animals have the life number of their mother (`l_id_eartag_mother`), normalized like `l_id_eartag`. `updateAnimal` can change the arrival date and method; the first herd assignment moves along. `getAnimalsForFarmInPeriod` returns the animals that were on a farm in a period, including those that left, with their last herd in the period.
