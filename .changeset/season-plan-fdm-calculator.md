---
"@nmi-agro/fdm-calculator": minor
---

Add the season plan, which proposes the plan of a farm for a year from the years before:

- `getSeasonPlanProposal` proposes per field the main cultivation from its crop sequence or the previous year, warns when a crop category returns too soon, and lists the fertilizer applications to copy and the measures to review.
- `getSeasonPlanCatchCrops` returns the arable fields with their catch crops and, on sand and loess, the expected catch crop reduction of the next year's nitrogen usage norm (article 28d Urm). The reduction is only given for a year with norms.
- `getSeasonPlanData` and the rules `getFieldStatus`, `getMainCultivationHistory`, `getFollowCrops`, `groupMeasures`, `isArable`, `isCatchCrop`, `isUnfertilized` and `isHarvestExpected` let an app derive its own planning steps from the same data.
- `PROVISIONAL_NORMS_YEARS` and `isProvisionalNormsYear` mark the norm years that use the norms of an earlier year (2027), and `isVanggewas` is now exported.
