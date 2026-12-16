---
"@nmi-agro/fdm-core": minor
---

Add multi-farm getters that read the records of several farms in one query each: `getCultivationsForFarms`, `getFertilizerApplicationsForFarms`, `getHarvestsForFarms`, `getSoilAnalysesForFarms`, `getCurrentSoilDataForFarms`, `getGrazingForFarms`, `getHerdsForFarmsInPeriod` and `getAnimalAssignmentsForFarms`. Each returns a map per farm with what the single-farm getter returns for that farm. They check read access to all farms with one role query and record one audit entry per farm, and so do `getFieldsForFarms`, `getEnabledCultivationCataloguesForFarms` and `getEnabledFertilizerCataloguesForFarms` now.
