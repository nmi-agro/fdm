---
"@nmi-agro/fdm-data": minor
---

The phosphate contents of the BRP cultivations (`b_lu_p_harvestable`, `b_lu_p_residue`, g P₂O₅ / kg DM) are now part of the static BRP catalogue, next to the nitrogen contents. `getCultivationCatalogue("brp")` returns them without an API key or network access, so the catalogue is the same for every install of a package version. "Raapzaad, zomer" (`nl_7123`) gets the phosphate contents of "raapzaad, winter" (`nl_7124`), as no separate values are available.

**Breaking:** the `nmiApiKey` option of `getCultivationCatalogue` and `getCatalogueBrp` is removed.
