---
"@nmi-agro/fdm-app": patch
---

The farm dashboard stays open when one of its calculations can't be fetched, for example because the server is briefly unavailable or the connection drops. Only that tile now shows a message with "Opnieuw proberen"; before, the whole dashboard was replaced by the error page.
