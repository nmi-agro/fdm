---
"@nmi-agro/fdm-calculator": minor
---

`collectInputForNitrogenBalance` and `collectInputForOrganicMatterBalance` accept an optional `options.fieldData` (type `PreloadedFieldData`) for a single field: the field, its cultivations, harvests, fertilizer applications and current soil data that the caller already read for the same principal and timeframe. The functions then only read the catalogues of the farm instead of reading the field's records again.
