---
"@nmi-agro/fdm-core": patch
---

`updateField` checks the permission before it opens its transaction, so it no longer needs a second database connection while the transaction is open, and the record of the check is kept when the update fails.
