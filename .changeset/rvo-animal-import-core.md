---
"@nmi-agro/fdm-core": minor
---

Animal arrival and departure methods follow the identification and registration of animals (I&R). `l_arriving_method` is `born`, `transferred` or `imported`; `l_leaving_method` is `transferred`, `slaughtered`, `died`, `exported`, `culled` or `missing`. The migration converts `purchased` and `sold` to `transferred`.

Animals have the life number of their mother (`l_id_eartag_mother`), normalized like `l_id_eartag`. `updateAnimal` can change the arrival date and method; the first herd assignment moves along. `getAnimalsForFarmInPeriod` returns the animals that were on a farm in a period, including those that left, with their last herd in the period. An update that moves both the arrival and the departure checks the new arrival against the new departure, so a whole stay can move in one call.

The coat colour of an animal (`l_coatcolor`) is an enum of the RVO reference list for I&R: `rvo_` and the RVO code, such as `rvo_ZB` (Zwartbont). `animalCoatColorOptions` gives each code its label, species (cattle or equines) and the period in which RVO accepts it, and `getAnimalCoatColorOptions` returns the colours valid for a species on a day. `addAnimal` and `updateAnimal` reject a colour of another species.
