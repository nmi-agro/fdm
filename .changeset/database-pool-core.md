---
"@nmi-agro/fdm-core": patch
---

`createFdmServer` closes connections that have been idle for 30 seconds, so an instance that is quiet holds fewer database connections.
