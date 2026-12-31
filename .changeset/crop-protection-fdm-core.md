---
"@nmi-agro/fdm-core": minor
---

Add the tables for the crop protection catalogue and for the applications of crop protection products on whole or partial fields. `syncCatalogues` now also fills the crop protection catalogue and keeps the earlier versions of the legal uses. The new resource `cropprotection_application` gives the roles on a farm the same rights on these applications as on fertilizer applications. `getCropProtectionProductsFromCatalogue` and `getCropProtectionUses` read the products and legal uses for the cultivation of a field on a date, `getCropProtectionAreaRulesForField` the rules for drinking water areas and `getCropProtectionCatalogueSyncDate` the date of the data
