---
"@nmi-agro/fdm-portal-import": minor
---

Added `applyBrpCultivations`, which replaces the cultivations of the legacy portal by the main cultivation per field and year of the Dutch crop registration (BRP):

- Consecutive years of a crop that is not harvested once, such as grassland, become one cultivation, without an end date when it is the last crop of the field. Crops start on their default date in the catalogue, in the year before for a winter crop, and the cultivations of a field never overlap. Only the years in which the field is in use get a crop.
- A harvest goes to the BRP crop with the same code in the year of the harvest, and a mowing to the grassland on that day. Without such a crop it becomes invalid with `no_matching_cultivation`.
- Mowings and grazings on days without grassland are returned as `conflicts` per field and year. With `isGrassland` the caller can say that the field was grassland after all; otherwise they become invalid (a grazing with `no_grassland`).

`m_cropresidue` of an `addCultivation` step can be `null`.

Added `lacksOnlyGrazingCount`, which finds the grazings that can't be imported only because the legacy portal has no number of animals for them, and the option `default_grazing_count` of `importLegacyFarmOfUser` to export them with the number that the user gives. These grazings count for the `conflicts` too.
