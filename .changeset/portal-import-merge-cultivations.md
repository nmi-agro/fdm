---
"@nmi-agro/fdm-portal-import": minor
---

`revalidateImportSteps` merges cultivation steps of a field that describe one cultivation, with the new validator `mergeImportedCultivations`:

- Cultivations of the same catalogue code with the same start date are merged. fdm-core refused the second one, which made the whole import fail.
- A crop without a default end date (`b_lu_harvestable` `multiple` or `none`, such as grassland) that the legacy portal records per year becomes one cultivation that runs on. The next cultivation of the same code continues the previous one when the previous one has no end date, when it starts no later than the day after the previous one ends, or when it starts in the year after that end and no other cultivation of the field starts in between. A crop that is harvested once keeps one cultivation per year.

The merged cultivation keeps the place and id of its first step, starts on the earliest start date and ends on the end date of the last one (without an end date when that has none), and is `corrected` with the new warning code `cultivations_merged`. The other steps are removed, and their harvests refer to the merged cultivation.
