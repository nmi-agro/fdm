---
"@nmi-agro/fdm-app": patch
---

The maximum number of database connections per instance can be set with `POSTGRES_POOL_MAX` (default 10, as before). Idle connections close after 30 seconds.
