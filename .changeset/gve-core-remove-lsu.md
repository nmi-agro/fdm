---
"@nmi-agro/fdm-core": minor
---

Remove the column `l_lsu` from `animal_categories_catalogue` and from the results of `getAnimal`, `getAnimalsForHerd`, `getAnimalsForFarm`, `getAnimalAssignmentHistory`, `getCensusForFarm`, `getHerd`, `getHerdsForFarm`, `getHerdsForFarmInPeriod` and `getGrazingCalendarForFarm`. Add `getAnimalAssignmentsForFarm`, which returns the periods animals spent in the herds of a farm within a timeframe, with the herd's category and the animal's birth date.
