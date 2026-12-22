---
"@nmi-agro/fdm-core": patch
---

`createFdmServer` closes connections that have been idle for 30 seconds, so an instance that is quiet holds fewer database connections. A pool size that is not a positive whole number falls back to the default of 40.
