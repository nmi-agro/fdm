---
"@nmi-agro/fdm-core": minor
---

`addGrazing`, `addGrazings` and `updateGrazing` now refuse a grazing on a field that does not have grassland on every day of the grazing. A day counts as grassland when a cultivation of the field whose catalogue crop rotation is `grass` has started on or before that day and has not ended before it. The grass does not have to be the main cultivation, and grass cultivations that follow each other may together cover the grazing. A correction of an existing grazing is checked against its corrected days, also when only the hours or the grazed part change.
