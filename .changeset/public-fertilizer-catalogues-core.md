---
"@nmi-agro/fdm-core": minor
---

Added `getFertilizersFromPublicCatalogues`, which returns the fertilizers of the public catalogues (`srm`, `baat`) without a farm that has them enabled, for example to check the fertilizers of a farm that is still being imported. Catalogues of a farm can't be read with it. `PUBLIC_FERTILIZER_CATALOGUES` lists the public catalogue IDs.
