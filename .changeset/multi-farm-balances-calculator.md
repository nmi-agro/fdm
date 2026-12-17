---
"@nmi-agro/fdm-calculator": patch
---

Stop the nitrogen, organic matter and phosphate balances of many farms (such as an organization's) from timing out. `collectInputForNitrogenBalanceForFarms`, `collectInputForOrganicMatterBalanceForFarms` and `collectInputForPhosphateBalanceForFarms` no longer run all farms one after another in a single transaction; they read each kind of record once for all farms together, in parallel on separate connections. For 25 farms this takes the nitrogen balance from about 1,000 database statements to 34, with the same input. When the batch fails, each farm is collected on its own, so a farm whose input cannot be collected is still logged and left out without stopping the others. A farm the principal cannot read fails the whole collection, as the catalogue check already did.
