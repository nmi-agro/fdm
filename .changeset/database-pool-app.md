---
"@nmi-agro/fdm-app": patch
---

The maximum number of database connections per instance can be set with `POSTGRES_POOL_MAX` (default 10, as before; a value that is not a positive whole number keeps the default). Idle connections close after 30 seconds.
