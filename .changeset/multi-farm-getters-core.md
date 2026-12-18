---
"@nmi-agro/fdm-core": minor
---

Add multi-farm getters that read the records of several farms in one query each: `getCultivationsForFarms`, `getFertilizerApplicationsForFarms`, `getHarvestsForFarms`, `getSoilAnalysesForFarms`, `getCurrentSoilDataForFarms`, `getGrazingForFarms`, `getHerdsForFarmsInPeriod` and `getAnimalAssignmentsForFarms`. Each returns a map per farm with what the single-farm getter returns for that farm.

`checkPermission` now also accepts a list of resource IDs: every resource needs the permission, and they are checked with one role query per level of the resource chains and one audit insert with an entry per resource. The multi-farm getters, `getFieldsForFarms`, `getEnabledCultivationCataloguesForFarms` and `getEnabledFertilizerCataloguesForFarms` use it, so several farms cost no more permission queries than one.
