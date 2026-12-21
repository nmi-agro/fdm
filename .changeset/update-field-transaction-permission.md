---
"@nmi-agro/fdm-core": patch
---

`updateField` checks the permission within its own transaction, so it no longer needs a second database connection while the transaction is open.
